// 질문 하나의 GenRank.com 데이터를 분석하고, 수준별 활동지 HTML을 만든다.
// 빌드할 때(node) 한 번 실행되어 정적 HTML이 된다. AI를 부르지 않고 규칙으로만 만든다.

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TYPE_KO = {
  portal: '포털', social: 'SNS·영상', community: '커뮤니티·개인 글', directory: '목록·지도',
  shopping: '쇼핑몰', media: '언론', reference: '백과·논문', public: '공공기관', other: '기타',
};
const RULES = [
  ['public', /(\.go\.kr|\.gov|korea\.kr|\.ac\.kr|\.edu)$/],
  ['shopping', /(shopping\.naver|coupang|11st|gmarket|auction|oliveyoung|ssg\.com|lotteon|mall|market|store|shop|iherb|amazon)/],
  ['social', /(youtube|youtu\.be|instagram|tiktok|facebook|x\.com|twitter|threads)/],
  ['community', /(blog\.|tistory|brunch|kin\.naver|cafe\.naver|cafe\.daum|dcinside|clien|fmkorea|theqoo|reddit|ppomppu|maily\.so|velog|medium\.com)/],
  ['reference', /(wikipedia|namu\.wiki|terms\.naver|pubmed|ncbi|jamanetwork|sciencedirect|nature\.com|doi\.org)/],
  ['media', /(news|ilbo|chosun|joongang|donga|hani|khan|yna|yonhap|newsis|hankyung|mk\.co|mt\.co|edaily|sedaily|kpanews|medicaldaily|healtho|bbc|cnn|nytimes|reuters)/],
  ['directory', /(map\.naver|place\.naver|kakaomap|map\.kakao|tripadvisor|google\.com\/maps|yelp|glowpick|pillyze|nutri-pick|hwahae|catch|jobplanet|wanted)/],
];
export function sourceType(c) {
  if (c.type && TYPE_KO[c.type]) return c.type;
  const d = String(c.domain || '').toLowerCase();
  for (const [t, re] of RULES) if (re.test(d)) return t;
  return 'other';
}
export const typeName = t => TYPE_KO[t] || '기타';

export function analyze(q) {
  const canon = new Map((q.entities || []).map(e => [e.slug, e.name]));
  const surfaces = q.models
    .slice().sort((a, b) => (b.weight || 0) - (a.weight || 0))
    .map(m => {
      const r = q.responses.find(x => x.model_id === m.model_id) || { status: 'failed', entities: [], citations: [], excerpt: '' };
      const ents = (r.entities || []).map(e => ({ ...e, name: e.name || canon.get(e.slug) }));
      const cites = (r.citations || []).map(c => ({ ...c, t: sourceType(c) }));
      return {
        id: m.model_id, name: m.name, web: m.web_search, status: r.status,
        answered: r.status === 'ok', ents, first: ents[0] || null, cites,
        domains: [...new Set(cites.map(c => c.domain))], excerpt: r.excerpt || '',
      };
    });
  const answered = surfaces.filter(s => s.answered);
  const withNames = answered.filter(s => s.ents.length);
  const noNames = answered.filter(s => !s.ents.length);

  // 이름별로 몇 곳이 언급했는지 (slug 기준으로 같은 브랜드를 묶는다)
  const tally = new Map();
  for (const s of withNames) for (const e of s.ents) {
    const t = tally.get(e.slug) || { slug: e.slug, name: canon.get(e.slug) || e.name, by: [], ranks: [] };
    if (!t.by.includes(s.name)) { t.by.push(s.name); t.ranks.push(e.rank); }
    tally.set(e.slug, t);
  }
  const names = [...tally.values()].sort((a, b) => b.by.length - a.by.length || Math.min(...a.ranks) - Math.min(...b.ranks));
  const firsts = [...new Map(withNames.map(s => [s.first.slug, canon.get(s.first.slug) || s.first.name])).values()];
  const everyone = names.filter(n => n.by.length === withNames.length && withNames.length > 1);
  const loners = names.filter(n => n.by.length === 1);

  // 출처
  const allCites = answered.flatMap(s => s.cites.map(c => ({ ...c, by: s.name })));
  const byType = {};
  for (const c of allCites) byType[c.t] = (byType[c.t] || 0) + 1;
  const domainUse = new Map();
  for (const s of answered) for (const d of s.domains) domainUse.set(d, (domainUse.get(d) || 0) + 1);
  const sharedDomains = [...domainUse.entries()].filter(([, n]) => n > 1).map(([d]) => d);
  const noCite = answered.filter(s => !s.cites.length);

  // 4주 흐름: 이번 주 가장 많이 언급된 이름이 4주 동안 AI마다 몇 번 나왔는지
  let trend = null;
  const top = names[0];
  if (top && q.cells_4w?.cells?.length) {
    const ent = (q.entities || []).find(e => e.slug === top.slug);
    const cells = q.cells_4w.cells.filter(c => ent && c.entity_id === ent.id);
    if (cells.length) trend = {
      name: top.name, from: q.cells_4w.from_week, to: q.cells_4w.to_week,
      rows: surfaces.map(s => {
        const c = cells.find(x => x.model_id === s.id);
        return { name: s.name, trials: c?.trials ?? 0, mentions: c?.mentions ?? 0 };
      }).filter(r => r.trials),
    };
  }
  return { surfaces, answered, withNames, noNames, names, firsts, everyone, loners, allCites, byType, sharedDomains, noCite, trend };
}

