// 질문 페이지: 수준 탭 전환, 인쇄, 주소로 탭 기억(#basic 등)
{
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const sheets = [...document.querySelectorAll('.sheet')];
  const show = id => {
    tabs.forEach(t => {
      const on = t.dataset.id === id;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    sheets.forEach(s => { s.hidden = s.id !== 'sheet-' + id; s.classList.toggle('printing', s.id === 'sheet-' + id); });
    const label = document.getElementById('print-label');
    const cur = tabs.find(t => t.dataset.id === id);
    if (label && cur) label.textContent = cur.textContent.trim();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { show(t.dataset.id); history.replaceState(null, '', '#' + t.dataset.id); });
    t.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      n.focus(); n.click();
    });
  });
  const start = location.hash.slice(1);
  show(tabs.some(t => t.dataset.id === start) ? start : (tabs[0] && tabs[0].dataset.id));
  const btn = document.getElementById('print');
  if (btn) btn.addEventListener('click', () => window.print());
}
