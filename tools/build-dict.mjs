// Build compact, zero-dependency OpenCC dictionary data for zh-convert.
// Usage: node tools/build-dict.mjs <path-to-opencc-dict-dir> [commit-sha]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

function parseDict(filePath) {
  const raw = readFileSync(filePath, 'utf8').replaceAll('\r\n', '\n');
  const map = new Map();
  for (const line of raw.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const key = line.slice(0, tab);
    const val = line.slice(tab + 1).split(' ')[0];
    if (!key) continue;
    map.set(key, val);
  }
  return map;
}

function reverseVariants(twVariants) {
  const rev = new Map();
  for (const [k, v] of twVariants.entries()) {
    if (k === v) continue;
    if (!rev.has(v)) rev.set(v, k);
  }
  return rev;
}

function buildMaxMatchConvert(dictList) {
  const merged = new Map();
  let maxLen = 1;
  // Earlier dicts win on duplicate keys (short_circuit / union priority)
  for (const d of dictList) {
    for (const [k, v] of d.entries()) {
      if (!merged.has(k)) {
        merged.set(k, v);
        const len = Array.from(k).length;
        if (len > maxLen) maxLen = len;
      }
    }
  }
  return text => {
    const chars = Array.from(text);
    let out = '';
    for (let i = 0; i < chars.length;) {
      let matched = false;
      const limit = Math.min(maxLen, chars.length - i);
      for (let len = limit; len >= 1; len--) {
        const seg = chars.slice(i, i + len).join('');
        if (merged.has(seg)) {
          out += merged.get(seg);
          i += len;
          matched = true;
          break;
        }
      }
      if (!matched) {
        out += chars[i];
        i++;
      }
    }
    return out;
  };
}

function serialize(map) {
  const rows = [];
  for (const [k, v] of map.entries()) {
    if (k.includes('\t') || k.includes('\n') || v.includes('\t') || v.includes('\n')) {
      throw Error('Unexpected delimiter in OpenCC entry: ' + k);
    }
    rows.push(k === v ? k : k + '\t' + v);
  }
  return rows.join('\n');
}

function safeJsonString(str) {
  return JSON.stringify(str)
    .replaceAll('<\\/script', '<\\\\/script')
    .replaceAll('</script', '<\\/script')
    .replaceAll('</Script', '<\\/Script')
    .replaceAll('</SCRIPT', '<\\/SCRIPT');
}