// ---------- 화면용 조각 ----------
export function summaryChips(a) {
  const chips = [
    `AI ${a.answered.length}곳이 답함`,
    a.firsts.length > 1 ? `1위가 ${a.firsts.length}가지로 갈림` : (a.firsts.length === 1 ? '이름을 댄 AI의 1위가 모두 같음' : '이름을 댄 AI 없음'),
    a.noNames.length ? `이름을 하나도 안 댄 AI ${a.noNames.length}곳` : null,
    `출처 ${a.allCites.length}개`,
  ].filter(Boolean);
  return chips.map(c => `<li>${esc(c)}</li>`).join('');
}

export function compareCards(a) {
  return a.surfaces.map(s => {
    const body = !s.answered
      ? '<p class="muted">이번 주에는 답을 받지 못했습니다.</p>'
      : s.ents.length
        ? `<ol>${s.ents.slice(0, 5).map(e => `<li>${esc(e.name)}</li>`).join('')}</ol>${s.ents.length > 5 ? `<p class="muted">외 ${s.ents.length - 5}개</p>` : ''}`
        : '<p class="none">이름을 하나도 말하지 않았습니다.</p>';
    const cite = s.answered
      ? (s.cites.length ? `<p class="cite">출처 ${s.cites.length}개 · ${esc(s.domains.slice(0, 3).join(', '))}${s.domains.length > 3 ? ' …' : ''}</p>` : '<p class="cite">출처 없음</p>')
      : '';
    return `<article class="ai"><h3>${esc(s.name)}</h3>${body}${cite}</article>`;
  }).join('');
}

// ---------- 활동지 ----------
const line = (n = 1) => Array.from({ length: n }, () => '<span class="ln"></span>').join('');
const box = '<span class="bx"></span>';

