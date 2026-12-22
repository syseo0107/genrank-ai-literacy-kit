// 분석 규칙 확인: node scripts/test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { analyze, sourceType, worksheetBasic, esc } from '../src/worksheet.mjs';

const d = JSON.parse(await readFile(new URL('../data/sample.json', import.meta.url), 'utf8'));
const a = analyze(d.questions[0]);
assert.equal(a.answered.length, 6);
assert.equal(a.noNames.length, 1, '이름을 안 댄 AI 1곳');
assert.equal(a.firsts.length, 3, '1위 3가지');
assert.equal(sourceType({ domain: 'foodsafetykorea.go.kr' }), 'public');
assert.equal(sourceType({ domain: 'product.shopping.naver.com' }), 'shopping');
assert.equal(sourceType({ domain: 'juda9.tistory.com' }), 'community');
assert.equal(sourceType({ domain: 'x.example', type: 'media' }), 'media');
assert.equal(esc('<b>"'), '&lt;b&gt;&quot;');
assert.ok(worksheetBasic(d.questions[0], a, 'health').includes('의사·약사'));
console.log('통과');
