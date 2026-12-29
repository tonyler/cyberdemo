// The Blog tab: the posts of cosmos.network/blog, in pages that fit the window. The list is blog.json, which
// blog/main.blood makes from the blog's own page. Its words go on the page as text only, and every link is
// built here, so nothing in the list can lead anywhere else.
const HOME = 'https://cosmos.network/blog/', PICTURES = 'https://cdn.sanity.io/images/9xlod89z/production/';
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const day = date => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const GAP = 24;

export function createBlog({ small, choose }) {
  let list = null, found = [], topic = 'all', from = 0, until = 0, failed = false, read = 0, busy = false;
  const box = $('posts'), pager = $('pager').cloneNode(true), place = pager.querySelector('span');
  pager.id = 'turn'; place.id = 'turned'; pager.setAttribute('aria-label', 'Pages of posts'); $('blog').append(pager);

  async function load() {
    if (busy) return; busy = true; failed = false; if (!list) draw();
    try {
      const res = await fetch('blog.json', { cache: 'no-cache', signal: AbortSignal.timeout?.(20000) }); if (!res.ok) throw new Error(res.status);
      const next = await res.json(), posts = next.posts.filter(p => /^[\w-]+$/.test(p.slug) && p.title);
      if (!posts.length) throw new Error('No posts');
      const top = found[from]?.slug; read = Date.now();
      if (list?.updated !== next.updated) { list = { updated: next.updated, posts }; sort(); from = from && top ? Math.max(0, found.findIndex(p => p.slug === top)) : 0; }
    } catch { failed = !list; }
    busy = false; draw();
  }
  const sort = () => { found = list.posts.filter(p => topic === 'all' || p.topic === topic); if (!found.length) { topic = 'all'; found = list.posts; } };   // an old link to a kind that is gone

  function card(p, side) {
    const picture = /^[\w-]+\.\w+$/.test(p.image) && el('img', { alt: '', decoding: 'async', referrerPolicy: 'no-referrer', onerror() { this.remove(); }, src: `${PICTURES}${p.image}?${side ? 'w=320&h=240' : 'w=720&h=440'}&fit=crop&sat=-100&q=70&auto=format` });
    return el('li', {}, el('a', { href: HOME + p.slug, target: '_blank', rel: 'noopener noreferrer' }, picture,
      el('span', { className: 'meta' }, el('time', { dateTime: p.date, textContent: day(p.date) }), p.topic && ' · ' + p.topic),
      el('b', { textContent: p.title }), p.text && el('span', { className: 'text', textContent: p.text })));
  }
  /// Whole rows of posts only: as many as the window has room for. back: the page that ends just before `at`.
  function show(at, back = false) {
    box.style.minHeight = ''; const w = box.clientWidth, h = box.clientHeight, n = found.length, side = w < 700 || h < 330;
    const cols = side ? w < 600 ? 1 : 2 : Math.max(2, Math.min(5, Math.floor((w + GAP) / (270 + GAP))));
    let rows = Math.max(1, Math.floor((h + GAP) / (side ? 84 : 300 + GAP)));
    if (back && at <= cols * rows) { back = false; at = 0; }
    box.classList.toggle('side', side); box.classList.toggle('brief', side && cols === 1 && h < 430); box.style.setProperty('--cols', cols);
    const all = found.slice(back ? Math.max(0, at - cols * rows) : at, back ? at : at + cols * rows).map(p => card(p, side));
    for (; ; rows--) {                                                                  // long words: fewer rows, never cut text
      const some = back ? all.slice(-cols * rows) : all.slice(0, cols * rows);
      box.style.setProperty('--rows', rows); box.replaceChildren(...some);
      from = back ? at - some.length : at; until = from + some.length;
      if (rows === 1 || box.scrollHeight <= box.clientHeight + 1) break;
    }
    if (side && box.scrollHeight > box.clientHeight + 1) box.classList.add('brief');
    if (box.scrollHeight > box.clientHeight + 1) box.style.minHeight = box.scrollHeight + 'px';   // a tiny window: the page grows instead
    place.textContent = `${from + 1}${until > from + 1 ? '-' + until : ''} of ${n}`;
    pager.querySelectorAll('button').forEach(b => b.setAttribute('aria-disabled', String(['first', 'back'].includes(b.dataset.go) ? !from : until >= n)));
  }
  const turn = { first: () => from && show(0), back: () => from && show(from, true), next: () => until < found.length && show(until), last: () => until < found.length && show(found.length, true) };
  pager.addEventListener('click', e => { const b = e.target.closest('button'); if (b) turn[b.dataset.go](); });
  document.addEventListener('keydown', e => { const k = { PageUp: 'back', PageDown: 'next' }[e.key]; if (k && list && !$('blog').hidden && !e.target.closest?.('select')) { e.preventDefault(); turn[k](); } });

  function topics() {
    const names = ['all', ...new Set(list.posts.map(p => p.topic).filter(Boolean))], word = t => t === 'all' ? small.matches ? 'All posts' : 'All' : t, held = $('topics').contains(document.activeElement);
    if (small.matches) { const s = el('select', { ariaLabel: 'Kind of post', onchange: () => choose(s.value) }, ...names.map(t => el('option', { value: t, textContent: word(t), selected: t === topic }))); $('topics').replaceChildren(s); }
    else $('topics').replaceChildren(...names.map(t => el('button', { type: 'button', textContent: word(t), ariaPressed: String(t === topic), onclick: () => choose(t) })));
    if (held) $('topics').querySelector('select, [aria-pressed=true]')?.focus({ preventScroll: true });
  }
  function draw() {
    if ($('blog').hidden) return;
    pager.hidden = !list; $('blog-note').hidden = !!list;
    if (!list) { box.replaceChildren(); $('blog-note').replaceChildren(...failed ? ['The list of posts did not load. ', el('button', { type: 'button', textContent: 'Try again', onclick: load })] : ['Loading posts…']); return; }
    $('blog-date').textContent = 'List updated ' + day(list.updated); topics(); show(from); if (from && until === found.length) show(until, true);
  }

  let wait = 0, size = '';
  const refit = () => { const now = [box.clientWidth, box.clientHeight, small.matches].join(); if (now !== size && !box.style.minHeight) { size = now; draw(); } };
  if (window.ResizeObserver) new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(refit, 60); }).observe(box);
  addEventListener('resize', () => { box.style.minHeight = ''; clearTimeout(wait); wait = setTimeout(refit, 60); });
  document.fonts?.ready.then(draw);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('blog').hidden && Date.now() - read > 18e5) load(); });

  return {
    open(wanted, fresh) {
      if (fresh) from = 0;
      if (wanted !== topic) { topic = wanted; from = 0; if (list) sort(); }
      draw(); if (!list || Date.now() - read > 18e5) load();
    }
  };
}