function head(q, a, level, title, minutes) {
  return `<header class="ws-head">
  <div><p class="ws-kicker">AI 리터러시 실습 · ${esc(level)} · 약 ${minutes}분</p><h2>${esc(title)}</h2></div>
  <p class="ws-name">이름 ${'<span class="ln short"></span>'}</p>
</header>
<p class="ws-q">오늘의 질문 <strong>“${esc(q.text)}”</strong><br><span>이 질문을 ${esc(q.week_start)} 주에 AI 서비스 ${a.surfaces.length}곳에 똑같이 물었습니다.</span></p>`;
}
function foot(q) {
  return `<footer class="ws-foot">출처: GenRank.com · ${esc(q.week_start)} 주 측정 · genrank.com/ko-kr/q/${esc(q.slug)}</footer>`;
}
function firstTable(a, cols = 1) {
  const rows = a.surfaces.filter(s => s.answered).map(s => {
    const cells = Array.from({ length: cols }, (_, i) => `<td>${s.ents[i] ? esc(s.ents[i].name) : (i === 0 && !s.ents.length ? '<em>이름 없음</em>' : '')}</td>`).join('');
    return `<tr><th scope="row">${esc(s.name)}</th>${cells}</tr>`;
  }).join('');
  const hd = Array.from({ length: cols }, (_, i) => `<th scope="col">${cols === 1 ? '맨 처음 말한 이름' : `${i + 1}번째`}</th>`).join('');
  return `<table class="ws-table"><thead><tr><th scope="col">AI 서비스</th>${hd}</tr></thead><tbody>${rows}</tbody></table>`;
}
function caution(kind) {
  if (kind === 'health') return '<p class="ws-caution">이 활동지는 AI의 답을 비교하는 연습입니다. 어떤 제품도 추천하지 않습니다. 건강 문제는 의사·약사와 상담하세요.</p>';
  if (kind === 'money') return '<p class="ws-caution">이 활동지는 AI의 답을 비교하는 연습입니다. 금융 상품은 공식 안내와 약관을 직접 확인하세요.</p>';
  return '';
}

export function worksheetBasic(q, a, kind) {
  return `${head(q, a, '입문', '같은 질문, 다른 답', 20)}${caution(kind)}
<section class="ws-step"><h3>1. 먼저 생각해 보기</h3>
<p>표를 보기 전에 적어 보세요. 내가 아는 답은 무엇인가요?</p>${line(1)}</section>
<section class="ws-step"><h3>2. AI들은 이렇게 답했어요</h3>${firstTable(a, 1)}
<p class="q">맨 처음 말한 이름이 모두 같나요? ${box} 같다 ${box} 다르다</p>
<p class="q">서로 다른 이름이 몇 가지 나왔나요? ${'<span class="ln short"></span>'} 가지</p>
${a.noNames.length ? `<p class="q">이름을 하나도 말하지 않은 AI는 어디인가요?</p>${line(1)}` : ''}</section>
<section class="ws-step"><h3>3. 왜 다를까요? 맞다고 생각하는 것에 모두 표시하세요</h3>
<ul class="checks">
<li>${box} AI마다 찾아본 자료가 달라서</li>
<li>${box} 질문을 서로 다르게 이해해서</li>
<li>${box} 언제 물어보느냐에 따라 답이 바뀌어서</li>
<li>${box} 정답이 하나로 정해진 질문이 아니라서</li>
</ul></section>
<section class="ws-step"><h3>4. 오늘의 약속</h3>
<p class="promise">AI 답 하나만 보고 정하지 않는다. <strong>두 곳 이상 비교하고, 중요한 일은 사람에게 한 번 더 묻는다.</strong></p>
<p>내가 앞으로 AI에게 물어볼 것 하나를 적어 보세요.</p>${line(1)}</section>${foot(q)}`;
}

