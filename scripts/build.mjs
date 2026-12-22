// data/questions.json 으로 정적 사이트(dist/)를 만든다. 실행: npm run build
// 질문마다 페이지 하나: AI 답 비교 카드 + 수준별 활동지 3장 + 강사용 해설.
import { readFile, writeFile, mkdir, rm, copyFile, access } from 'node:fs/promises';
import { esc, analyze, summaryChips, compareCards, worksheetBasic, worksheetMid, worksheetAdv, teacherNotes } from '../src/worksheet.mjs';

const root = new URL('../', import.meta.url);
const SITE = (process.env.SITE_URL || process.env.URL || 'https://ai-literacy-kit.netlify.app').replace(/\/$/, '');
// GitHub Pages처럼 하위 경로에서 열릴 때: BASE_PATH=/저장소이름
const BASE = (process.env.BASE_PATH || '').replace(/\/$/, '');
const fixPaths = html => BASE ? html.replace(/(href|src)="\/(?!\/)/g, `$1="${BASE}/`) : html;
const exists = p => access(new URL(p, root)).then(() => true, () => false);

const real = await exists('data/questions.json');
const data = JSON.parse(await readFile(new URL(real ? 'data/questions.json' : 'data/sample.json', root), 'utf8'));
const SAMPLE = !real;
if (SAMPLE) console.warn('data/questions.json 이 없어 예시 데이터(data/sample.json)로 만듭니다.');

const groupOf = new Map();
for (const c of data.categories) for (const s of c.questions) groupOf.set(s, { group: data.groups.find(g => g.id === c.group), cat: c });
const kindOf = g => (g?.id === 'health' ? 'health' : g?.id === 'money' ? 'money' : '');

const FONT = '<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">';
const page = ({ title, desc, shareDesc = '', path, body, jsonld = '' }) => fixPaths(`<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(shareDesc || desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:locale" content="ko_KR">
<meta property="og:site_name" content="AI 리터러시 실습 키트">
<meta property="og:image" content="${SITE}/og.png?v=1">
<meta property="og:image:secure_url" content="${SITE}/og.png?v=1">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="같은 질문, AI 6곳의 다른 답 — 실제 데이터로 만드는 수준별 수업 활동지">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${SAMPLE ? '<meta name="robots" content="noindex">' : ''}
${FONT}
<link rel="stylesheet" href="/style.css">
${jsonld}
</head>
<body>
${SAMPLE ? '<p class="sample-banner">예시 데이터로 만든 미리보기입니다. 실제 서비스는 GenRank.com API에서 받은 이번 주 데이터를 씁니다.</p>' : ''}
<header class="top"><div class="wrap"><a class="brand" href="/">AI 리터러시 실습 키트</a>
<nav aria-label="주요 메뉴"><a href="/#topics">수업 주제</a><a href="/#how">사용법</a><a href="https://www.genrank.com/ko-kr" rel="noopener">GenRank.com</a></nav></div></header>
${body}
<footer class="site-foot"><div class="wrap">
<p>데이터 출처: <a href="https://www.genrank.com/ko-kr" rel="noopener">GenRank.com</a> · AI 서비스 6곳에 매주 같은 질문을 하고 받은 답을 씁니다. ${esc((data.fetched_at || '').slice(0, 10))} 받음.</p>
<p>이 사이트는 어떤 제품이나 서비스도 추천하지 않습니다. AI 답을 비교하고 확인하는 연습을 돕습니다. 활동지에는 개인정보를 적거나 저장하지 않습니다.</p>
</div></footer>
</body>
</html>`);

const qs = data.questions.filter(q => groupOf.has(q.slug));
const stats = new Map(qs.map(q => [q.slug, analyze(q)]));

// ---------- 질문 페이지 ----------
await rm(new URL('dist/', root), { recursive: true, force: true });
await mkdir(new URL('dist/q/', root), { recursive: true });

for (const q of qs) {
  const a = stats.get(q.slug);
  const { group, cat } = groupOf.get(q.slug);
  const kind = kindOf(group);
  const sheets = [
    ['basic', '입문 활동지', worksheetBasic(q, a, kind)],
    ['mid', '기본 활동지', worksheetMid(q, a, kind)],
    ['adv', '심화 활동지', worksheetAdv(q, a, kind)],
    ['teacher', '강사용 해설', teacherNotes(q, a)],
  ];
  const desc = `“${q.text}” 같은 질문에 AI ${a.answered.length}곳이 어떻게 다르게 답했는지 비교하고, 입문·기본·심화 수준별 AI 리터러시 수업 활동지를 바로 인쇄하세요.`;
  const body = `<main>
<section class="qhero"><div class="wrap">
<p class="crumb"><a href="/#${esc(group.id)}">${esc(group.title)}</a> · ${esc(cat.name)}</p>
<h1>${esc(q.text)}</h1>
<ul class="chips" aria-label="한눈에 보기">${summaryChips(a)}</ul>
</div></section>
<div class="wrap">
<section class="compare-wrap" aria-labelledby="cmp">
<h2 id="cmp" style="margin-top:26px;font-size:24px">AI ${a.surfaces.length}곳의 답 (${esc(q.week_start)} 주)</h2>
<p class="muted">같은 질문을 같은 주에 물었을 때 각 AI가 말한 이름을 나온 순서대로 보여 줍니다.</p>
<div class="compare">${compareCards(a)}</div>
<p class="src-line">출처: <a href="https://www.genrank.com/ko-kr/q/${esc(q.slug)}" rel="noopener">GenRank.com에서 이 질문의 답변 전문과 순위 보기</a></p>
</section>
<div class="tabs" role="tablist" aria-label="활동지 수준">${sheets.map(([id, label]) => `<button role="tab" id="tab-${id}" data-id="${id}" aria-controls="sheet-${id}" aria-selected="false" tabindex="-1">${label}</button>`).join('')}</div>
<div class="toolbar"><p class="muted">탭을 고른 뒤 인쇄하면 그 활동지만 A4 한 장 남짓으로 나옵니다.</p><button class="btn" id="print" type="button"><span id="print-label">입문 활동지</span> 인쇄</button></div>
${sheets.map(([id, , html]) => `<article class="sheet" id="sheet-${id}" role="tabpanel" aria-labelledby="tab-${id}" hidden>${html}</article>`).join('\n')}
</div>
</main>
<script src="/page.js" defer></script>`;
  const jsonld = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'LearningResource', name: `AI 리터러시 활동지: ${q.text}`,
    description: desc, inLanguage: 'ko', learningResourceType: 'Worksheet', educationalLevel: ['입문', '기본', '심화'],
    isBasedOn: `https://www.genrank.com/ko-kr/q/${q.slug}`, url: `${SITE}/q/${q.slug}/`,
  }).replace(/</g, '\\u003c')}</script>`;
  await mkdir(new URL(`dist/q/${q.slug}/`, root), { recursive: true });
  await writeFile(new URL(`dist/q/${q.slug}/index.html`, root), page({ title: `${q.text} — AI 6곳 답 비교 활동지`, desc, path: `/q/${q.slug}/`, body, jsonld }));
}

// ---------- 첫 화면 ----------
const pick = qs.map(q => [q, stats.get(q.slug)]).sort((x, y) => (y[1].firsts.length + y[1].noNames.length) - (x[1].firsts.length + x[1].noNames.length))[0];
const demo = pick ? (() => {
  const [q, a] = pick;
  const rows = a.surfaces.filter(s => s.answered).map(s => `<div class="row"><b>${esc(s.name)}</b><span${s.first ? '' : ' class="none"'}>${s.first ? esc(s.first.name) : '이름을 말하지 않음'}</span></div>`).join('');
  return `<a class="demo" href="/q/${esc(q.slug)}/" style="display:block;text-decoration:none"><p class="dq">“${esc(q.text)}”</p>${rows}<p class="note">각 AI가 맨 처음 말한 이름 · ${esc(q.week_start)} 주 · 출처 GenRank.com</p></a>`;
})() : '';

const groupsHtml = data.groups.map(g => {
  const cats = data.categories.filter(c => c.group === g.id);
  const cards = cats.flatMap(c => c.questions.map(s => qs.find(q => q.slug === s)).filter(Boolean).map(q => {
    const a = stats.get(q.slug);
    const stat = a.firsts.length > 1 ? `1위가 ${a.firsts.length}가지로 갈림` : a.noNames.length ? `${a.noNames.length}곳은 이름을 안 댐` : `출처 ${a.allCites.length}개 비교`;
    return `<a class="qcard" href="/q/${esc(q.slug)}/"><span class="cat">${esc(c.name)}</span><p class="t">${esc(q.text)}</p><span class="stat">${esc(stat)}</span></a>`;
  }));
  if (!cards.length) return '';
  return `<section class="group" id="${esc(g.id)}"><h3>${esc(g.title)}${g.caution ? '<span class="flag">확인이 꼭 필요한 주제</span>' : ''}</h3><p class="lead">${esc(g.lead)}</p><div class="cards">${cards.join('')}</div></section>`;
}).join('');

const index = page({
  shareDesc: 'ChatGPT·네이버 AI 등 6곳이 같은 질문에 어떻게 다르게 답했는지 실제 데이터로 보고, 입문·기본·심화 수업 활동지를 바로 인쇄하세요.',
  title: 'AI 리터러시 실습 키트 — 같은 질문, AI 6곳의 다른 답',
  desc: '같은 질문에 ChatGPT, Claude, Gemini, 네이버 AI 등 6곳이 어떻게 다르게 답하는지 실제 데이터로 보여 주고, 입문·기본·심화 수업 활동지를 바로 인쇄할 수 있는 강사·교사용 도구입니다.',
  path: '/',
  body: `<main>