export function buildOpenCCData(srcDir, commitSha = 'unknown') {
  const stChars = parseDict(join(srcDir, 'STCharacters.txt'));
  const stPhrases = parseDict(join(srcDir, 'STPhrases.txt'));
  const tsChars = parseDict(join(srcDir, 'TSCharacters.txt'));
  const tsPhrases = parseDict(join(srcDir, 'TSPhrases.txt'));
  const twPhrases = parseDict(join(srcDir, 'TWPhrases.txt'));
  const twPhrasesRev = parseDict(join(srcDir, 'TWPhrasesRev.txt'));
  const twVariants = parseDict(join(srcDir, 'TWVariants.txt'));
  const twVariantsPhrases = parseDict(join(srcDir, 'TWVariantsPhrases.txt'));
  const twVariantsRevPhrases = parseDict(join(srcDir, 'TWVariantsRevPhrases.txt'));
  const twVariantsRev = reverseVariants(twVariants);

  // Mirror OpenCC BUILD.bazel generate_STPhrases_GeneratedFromRegionalPhrases using t2s on TWPhrases keys.
  const t2sConvert = buildMaxMatchConvert([tsPhrases, tsChars]);
  let generatedCount = 0;
  for (const twKey of twPhrases.keys()) {
    const sKey = t2sConvert(twKey);
    if (sKey && Array.from(sKey).length >= 2 && !stPhrases.has(sKey)) {
      stPhrases.set(sKey, twKey);
      generatedCount++;
    }
  }

  // Filter out pure single-char identity mappings from phrase maps (never needed for mmseg boundaries).
  for (const m of [stPhrases, tsPhrases, twPhrases, twPhrasesRev, twVariantsPhrases, twVariantsRevPhrases]) {
    for (const [k, v] of m.entries()) {
      if (Array.from(k).length === 1 && k === v) m.delete(k);
    }
  }

  // Build compact JS data bundle.
  // Identity pairs (e.g. 皇后 -> 皇后) are stored as key-only lines to save bytes while preserving segmentation.
  const payload = {
    stChars: serialize(stChars),
    stPhrases: serialize(stPhrases),
    tsChars: serialize(tsChars),
    tsPhrases: serialize(tsPhrases),
    twPhrases: serialize(twPhrases),
    twPhrasesRev: serialize(twPhrasesRev),
    twVariants: serialize(twVariants),
    twVariantsPhrases: serialize(twVariantsPhrases),
    twVariantsRev: serialize(twVariantsRev),
    twVariantsRevPhrases: serialize(twVariantsRevPhrases)
  };

  // Distinctive characters for reliable auto-detection (exclude neutral chars appearing on both sides unchanged).
  const onlySimp = new Set();
  const onlyTrad = new Set();
  for (const [s, t] of stChars.entries()) {
    if (s !== t && !tsChars.has(s)) {
      onlySimp.add(s);
    }
  }
  for (const [t, s] of tsChars.entries()) {
    if (t !== s && !stChars.has(t)) {
      onlyTrad.add(t);
    }
  }
  // Remove a few ambiguous cross-script characters that appear commonly in both (e.g. 面, 台, 干, 后, 里, 发, 只, 系, 松).
  for (const amb of ['面', '台', '干', '后', '里', '发', '只', '系', '松', '余', '游', '斗', '谷', '丑', '范', '杰', '朱', '沈', '周', '于', '云', '板', '表', '卜', '才', '回', '合', '划', '几', '家', '克', '困', '累', '历', '了', '霉', '蒙', '弥', '秋', '曲', '舍', '术', '涂', '咸', '向', '御', '郁', '征', '症', '致', '制', '钟', '准']) {
    onlySimp.delete(amb);
    onlyTrad.delete(amb);
  }
  // Also ensure characters in TWVariants standard forms count as Traditional hints (e.g. 著, 裡, 眾, 為, 啟).
  for (const [hk, tw] of twVariants.entries()) {
    if (hk !== tw && !onlySimp.has(tw) && !stChars.has(tw)) {
      onlyTrad.add(tw);
    }
  }
  payload.detectSimp = Array.from(onlySimp).join('');
  payload.detectTrad = Array.from(onlyTrad).join('');

  const header = [
    '/*',
    ' * OpenCC Dictionary Bundle for zh-convert',
    ' * Derived and reformatted from Open Chinese Convert (BYVoid/OpenCC)',
    ' * Source: https://github.com/BYVoid/OpenCC (commit ' + commitSha + ')',
    ' * License: Apache License 2.0 (see THIRD_PARTY_NOTICES.txt)',
    ' * Modifications: Primary (first) candidate extracted per key; identity phrase',
    ' * mappings stored as key-only lines; STPhrases supplemented with t2s-mapped',
    ' * TWPhrases keys (' + generatedCount + ' entries) mirroring OpenCC s2twp segmentation;',
    ' * TWVariantsRev derived by reversing TWVariants; auto-detection sets computed.',
    ' */',
    "'use strict';",
    '',
    'const OPENCC_DATA = {'
  ];
  const entries = Object.entries(payload).map(([k, v]) => '  ' + k + ': ' + safeJsonString(v));
  const code = header.join('\n') + '\n' + entries.join(',\n') + '\n};\n' +
    "if (typeof module !== 'undefined') module.exports = { OPENCC_DATA };\n";

  if (/<\/script/i.test(code)) {
    throw Error('Generated opencc-data.js contains unsafe closing script tag!');
  }
  return { code, stats: {
    stChars: stChars.size, stPhrases: stPhrases.size, generatedFromTW: generatedCount,
    tsChars: tsChars.size, tsPhrases: tsPhrases.size,
    twPhrases: twPhrases.size, twPhrasesRev: twPhrasesRev.size,
    twVariants: twVariants.size, twVariantsPhrases: twVariantsPhrases.size,
    twVariantsRev: twVariantsRev.size, twVariantsRevPhrases: twVariantsRevPhrases.size,
    detectSimp: onlySimp.size, detectTrad: onlyTrad.size,
    bytes: Buffer.byteLength(code)
  }};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const srcDir = process.argv[2];
  if (!srcDir || !existsSync(srcDir)) {
    console.error('Usage: node tools/build-dict.mjs <opencc-dict-dir> [commit-sha]');
    process.exit(1);
  }
  const shaFile = join(srcDir, 'COMMIT.txt');
  const commit = process.argv[3] || (existsSync(shaFile) ? readFileSync(shaFile, 'utf8').trim() : 'unknown');
  const { code, stats } = buildOpenCCData(srcDir, commit);
  writeFileSync('opencc-data.js', code);
  console.log('Wrote opencc-data.js:', JSON.stringify(stats));
}