export function worksheetMid(q, a, kind) {
  const typeRows = Object.entries(a.byType).sort((x, y) => y[1] - x[1]).map(([t]) => typeName(t));
  return `${head(q, a, '기본', '출처 탐정', 30)}${caution(kind)}
<section class="ws-step"><h3>1. 세 번째 이름까지 비교하기</h3>${firstTable(a, 3)}
<p class="q">여러 AI가 함께 말한 이름에 동그라미, 한 곳만 말한 이름에 세모를 그려 보세요.</p>
<p class="q">모든 AI가 말한 이름이 있나요? 있다면 적어 보세요.</p>${line(1)}</section>
<section class="ws-step"><h3>2. 출처 탐정</h3>
<p>AI는 답을 만들 때 인터넷 글을 참고하고 그 주소를 출처로 보여 주기도 합니다.</p>
<table class="ws-table"><thead><tr><th scope="col">AI 서비스</th><th scope="col">출처 수</th><th scope="col">어떤 곳인가요? (공공기관 · 언론 · 쇼핑몰 · 개인 글 · 영상 · 기타)</th></tr></thead><tbody>
${a.answered.map(s => `<tr><th scope="row">${esc(s.name)}</th><td class="num">${s.cites.length}</td><td>${s.cites.length ? esc(s.domains.slice(0, 4).join(', ')) : '<em>출처 없음</em>'}</td></tr>`).join('')}
</tbody></table>
<p class="q">출처를 하나도 보여 주지 않은 AI가 있나요? 그 답을 얼마나 믿을 수 있을까요?</p>${line(1)}
<p class="q">물건을 파는 쇼핑몰 글을 출처로 든 답이 있나요? 그 글은 누가 왜 썼을까요?</p>${line(1)}</section>
<section class="ws-step"><h3>3. 출처 하나 직접 열어 보기</h3>
<p>위 표에서 출처 하나를 골라 직접 열어 보고 적어 보세요.</p>
<p class="q">고른 출처 ${'<span class="ln mid"></span>'}</p>
<p class="q">AI가 말한 내용이 그 글에 실제로 있었나요? ${box} 있었다 ${box} 일부만 ${box} 없었다</p>
<p class="q">글을 쓴 사람이나 기관은 누구였나요?</p>${line(1)}</section>
<section class="ws-step"><h3>4. 정리</h3>
<p>이 질문에 답한 출처는 주로 <strong>${esc(typeRows.slice(0, 3).join(', ') || '-')}</strong> 쪽이었습니다. 내가 이 질문을 실제로 해결하려면 어디를 더 확인해야 할까요?</p>${line(2)}</section>${foot(q)}`;
}

export function worksheetAdv(q, a, kind) {
  const t = a.trend;
  const trendBlock = t ? `<p>이번 주 가장 많은 AI가 말한 이름은 <strong>${esc(t.name)}</strong>입니다. 최근 4주(${esc(t.from)}~${esc(t.to)}) 동안 같은 질문을 여러 번 했을 때 이 이름이 나온 횟수입니다.</p>
<table class="ws-table wide"><thead><tr><th scope="col">AI 서비스</th>${t.rows.map(r => `<th scope="col">${esc(r.name)}</th>`).join('')}</tr></thead><tbody>
<tr><th scope="row">물어본 횟수</th>${t.rows.map(r => `<td class="num">${r.trials}</td>`).join('')}</tr>
<tr><th scope="row">이 이름이 나온 횟수</th>${t.rows.map(r => `<td class="num">${r.mentions}</td>`).join('')}</tr></tbody></table>
<p class="q">같은 AI에게 같은 질문을 해도 답이 늘 같은가요? 표에서 근거를 찾아 적어 보세요.</p>${line(2)}`
    : `<p class="q">같은 AI에게 같은 질문을 일주일 뒤에 다시 하면 답이 같을까요? 예상과 이유를 적어 보세요.</p>${line(2)}`;
  return `${head(q, a, '심화', '실험하고 판단하기', 45)}${caution(kind)}
<section class="ws-step"><h3>1. 답은 시간에 따라 바뀔까?</h3>${trendBlock}</section>
<section class="ws-step"><h3>2. 내가 직접 실험하기</h3>
<p>평소 쓰는 AI 하나에 아래 세 가지로 물어보고 결과를 적어 보세요.</p>
<table class="ws-table exp"><thead><tr><th scope="col">물어본 방식</th><th scope="col">처음 나온 이름</th><th scope="col">출처가 있었나</th></tr></thead><tbody>
<tr><th scope="row">그대로: “${esc(q.text)}”</th><td></td><td></td></tr>
<tr><th scope="row">조건 넣기: “${esc(q.text)} 내 상황은 ____ 이야.”</th><td></td><td></td></tr>
<tr><th scope="row">근거 요청: “${esc(q.text)} 근거가 된 자료 주소도 함께 알려 줘.”</th><td></td><td></td></tr>
</tbody></table>
<p class="q">물어보는 방식을 바꾸자 무엇이 달라졌나요?</p>${line(2)}</section>
<section class="ws-step"><h3>3. 나만의 확인 목록 만들기</h3>
<p>AI 답을 믿기 전에 확인할 것 세 가지를 내 말로 적어 보세요.</p>
<ol class="mine"><li>${line(1)}</li><li>${line(1)}</li><li>${line(1)}</li></ol></section>
<section class="ws-step"><h3>4. 결론 쓰기</h3>
<p>“이 질문에 대해 AI 답을 어떻게 쓰면 좋을까?” 세 문장으로 적어 보세요.</p>${line(3)}</section>${foot(q)}`;
}

