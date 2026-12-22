// GenRank.com API에서 수업용 질문과 AI 6곳의 답을 가져와 data/questions.json에 저장한다.
// 실행: npm run fetch   (.env 에 GENRANK_API_KEY 필요)
// 하루 요청 한도가 있으므로 필요한 만큼만 부른다. 데이터는 매주 바뀌니 주 1회 실행하면 된다.
import { readFile, writeFile } from 'node:fs/promises';

const BASE = 'https://www.genrank.com/api/v2';
const KEY = process.env.GENRANK_API_KEY;
if (!KEY || !KEY.startsWith('grk_')) {
  console.error('GENRANK_API_KEY가 없습니다. .env.example을 .env로 복사하고 키를 넣어 주세요.');
  process.exit(1);
}

let used = 0;
async function api(path, params = {}) {
  const url = new URL(BASE + path);
  url.searchParams.set('language', 'ko');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${KEY}` } });
    used++;
    if (res.status === 429 || res.status === 503) {
      const body = await res.json().catch(() => ({}));
      if (body.code === 'QUOTA_EXCEEDED') throw new Error('오늘 한도를 다 썼습니다: ' + body.error);
      const wait = Number(res.headers.get('retry-after') || 30);
      console.log(`  잠시 대기 ${wait}초 (${res.status})`);
      await new Promise(r => setTimeout(r, wait * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${path}: ${await res.text()}`);
    const left = res.headers.get('x-quota-remaining');
    if (left) process.stdout.write(`  [남은 하루 한도 ${left}] `);
    return res.json();
  }
  throw new Error('반복 실패: ' + path);
}
const pause = ms => new Promise(r => setTimeout(r, ms));

const topics = JSON.parse(await readFile(new URL('../data/topics.json', import.meta.url), 'utf8'));
// 수업에서 알아보기 쉽게 모델 이름 대신 서비스 이름을 붙인다
const LABELS = [[/naver.*brief/i, '네이버 AI 브리핑'], [/naver.*tab/i, '네이버 AI탭'], [/google.*overview/i, '구글 AI 개요'], [/gpt|openai/i, 'ChatGPT'], [/claude|anthropic/i, 'Claude'], [/gemini/i, 'Gemini']];
const label = m => (LABELS.find(([re]) => re.test(`${m.name} ${m.provider} ${m.model_id}`)) || [, m.name])[1];
const models = (await api('/models')).models.map(m => ({ ...m, model_name: m.name, name: label(m) }));
console.log('AI 서비스:', models.map(m => m.name).join(', '));

const categories = [];
const slugs = [];
for (const g of topics.groups) {
  for (const name of g.categories) {
    await pause(6500); // 분당 10건 한도 지키기
    const found = (await api('/categories', { q: name, limit: 5 })).categories || [];
    const cat = found.find(c => c.name_ko === name) || found[0];
    if (!cat) { console.log(`\n  카테고리 못 찾음: ${name}`); continue; }
    await pause(6500);
    const qs = ((await api(`/categories/${cat.key}/questions`, { limit: 50 })).questions || [])
      .filter(q => q.status === 'active' && !q.region_id && (q.gate?.published ?? true))
      .sort((a, b) => (b.rank?.score || 0) - (a.rank?.score || 0))
      .slice(0, topics.perCategory);
    console.log(`\n${g.title} / ${cat.name_ko}: ${qs.map(q => q.text).join(' | ')}`);
    categories.push({ group: g.id, key: cat.key, name: cat.name_ko, questions: qs.map(q => q.slug) });
    slugs.push(...qs.map(q => q.slug));
  }
}

const results = [];
for (let i = 0; i < slugs.length; i += 50) {
  await pause(6500);
  const r = await api('/questions/results', { slugs: slugs.slice(i, i + 50).join(',') });
  results.push(...(r.results || []));
  if (r.missing?.length) console.log('\n  결과 없음:', r.missing.join(', '));
}

// 필요한 것만 남긴다 (답변 원문은 앞부분만)
const slim = results.map(r => ({
  slug: r.question.slug,
  text: r.question.text,
  categories: r.question.categories,
  week_start: r.week_start,
  methodology_version: r.methodology_version,
  models: r.models.map(m => ({ model_id: m.model_id, name: label(m), model_name: m.name, provider: m.provider, weight: m.weight, web_search: m.web_search })),
  responses: r.responses.map(x => ({
    model_id: x.model_id,
    status: x.status,
    excerpt: String(x.response_text || '').replace(/\s+/g, ' ').slice(0, 600),
    entities: (x.entities || []).sort((a, b) => a.rank - b.rank).map(e => ({ name: e.name, slug: e.slug, rank: e.rank })),
    citations: (x.citations || []).map(c => ({ url: c.url, domain: c.domain, title: c.title, type: c.type })),
  })),
  cells_4w: r.cells_4w,
  entities: r.entities,
}));

const out = { fetched_at: new Date().toISOString(), source: 'GenRank.com', models, categories, groups: topics.groups, questions: slim };
await writeFile(new URL('../data/questions.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(`\n\n완료: 질문 ${slim.length}개, API 요청 ${used}회 → data/questions.json`);