<section class="hero"><div class="wrap hero-grid">
<div><h1>같은 질문,<br><em>AI 6곳의 다른 답.</em></h1>
<p class="lead">AI 답을 그대로 믿지 않는 연습은 실제로 답이 갈리는 걸 눈으로 볼 때 시작됩니다. 이번 주 실제 데이터로 AI 리터러시 수업 활동지를 바로 만들어 인쇄하세요.</p>
<ol class="steps" id="how"><li><b>1. 주제 고르기</b>수강생에게 맞는 질문을 고릅니다.</li><li><b>2. 수준 고르기</b>입문·기본·심화 활동지 중 하나를 고릅니다.</li><li><b>3. 인쇄해서 수업</b>강사용 해설에 정답과 진행 순서가 있습니다.</li></ol></div>
${demo}
</div></section>
<section class="band" id="topics"><div class="wrap">
<h2>수업 주제</h2><p class="lead">질문 ${qs.length}개 · 매주 새로 측정한 GenRank.com 데이터 · 카드를 누르면 AI 답 비교와 활동지가 나옵니다.</p>
${groupsHtml}
</div></section>
</main>`,
  jsonld: `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'AI 리터러시 실습 키트', url: SITE + '/', inLanguage: 'ko' })}</script>`,
});
await writeFile(new URL('dist/index.html', root), index);

// ---------- 부속 파일 ----------
await copyFile(new URL('src/style.css', root), new URL('dist/style.css', root));
await copyFile(new URL('src/page.js', root), new URL('dist/page.js', root));
await copyFile(new URL('src/og.png', root), new URL('dist/og.png', root));
await writeFile(new URL('dist/favicon.svg', root), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0b1f4b"/><rect x="12" y="16" width="18" height="32" rx="4" fill="#fff"/><rect x="34" y="16" width="18" height="32" rx="4" fill="#e0115f"/></svg>');
const urls = ['/', ...qs.map(q => `/q/${q.slug}/`)];
await writeFile(new URL('dist/sitemap.xml', root), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}${u}</loc><lastmod>${(data.fetched_at || '').slice(0, 10)}</lastmod></url>`).join('\n')}\n</urlset>\n`);
await writeFile(new URL('dist/robots.txt', root), SAMPLE ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
await writeFile(new URL('dist/404.html', root), page({ title: '페이지를 찾을 수 없습니다', desc: '', path: '/404', body: '<main class="wrap band"><h2>페이지를 찾을 수 없습니다</h2><p><a href="/">처음으로</a></p></main>' }));
console.log(`빌드 완료: 질문 ${qs.length}개 → dist/  (${SAMPLE ? '예시 데이터' : '실제 데이터'})`);