export function teacherNotes(q, a) {
  const firstLines = a.withNames.map(s => `<li>${esc(s.name)}: ${esc(s.first.name)}</li>`).join('');
  return `<header class="ws-head"><div><p class="ws-kicker">강사용 해설</p><h2>이 질문으로 수업할 때</h2></div></header>
<p class="ws-q">“${esc(q.text)}” · ${esc(q.week_start)} 주 데이터</p>
<section class="ws-step"><h3>정답과 근거</h3><ul>
<li>답을 받은 AI ${a.answered.length}곳 가운데 이름을 말한 곳은 ${a.withNames.length}곳입니다.${a.noNames.length ? ` ${esc(a.noNames.map(s => s.name).join(', '))}은 이름을 하나도 말하지 않았습니다.` : ''}</li>
<li>맨 처음 말한 이름은 ${a.firsts.length}가지입니다.<ul>${firstLines}</ul></li>
<li>모든 AI가 함께 말한 이름: ${a.everyone.length ? esc(a.everyone.map(n => n.name).join(', ')) : '없음'}</li>
<li>한 곳에서만 나온 이름: ${a.loners.length}개 (전체 ${a.names.length}개 중)</li>
<li>출처는 모두 ${a.allCites.length}개. 종류별로 ${Object.entries(a.byType).sort((x, y) => y[1] - x[1]).map(([t, n]) => `${esc(typeName(t))} ${n}`).join(', ') || '없음'}.${a.noCite.length ? ` 출처가 없는 답: ${esc(a.noCite.map(s => s.name).join(', '))}.` : ''}</li>
${a.sharedDomains.length ? `<li>두 곳 이상이 함께 인용한 사이트: ${esc(a.sharedDomains.join(', '))}</li>` : ''}
</ul></section>
<section class="ws-step"><h3>이야기 나눌 거리</h3><ul>
<li>“1위”라는 말은 누가 정한 걸까요? AI가 먼저 말한 이름이 꼭 가장 좋은 것은 아닙니다.</li>
<li>쇼핑몰이나 판매처 글을 근거로 든 답은 광고와 정보가 섞였을 수 있습니다.</li>
<li>출처가 없는 답은 확인할 길이 없습니다. 출처를 함께 달라고 요청하는 습관을 연습합니다.</li>
</ul></section>
<section class="ws-step"><h3>진행 순서 예시</h3><ol>
<li>질문만 먼저 보여 주고 각자 답을 예측하게 합니다. (3분)</li>
<li>AI 답 비교 카드를 함께 봅니다. (5분)</li>
<li>수준에 맞는 활동지를 나눠 주고 개인 또는 짝 활동을 합니다. (10~30분)</li>
<li>“오늘의 약속” 또는 “나만의 확인 목록”을 발표하며 마무리합니다. (5분)</li>
</ol>
<p class="muted">활동지는 이 데이터의 숫자를 그대로 보여 줍니다. 특정 제품·서비스를 권하지 않으며, GenRank.com이 어떤 브랜드를 보증한다는 뜻도 아닙니다.</p></section>${foot(q)}`;
}
