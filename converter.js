/*
 * Pure offline Simplified <-> Traditional Chinese converter engine for zh-convert.
 * Implements OpenCC-compatible longest-match (mmseg) multi-pass pipelines with
 * exact source-to-target diff provenance and SRT subtitle structure preservation.
 *
 * Uses OPENCC_DATA from opencc-data.js (Apache-2.0, BYVoid/OpenCC).
 */
'use strict';

function createConverter(rawData) {
  const data = rawData || (typeof OPENCC_DATA !== 'undefined' ? OPENCC_DATA : null);
  if (!data) throw Error('OPENCC_DATA is not loaded.');

  function parseTable(text, targetChars, targetPhrases, tag) {
    if (!text) return;
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const tab = line.indexOf('\t');
      const key = tab < 0 ? line : line.slice(0, tab);
      const val = tab < 0 ? key : line.slice(tab + 1);
      const len = key.length === 1 ? 1 : Array.from(key).length;
      if (len === 1) {
        if (targetChars && !targetChars.has(key)) {
          targetChars.set(key, { val, tag });
        }
      } else if (targetPhrases) {
        const first = Array.from(key)[0];
        let bucket = targetPhrases.get(first);
        if (!bucket) {
          bucket = { maxLen: len, map: new Map() };
          targetPhrases.set(first, bucket);
        }
        if (!bucket.map.has(key)) {
          bucket.map.set(key, { val, tag, len });
          if (len > bucket.maxLen) bucket.maxLen = len;
        }
      }
    }
  }

  function compilePass(sources) {
    const chars = new Map();
    const phrases = new Map();
    for (const [text, tag] of sources) {
      parseTable(text, chars, phrases, tag);
    }
    return { chars, phrases };
  }

  const passST = compilePass([
    [data.stPhrases, 'st-phrase'],
    [data.stChars, 'char']
  ]);
  const passTWP = compilePass([
    [data.twPhrases, 'phrase'],
    [data.twVariantsPhrases, 'guard'],
    [data.twVariants, 'char']
  ]);
  const passTWOnly = compilePass([
    [data.twVariantsPhrases, 'guard'],
    [data.twVariants, 'char']
  ]);
  const passTWRevP = compilePass([
    [data.twPhrasesRev, 'phrase'],
    [data.twVariantsRevPhrases, 'guard'],
    [data.twVariantsRev, 'char']
  ]);
  const passTWRevOnly = compilePass([
    [data.twVariantsRevPhrases, 'guard'],
    [data.twVariantsRev, 'char']
  ]);
  const passTS = compilePass([
    [data.tsPhrases, 'ts-phrase'],
    [data.tsChars, 'char']
  ]);

  const simpSet = new Set(Array.from(data.detectSimp || ''));
  const tradSet = new Set(Array.from(data.detectTrad || ''));

  // Run one longest-match pass over a codepoint array.
  // Returns array of { start, end, src, dst, tag } (indices in `chars` array).
  function runPass(chars, pass) {
    const out = [];
    const n = chars.length;
    const { chars: charMap, phrases } = pass;
    for (let i = 0; i < n;) {
      const ch = chars[i];
      const bucket = phrases.get(ch);
      let hit = null;
      let hitLen = 0;
      if (bucket) {
        const limit = Math.min(bucket.maxLen, n - i);
        for (let len = limit; len >= 2; len--) {
          let seg = '';
          for (let k = 0; k < len; k++) seg += chars[i + k];
          const entry = bucket.map.get(seg);
          if (entry) {
            hit = entry;
            hitLen = len;
            break;
          }
        }
      }
      if (hit) {
        let orig = '';
        for (let k = 0; k < hitLen; k++) orig += chars[i + k];
        out.push({ start: i, end: i + hitLen, src: orig, dst: hit.val, tag: hit.tag });
        i += hitLen;
      } else {
        const cEntry = charMap.get(ch);
        if (cEntry) {
          out.push({ start: i, end: i + 1, src: ch, dst: cEntry.val, tag: cEntry.tag });
        } else {
          out.push({ start: i, end: i + 1, src: ch, dst: ch, tag: 'same' });
        }
        i++;
      }
    }
    return out;
  }

  // Fast plain-string pipeline (used when diff highlighting is off).
  function applyPassFast(text, pass) {
    if (!text) return '';
    const chars = Array.from(text);
    const n = chars.length;
    const { chars: charMap, phrases } = pass;
    let out = '';
    for (let i = 0; i < n;) {
      const ch = chars[i];
      const bucket = phrases.get(ch);
      let hit = null;
      let hitLen = 0;
      if (bucket) {
        const limit = Math.min(bucket.maxLen, n - i);
        for (let len = limit; len >= 2; len--) {
          let seg = '';
          for (let k = 0; k < len; k++) seg += chars[i + k];
          const entry = bucket.map.get(seg);
          if (entry) {
            hit = entry;
            hitLen = len;
            break;
          }
        }
      }
      if (hit) {
        out += hit.val;
        i += hitLen;
      } else {
        const cEntry = charMap.get(ch);
        out += cEntry ? cEntry.val : ch;
        i++;
      }
    }
    return out;
  }

  // Compose two passes preserving exact original-to-final span provenance.
  // Invariant: segments.map(s => s.src).join('') === input
  //            segments.map(s => s.dst).join('') === output
  function runTwoPassesWithDiff(text, pass1, pass2) {
    if (!text) return { output: '', segments: [] };
    const origChars = Array.from(text);
    const p1Spans = runPass(origChars, pass1);

    // Flatten pass-1 output into codepoints while recording origin span index.
    const p1Chars = [];
    const p1SpanOfChar = [];
    for (let sIdx = 0; sIdx < p1Spans.length; sIdx++) {
      const cs = Array.from(p1Spans[sIdx].dst);
      for (let cIdx = 0; cIdx < cs.length; cIdx++) {
        p1Chars.push(cs[cIdx]);
        p1SpanOfChar.push(sIdx);
      }
    }

    const p2Spans = runPass(p1Chars, pass2);

    // Merge adjacent pass-1 spans whenever a pass-2 match crosses their boundary.
    const p2Map = p1Spans.map(() => []);
    const groupEnd = p1Spans.map((_, idx) => idx);
    for (let mIdx = 0; mIdx < p2Spans.length; mIdx++) {
      const m = p2Spans[mIdx];
      const firstS = p1SpanOfChar[m.start];
      const lastS = p1SpanOfChar[m.end - 1];
      if (lastS > groupEnd[firstS]) groupEnd[firstS] = lastS;
      p2Map[firstS].push(m);
    }

    const rawSegments = [];
    let idx = 0;
    while (idx < p1Spans.length) {
      let end = groupEnd[idx];
      let k = idx + 1;
      while (k <= end) {
        if (groupEnd[k] > end) end = groupEnd[k];
        k++;
      }

      let orig = '';
      let dst = '';
      let hasPhrase = false;
      for (let sIdx = idx; sIdx <= end; sIdx++) {
        orig += p1Spans[sIdx].src;
        if (p1Spans[sIdx].tag === 'phrase' && p1Spans[sIdx].src !== p1Spans[sIdx].dst) {
          hasPhrase = true;
        }
        for (const m of p2Map[sIdx]) {
          dst += m.dst;
          if (m.tag === 'phrase' && m.src !== m.dst) hasPhrase = true;
        }
      }

      const changed = orig !== dst;
      if (!changed) {
        rawSegments.push({ src: orig, dst, changed: false, kind: 'same' });
      } else if (hasPhrase) {
        rawSegments.push({ src: orig, dst, changed: true, kind: 'phrase' });
      } else {
        // When a single unchanged multi-char segment (e.g. a guard phrase like 皇后 or
        // a mixed phrase like 头发 -> 頭髮) comes through, split unchanged leading/trailing
        // codepoints only when lengths match so highlighting stays laser-precise!
        const sArr = Array.from(orig);
        const dArr = Array.from(dst);
        if (sArr.length === dArr.length && sArr.length > 1) {
          for (let c = 0; c < sArr.length; c++) {
            const sc = sArr[c];
            const dc = dArr[c];
            rawSegments.push({ src: sc, dst: dc, changed: sc !== dc, kind: sc !== dc ? 'char' : 'same' });
          }
        } else {
          rawSegments.push({ src: orig, dst, changed: true, kind: 'char' });
        }
      }
      idx = end + 1;
    }

    // Coalesce consecutive unchanged segments for crisp, compact DOM rendering.
    const segments = [];
    for (const seg of rawSegments) {
      const prev = segments[segments.length - 1];
      if (prev && !prev.changed && !seg.changed) {
        prev.src += seg.src;
        prev.dst += seg.dst;
      } else {
        segments.push(seg);
      }
    }

    return {
      output: segments.map(s => s.dst).join(''),
      segments
    };
  }

  function getPasses(mode) {
    switch (mode) {
      case 's2twp': return [passST, passTWP];
      case 's2tw': return [passST, passTWOnly];
      case 'tw2sp': return [passTWRevP, passTS];
      case 'tw2s': return [passTWRevOnly, passTS];
      default: return [passST, passTWP];
    }
  }

  function detectScript(text, options = {}) {
    const revPhrases = options.tw2sp !== false;
    let simpScore = 0;
    let tradScore = 0;
    if (text) {
      for (const ch of text) {
        if (simpSet.has(ch)) simpScore++;
        else if (tradSet.has(ch)) tradScore++;
      }
    }
    if (tradScore > simpScore) {
      return { script: 'trad', simpScore, tradScore, resolvedMode: revPhrases ? 'tw2sp' : 'tw2s' };
    }
    if (simpScore > tradScore) {
      return { script: 'simp', simpScore, tradScore, resolvedMode: 's2twp' };
    }
    return { script: 'neutral', simpScore, tradScore, resolvedMode: 's2twp' };
  }

  const SRT_DETECT_RE = /^\uFEFF?\s*\d+\r?\n\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/;
  const SRT_TIME_RE = /^\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/;
  const SRT_TAG_SPLIT_RE = /(<\/?[a-zA-Z][^>]*>|\{\\[^}]*\})/g;

  function isSrtContent(text, filename = '') {
    if (typeof filename === 'string' && /\.srt$/i.test(filename)) return true;
    return SRT_DETECT_RE.test(text || '');
  }

  function convertPlain(text, mode, withDiff) {
    const [pass1, pass2] = getPasses(mode);
    if (!withDiff) {
      const output = applyPassFast(applyPassFast(text, pass1), pass2);
      return { output, segments: null };
    }
    return runTwoPassesWithDiff(text, pass1, pass2);
  }

  function convertSrt(text, mode, withDiff) {
    const hasBom = text.startsWith('\uFEFF');
    const body = hasBom ? text.slice(1) : text;
    // Split keeping exact CRLF / LF line endings.
    const parts = body.split(/(\r\n|\n|\r)/);
    let output = hasBom ? '\uFEFF' : '';
    const segments = withDiff ? [] : null;
    if (withDiff && hasBom) {
      segments.push({ src: '\uFEFF', dst: '\uFEFF', changed: false, kind: 'same' });
    }

    let expectTime = false;
    let inCueText = false;

    const pushSame = str => {
      if (!str) return;
      output += str;
      if (withDiff) {
        const prev = segments[segments.length - 1];
        if (prev && !prev.changed) {
          prev.src += str;
          prev.dst += str;
        } else {
          segments.push({ src: str, dst: str, changed: false, kind: 'same' });
        }
      }
    };

    const pushConverted = str => {
      if (!str) return;
      const res = convertPlain(str, mode, withDiff);
      output += res.output;
      if (withDiff) {
        for (const seg of res.segments) {
          const prev = segments[segments.length - 1];
          if (prev && !prev.changed && !seg.changed) {
            prev.src += seg.src;
            prev.dst += seg.dst;
          } else {
            segments.push(seg);
          }
        }
      }
    };

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (i % 2 === 1) {
        pushSame(part);
        continue;
      }
      const trimmed = part.trim();
      if (!trimmed) {
        expectTime = false;
        inCueText = false;
        pushSame(part);
      } else if (!inCueText && /^\d+$/.test(trimmed)) {
        expectTime = true;
        pushSame(part);
      } else if (expectTime && SRT_TIME_RE.test(trimmed)) {
        expectTime = false;
        inCueText = true;
        pushSame(part);
      } else {
        expectTime = false;
        inCueText = true;
        const pieces = part.split(SRT_TAG_SPLIT_RE);
        for (let p = 0; p < pieces.length; p++) {
          if (p % 2 === 1) pushSame(pieces[p]);
          else pushConverted(pieces[p]);
        }
      }
    }

    return { output, segments };
  }

  function convert(text, options = {}) {
    const input = typeof text === 'string' ? text : String(text ?? '');
    const requestedMode = options.mode || 's2twp';
    const withDiff = Boolean(options.diff);
    const revPhrases = options.tw2sp !== false;
    const isSrt = Boolean(options.isSrt) || isSrtContent(input, options.filename);

    let resolvedMode = requestedMode;
    let detection = null;
    if (requestedMode === 'auto') {
      detection = detectScript(input, { tw2sp: revPhrases });
      resolvedMode = detection.resolvedMode;
    } else if (requestedMode === 'tw2sp' && !revPhrases) {
      resolvedMode = 'tw2s';
    } else if (!['s2twp', 's2tw', 'tw2sp', 'tw2s'].includes(requestedMode)) {
      resolvedMode = 's2twp';
    }

    const res = isSrt
      ? convertSrt(input, resolvedMode, withDiff)
      : convertPlain(input, resolvedMode, withDiff);

    let changedCount = 0;
    let phraseCount = 0;
    if (res.segments) {
      for (const s of res.segments) {
        if (s.changed) {
          changedCount++;
          if (s.kind === 'phrase') phraseCount++;
        }
      }
    }

    return {
      input,
      output: res.output,
      segments: res.segments,
      requestedMode,
      resolvedMode,
      detection,
      isSrt,
      changedCount,
      phraseCount
    };
  }

  const CJK_RE = /\p{Script=Han}/gu;
  function countStats(text) {
    if (!text) return { chars: 0, noSpace: 0, cjk: 0, lines: 0 };
    const clean = text.replace(/\r\n?/g, '\n');
    const chars = Array.from(clean).length;
    const noSpace = Array.from(clean.replace(/\s+/g, '')).length;
    const cjkMatches = clean.match(CJK_RE);
    const lines = clean.split('\n').length;
    return { chars, noSpace, cjk: cjkMatches ? cjkMatches.length : 0, lines };
  }

  return { convert, detectScript, isSrtContent, countStats };
}

if (typeof module !== 'undefined') module.exports = { createConverter };
