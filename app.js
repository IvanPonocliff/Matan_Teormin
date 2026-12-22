{
const $m = document.getElementById('main');
const TOPICS = [['sets','Множества'],['seq','Последовательности'],['func','Функции и пределы'],['o','О-символика'],['cont','Непрерывность'],['diff','Дифференцируемость'],['param','Параметрическое задание'],['int','Интегрирование'],['task','Задачи']];
const TN = Object.fromEntries(TOPICS);

// ---------- helpers ----------
const kx = (t, d) => { try { return katex.renderToString(t, { throwOnError: false, displayMode: !!d }); } catch (e) { return t; } };
const tx = s => String(s).split("$").map((p, i) => i % 2 ? kx("\\displaystyle " + p) : p).join("");
const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
Q.forEach(q => q.id = hash(q.t + q.q + JSON.stringify(q.o || q.l || q.p)));
const QI = Object.fromEntries(Q.map((q, i) => [q.id, i]));
const range = n => [...Array(n).keys()];
const fmt = s => { s = Math.floor(s); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(v => String(v).padStart(2, '0')).join(':'); };
const pts = x => { const r = Math.round(x * 100) / 100; return String(r).replace('.', ','); };
const ball = x => { const r = Math.round(x * 100) / 100; return r === 1 ? 'балл' : (r > 0 && r < 1) || r % 1 ? 'балла' : [2, 3, 4].includes(r % 10) && !(r % 100 > 10 && r % 100 < 15) ? 'балла' : 'баллов'; };

// ---------- storage (только для одного браузера) ----------
const KEY = 'matan1:v1';
let ST = { q: {}, cfg: {} };
try { ST = Object.assign(ST, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) {} };

// ---------- state ----------
let view = 'train', S = null, finalView = false, tick = null;
const cfg = Object.assign({ topics: TOPICS.map(t => t[0]), n: 19, vn: 19, mode: 'all', trick: true }, ST.cfg);

function newSession(ids, variant) {
  S = { ids, variant: !!variant, i: 0, ans: {}, ord: {}, act: {}, t0: Date.now(), done: false, sc: null, rev: false };
  ids.forEach(id => {
    const q = Q[QI[id]];
    if (q.t === 'multi') S.ord[id] = shuf(range(q.o.length));
    if (q.t === 'single') { let o = shuf(range(q.o.length)); if (o.length >= 4 && Math.random() < .4) { const w = o.filter(i => i !== q.a); o = o.filter(i => i !== w[0]); } S.ord[id] = o; }
    if (q.t === 'match') S.ord[id] = shuf(range(q.r.length));
    if (q.t === 'build') S.ord[id] = shuf([...q.p.map((_, i) => 'p' + i), ...q.x.map((_, i) => 'x' + i)]);
  });
  finalView = false;
  go('quiz');
}
// Схема варианта: 19 вопросов, разделы — пропорционально 77 вопросам к зачёту,
// типы — как в образце (определения собираются из карточек, таблицы сопоставляются, теоремы — выбор ответа)
// Вес раздела = число вопросов к зачёту по нему (+ задачи); типы внутри раздела чередуются как в образце
const SECW = [['sets', 6], ['seq', 14], ['func', 12], ['o', 5], ['cont', 13], ['diff', 19], ['int', 8], ['task', 12]];
const CYC = { sets: ['build', 'multi', 'single', 'build'], seq: ['build', 'multi', 'single', 'build', 'multi'], func: ['build', 'multi', 'single', 'match'], o: ['match', 'multi', 'single'], cont: ['build', 'single', 'multi', 'match'], diff: ['match', 'multi', 'single', 'match', 'multi', 'single'], int: ['match', 'multi', 'single'], task: ['single', 'multi', 'single', 'multi'] };
function makePlan(n) {
  const W = SECW.reduce((a, s) => a + s[1], 0);
  const c = SECW.map(([k, w]) => ({ k, x: n * w / W, n: Math.floor(n * w / W) }));
  let left = n - c.reduce((a, s) => a + s.n, 0);
  [...c].sort((a, b) => (b.x - b.n) - (a.x - a.n)).forEach(s => { if (left > 0) { s.n++; left--; } });
  return c.flatMap(s => range(s.n).map(i => [s.k, CYC[s.k][i % CYC[s.k].length]]));
}
function startVariant(n) {
  const used = new Set();
  const pick = arr => {
    const c = shuf(arr.filter(q => !used.has(q.id)));
    const score = q => (!ST.q[q.id] || ST.q[q.id].last < 1 ? 2 : 0) + (cfg.trick && q.tr ? 1 : 0) + Math.random() * 1.2;
    c.sort((a, b) => score(b) - score(a));
    const q = c[0]; if (q) used.add(q.id); return q;
  };
  const ids = makePlan(n).map(([s, t]) => pick(Q.filter(q => q.s === s && q.t === t)) || pick(Q.filter(q => q.s === s)) || pick(Q)).filter(Boolean).map(q => q.id);
  newSession(shuf(ids), true);
}
function startQuiz(topics, n, mode) {
  let pool = Q.filter(q => topics.includes(q.s));
  if (mode === 'wrong') pool = pool.filter(q => ST.q[q.id] && ST.q[q.id].last < 1);
  if (mode === 'new') pool = pool.filter(q => !ST.q[q.id]);
  if (!pool.length) return false;
  pool = shuf(pool); if (cfg.trick) pool.sort((a, b) => (b.tr ? 1 : 0) - (a.tr ? 1 : 0) || Math.random() - .5);
  newSession(shuf(pool.slice(0, n === 'all' ? pool.length : n)).map(q => q.id));
  return true;
}

// ---------- grading ----------
function grade(q, a) {
  if (a == null) return 0;
  if (q.t === 'single') return a === q.a ? 1 : 0;
  if (q.t === 'multi') { const c = a.filter(i => q.a.includes(i)).length, w = a.length - c; return Math.max(0, (c - w) / q.a.length); }
  if (q.t === 'match') return a.filter((v, i) => v != null && q.r[v] === q.r[i]).length / q.l.length;
  if (q.t === 'build') {
    const card = k => (k[0] === 'p' ? q.p : q.x)[+k.slice(1)];
    const got = a.map(card), orders = [range(q.p.length), ...(q.alt || [])];
    return orders.some(o => o.length === got.length && o.every((k, i) => q.p[k] === got[i])) ? 1 : 0;
  }
  return 0;
}
const answered = (q, a) => a != null && (Array.isArray(a) ? (q.t === 'match' ? a.some(v => v != null) : a.length > 0) : true);

// ---------- router ----------
function go(v) { if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v); view = v; render(); snap(); }
addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v === 'quiz' && !S) return go('train'); view = ['train', 'ref', 'exam', 'quiz'].includes(v) ? v : 'train'; render(); });
function render() {
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.dataset.v === (view === 'quiz' ? 'train' : view)));
  clearInterval(tick);
  if (view === 'quiz' && S) S.done ? rResult() : finalView ? rFinal() : rQuiz();
  else if (view === 'ref') rRef();
  else if (view === 'exam') rExam();
  else rTrain();
  if (view === 'quiz' && S && !S.done) tick = setInterval(() => { const t = document.getElementById('tm'); if (t) t.textContent = 'Времени прошло: ' + fmt((Date.now() - S.t0) / 1000); }, 1000);
}

// ---------- Тренировка: настройка ----------
function rTrain() {
  const seen = Q.filter(q => ST.q[q.id]), right = seen.filter(q => ST.q[q.id].last === 1);
  const wrong = seen.length - right.length;
  const PL = makePlan(cfg.vn), cnt = t => PL.filter(p => p[1] === t).length;
  const NS = [10, 15, 19, 25, 30, 40];
  $m.innerHTML = `
  <h1>Тренировка по курсу «МАТ.АН.»</h1>
  <p class="sub">Первый семестр, глава 1 сборника. В банке ${Q.length} вопросов, из них ${Q.filter(q => q.tr).length} с подвохом и ${Q.filter(q => q.s === 'task').length} задач.</p>
  ${S && !S.done ? `<div class="card row" style="justify-content:space-between"><span>Есть незаконченная попытка: ${S.ids.filter(k => answered(Q[QI[k]], S.ans[k])).length} из ${S.ids.length} отвечено</span><button class="btn pri" data-a="resume">Продолжить</button></div>` : ''}
  <div class="card">
    <h2>Вариант зачёта</h2>
    <p style="margin:0 0 12px">Вариант собирается так, как, скорее всего, его составит преподаватель: вопросы из всех разделов примерно пропорционально списку из 77 вопросов к зачёту, плюс задачи на применение теорем.</p>
    <div class="label" style="margin-top:0">Количество вопросов</div>
    <div class="row" style="margin-bottom:14px">${NS.map(n => `<button class="chip ${cfg.vn === n ? 'on' : ''}" data-vn="${n}">${n}</button>`).join('')}
      <label class="num">своё: <input id="vnIn" type="number" min="3" max="100" inputmode="numeric" value="${NS.includes(cfg.vn) ? '' : cfg.vn}" placeholder="—" aria-label="Своё количество вопросов в варианте"></label></div>
    <div class="plan">${SECW.map(([k]) => { const c = PL.filter(p => p[0] === k).length; return `<div><span>${TN[k]}</span><i style="width:${c / Math.max(...SECW.map(([kk]) => PL.filter(p => p[0] === kk).length)) * 100}%"></i><b>${c}</b></div>`; }).join('')}</div>
    <div class="row" style="margin:12px 0 4px;font-size:14px;color:var(--mute)">
      <span>Собрать из карточек: ${cnt('build')}</span>·<span>Сопоставить: ${cnt('match')}</span>·<span>Один ответ: ${cnt('single')}</span>·<span>Несколько ответов: ${cnt('multi')}</span></div>
    <div class="row" style="margin-top:12px"><button class="chip ${cfg.trick ? 'on' : ''}" data-a="trick">${cfg.trick ? '✓ ' : ''}Больше вопросов с подвохом</button></div>
    <p class="hint">${tx(String.raw`С подвохом: варианты отличаются одной деталью ($<$ и $\le$, $\forall$ и $\exists$, $(a,b)$ и $[a,b]$), а в наборах карточек есть почти верные ловушки вроде $\forall\,\varepsilon\ge0$ или неравенства без модуля. Число вариантов ответа и число верных ответов в вопросах разное. Сначала попадаются вопросы, которые вы ещё не решали или решили с ошибкой.`)}</p>
    <div class="row" style="margin-top:16px"><button class="btn big" data-a="variant">Новый вариант · ${cfg.vn}</button></div>
  </div>
  <div class="card">
    <h2>Тренировка по разделам</h2>
    <div class="row" id="tp">${TOPICS.map(([k, n]) => `<button class="chip ${cfg.topics.includes(k) ? 'on' : ''}" data-t="${k}">${n} · ${Q.filter(q => q.s === k).length}</button>`).join('')}</div>
    <div class="row" style="margin-top:8px"><button class="clear" data-a="all">Выбрать все</button><button class="clear" data-a="none">Снять все</button></div>
    <div class="label">Количество вопросов</div>
    <div class="row">${[10, 19, 30, 'all'].map(n => `<button class="chip ${cfg.n === n ? 'on' : ''}" data-n="${n}">${n === 'all' ? 'Все' : n}</button>`).join('')}
      <label class="num">своё: <input id="nIn" type="number" min="1" max="300" inputmode="numeric" value="${[10, 19, 30, 'all'].includes(cfg.n) ? '' : cfg.n}" placeholder="—" aria-label="Своё количество вопросов в тренировке"></label></div>
    <div class="label">Какие вопросы</div>
    <div class="row">${[['all', 'Все'], ['wrong', 'Только с ошибками · ' + wrong], ['new', 'Только новые · ' + (Q.length - seen.length)]].map(([k, n]) => `<button class="chip ${cfg.mode === k ? 'on' : ''}" data-m="${k}">${n}</button>`).join('')}</div>
    <div class="row" style="margin-top:20px"><button class="btn pri" data-a="go">Начать тренировку</button><span class="hint" id="msg" style="margin:0"></span></div>
  </div>
  <div class="card">
    <h2>Прогресс в этом браузере</h2>
    <div class="stats"><div><b>${seen.length}/${Q.length}</b><span>вопросов решено</span></div><div><b>${right.length}</b><span>верно в последний раз</span></div><div><b>${wrong}</b><span>с ошибками</span></div></div>
    ${seen.length ? `<button class="clear" data-a="reset">Сбросить прогресс</button>` : ''}
  </div>`;
  $m.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.t) { const k = b.dataset.t; cfg.topics = cfg.topics.includes(k) ? cfg.topics.filter(x => x !== k) : [...cfg.topics, k]; }
    else if (b.dataset.m) cfg.mode = b.dataset.m;
    else if (b.dataset.n) cfg.n = b.dataset.n === 'all' ? 'all' : +b.dataset.n;
    else if (b.dataset.vn) cfg.vn = +b.dataset.vn;
    else if (b.dataset.a === 'trick') cfg.trick = !cfg.trick;
    else if (b.dataset.a === 'all') cfg.topics = TOPICS.map(t => t[0]);
    else if (b.dataset.a === 'none') cfg.topics = [];
    else if (b.dataset.a === 'resume') return go('quiz');
    else if (b.dataset.a === 'variant') { ST.cfg = cfg; save(); return startVariant(cfg.vn); }
    else if (b.dataset.a === 'reset') { if (b.textContent !== 'Точно сбросить?') { b.textContent = 'Точно сбросить?'; return; } ST.q = {}; save(); }
    else if (b.dataset.a === 'go') {
      ST.cfg = cfg; save();
      if (!cfg.topics.length) return document.getElementById('msg').textContent = 'Выберите хотя бы один раздел';
      if (!startQuiz(cfg.topics, cfg.n, cfg.mode)) document.getElementById('msg').textContent = cfg.mode === 'wrong' ? 'В выбранных разделах нет вопросов с ошибками' : 'В выбранных разделах нет новых вопросов';
      return;
    }
    ST.cfg = cfg; save(); rTrain();
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));
  const vi = document.getElementById('vnIn'), ni = document.getElementById('nIn');
  vi.onchange = () => { const v = +vi.value; if (v) { cfg.vn = clamp(v, 3, 100); ST.cfg = cfg; save(); rTrain(); } };
  ni.onchange = () => { const v = +ni.value; if (v) { cfg.n = clamp(v, 1, 300); ST.cfg = cfg; save(); rTrain(); } };
  [vi, ni].forEach(el => el.onkeydown = e => { if (e.key === 'Enter') el.blur(); });
}

// ---------- Вопрос ----------
function qBody(q, id) {
  const a = S.ans[id], ord = S.ord[id];
  if (q.t === 'single' || q.t === 'multi') {
    const m = q.t === 'multi';
    return ord.map(i => `<button class="opt ${m ? 'multi' : ''} ${(m ? (a || []).includes(i) : a === i) ? 'on' : ''}" data-o="${i}"><span class="mk"></span><span>${tx(q.o[i])}</span></button>`).join('')
      + (m ? `<p class="hint">Выберите все верные ответы. За часть верных ответов можно получить неполный балл, лишние варианты снижают балл.</p>` : '')
      + (a != null && (!m || a.length) ? `<button class="clear" data-a="clr">↺ Очистить ввод</button>` : '');
  }
  if (q.t === 'match') {
    const v = a || q.l.map(() => null), used = new Set(v.filter(x => x != null));
    let act = S.act[id]; if (act == null || v[act] != null) act = v.indexOf(null);
    return `<div class="mwrap"><div>${q.l.map((l, i) => `<div class="mrow"><div class="ml"><i>${i + 1}</i><span>${tx(l)}</span></div>
      <button class="slot ${v[i] != null ? 'fill dg' : ''} ${i === act ? 'act' : ''}" data-s="${i}" data-src="s:${i}">${v[i] != null ? kx(q.r[v[i]]) + '<span class="x" aria-label="Убрать">×</span>' : 'Перетащите сюда'}</button></div>`).join('')}</div>
      <div class="mpool">${ord.map(j => `<button class="tc dg ${used.has(j) ? 'used' : ''}" data-r="${j}" data-src="r:${j}">${kx(q.r[j])}</button>`).join('')}
      <p class="hint">Перетащите карточку в поле слева. Чтобы вернуть карточку в набор, перетащите её сюда.</p></div></div>
      ${used.size ? `<button class="clear" data-a="clr">↺ Очистить ввод</button>` : ''}`;
  }
  if (q.t === 'build') {
    const v = a || [], used = new Set(v), c = k => (k[0] === 'p' ? q.p : q.x)[+k.slice(1)];
    return `<div class="label" style="margin-top:0">Ваш ответ</div>
      <div class="zone ${v.length ? 'ok' : ''}">${v.length ? v.map((k, i) => `<button class="tc dg" data-b="${i}" data-src="b:${i}">${kx(c(k))}</button>`).join('') : '<span class="ph">Перетащите карточки из набора сюда</span>'}</div>
      <div class="label">Доступные карточки</div>
      <div class="pool">${ord.map(k => `<button class="tc dg ${used.has(k) ? 'used' : ''}" data-k="${k}" data-src="k:${k}">${kx(c(k))}</button>`).join('')}</div>
      <p class="hint">В наборе есть лишние карточки. Порядок важен: карточки можно переставлять внутри ответа. Чтобы вернуть карточку в набор, перетащите её обратно.</p>
      ${v.length ? `<button class="clear" data-a="clr">↺ Очистить ввод</button>` : ''}`;
  }
}
function rQuiz() {
  const id = S.ids[S.i], q = Q[QI[id]], n = S.ids.length, last = S.i === n - 1;
  const done = S.ids.filter(k => answered(Q[QI[k]], S.ans[k])).length;
  $m.innerHTML = `
  <div class="topbar"><div class="ttl"><button data-a="exit" aria-label="К настройкам">←</button>${S.variant ? 'Вариант зачёта' : 'Тренировка по курсу «МАТ.АН.»'}</div>
  <div class="row"><span class="timer" id="tm">Времени прошло: ${fmt((Date.now() - S.t0) / 1000)}</span>
  ${last ? '' : '<button class="btn" data-a="skip">Пропустить</button>'}
  <button class="btn" data-a="prev" ${S.i ? '' : 'disabled'}>Назад</button>
  <button class="btn ${answered(q, S.ans[id]) || last ? 'pri' : ''}" data-a="next">${last ? 'К завершению' : 'Далее'}</button></div></div>
  <div class="prog"><i style="width:${done / n * 100}%"></i><span>${done}/${n}</span></div>
  <div class="card qcard"><div class="qn">Вопрос ${S.i + 1} · ${TN[q.s]}</div><div class="qt">${tx(q.q)}</div>${qBody(q, id)}</div>
  <div class="pills">${S.ids.map((k, i) => `<button class="${answered(Q[QI[k]], S.ans[k]) ? 'ans' : ''} ${i === S.i ? 'cur' : ''}" data-p="${i}">${i + 1}</button>`).join('')}</div>`;
  $m.onclick = e => {
    if (suppress) return;
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.a === 'exit') return go('train');
    if (d.a === 'next') { if (last) { finalView = true; return rerender(); } S.i++; return rerender(); }
    if (d.a === 'skip') { S.i++; return rerender(); }
    if (d.a === 'prev') { S.i--; return rerender(); }
    if (d.p) { S.i = +d.p; return rerender(); }
    if (d.a === 'clr') { delete S.ans[id]; S.act[id] = 0; return rerender(); }
    if (d.o != null) { const o = +d.o; if (q.t === 'single') S.ans[id] = o; else { const s = new Set(S.ans[id] || []); s.has(o) ? s.delete(o) : s.add(o); S.ans[id] = [...s]; } return rerender(); }
    if (d.s != null) { const i = +d.s, v = S.ans[id] || q.l.map(() => null); if (v[i] != null) { v[i] = null; S.ans[id] = v; } S.act[id] = i; return rerender(); }
    if (d.r != null) { const v = S.ans[id] || q.l.map(() => null); let i = S.act[id]; if (i == null || v[i] != null) i = v.indexOf(null); if (i < 0) return; v[i] = +d.r; S.ans[id] = v; S.act[id] = v.indexOf(null); return rerender(); }
    if (d.k) { S.ans[id] = [...(S.ans[id] || []), d.k]; return rerender(); }
    if (d.b != null) { const v = S.ans[id].slice(); v.splice(+d.b, 1); S.ans[id] = v; return rerender(); }
  };
}
function rerender() { render(); snap(); }

// ---------- перетаскивание (мышь и палец) ----------
let drag = null, suppress = false;
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('.dg'); if (!el || e.button > 0 || view !== 'quiz' || !S || S.done || finalView) return;
  if (e.target.closest('.x')) return;
  const r = el.getBoundingClientRect();
  drag = { el, src: el.dataset.src, x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false, ghost: null, over: null };
});
document.addEventListener('pointermove', e => {
  if (!drag) return;
  if (!drag.moved) {
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
    drag.moved = true;
    const g = drag.el.cloneNode(true); g.className = 'tc ghost'; g.style.width = drag.el.offsetWidth + 'px';
    document.body.appendChild(g); drag.ghost = g; drag.el.classList.add('dragging'); document.body.classList.add('dragmode');
  }
  e.preventDefault();
  drag.ghost.style.transform = `translate(${e.clientX - drag.dx}px,${e.clientY - drag.dy}px)`;
  const t = document.elementFromPoint(e.clientX, e.clientY)?.closest('.slot,.zone,.pool,.mpool');
  if (t !== drag.over) { drag.over?.classList.remove('over'); t?.classList.add('over'); drag.over = t; }
  // мягкая автопрокрутка у краёв экрана
  if (e.clientY < 60) scrollBy(0, -12); else if (e.clientY > innerHeight - 60) scrollBy(0, 12);
}, { passive: false });
const endDrag = (e, cancel) => {
  if (!drag) return;
  const d = drag; drag = null;
  d.ghost?.remove(); d.el.classList.remove('dragging'); d.over?.classList.remove('over'); document.body.classList.remove('dragmode');
  if (!d.moved) return;
  suppress = true; setTimeout(() => suppress = false, 50);
  if (!cancel && d.over) drop(d.src, d.over, e.clientX, e.clientY);
};
document.addEventListener('pointerup', e => endDrag(e, false));
document.addEventListener('pointercancel', e => endDrag(e, true));
function drop(src, tgt, x, y) {
  const id = S.ids[S.i], q = Q[QI[id]], [kind, val] = [src.slice(0, 1), src.slice(2)];
  if (q.t === 'build') {
    const v = (S.ans[id] || []).slice();
    if (tgt.classList.contains('zone')) {
      const cards = [...tgt.querySelectorAll('.tc')];
      let idx = cards.length;
      for (let j = 0; j < cards.length; j++) { const r = cards[j].getBoundingClientRect(); if (y < r.top || (y <= r.bottom && x < r.left + r.width / 2)) { idx = j; break; } }
      let key = val;
      if (kind === 'b') { const from = +val; key = v[from]; v.splice(from, 1); if (idx > from) idx--; }
      v.splice(idx, 0, key);
    } else if (kind === 'b') v.splice(+val, 1);
    v.length ? S.ans[id] = v : delete S.ans[id];
  }
  if (q.t === 'match') {
    const v = (S.ans[id] || q.l.map(() => null)).slice();
    if (tgt.classList.contains('slot')) {
      const i = +tgt.dataset.s;
      if (kind === 'r') v[i] = +val;
      else { const j = +val; if (i === j) return; [v[i], v[j]] = [v[j], v[i]]; }
      S.act[id] = v.indexOf(null);
    } else if (kind === 's') v[+val] = null;
    v.some(z => z != null) ? S.ans[id] = v : delete S.ans[id];
  }
  rerender();
}
addEventListener('keydown', e => {
  if (view !== 'quiz' || !S || S.done || finalView || e.target.closest('input')) return;
  if (e.key === 'ArrowRight' && S.i < S.ids.length - 1) { S.i++; rerender(); }
  if (e.key === 'ArrowLeft' && S.i > 0) { S.i--; rerender(); }
});

// ---------- Показ ответа (для разбора) ----------
function showAns(q, a, id, mine) {
  const c = k => (k[0] === 'p' ? q.p : q.x)[+k.slice(1)];
  if (!mine) a = q.t === 'single' ? q.a : q.t === 'multi' ? q.a : q.t === 'match' ? range(q.l.length) : range(q.p.length).map(i => 'p' + i);
  if (a == null || (Array.isArray(a) && !a.length)) return '<span class="hint" style="margin:0">Нет ответа</span>';
  if (q.t === 'single') return `<div class="${mine && a !== q.a ? 'ansline' : ''}" style="${mine && a !== q.a ? 'color:var(--bad)' : ''}">${tx(q.o[a])}</div>`;
  if (q.t === 'multi') return a.map(i => `<div style="${mine && !q.a.includes(i) ? 'color:var(--bad)' : ''}">• ${tx(q.o[i])}</div>`).join('');
  if (q.t === 'match') return q.l.map((l, i) => `<div class="mline ${mine && (a[i] == null || q.r[a[i]] !== q.r[i]) ? 'w' : ''}"><span>${tx(l)}</span><span>→</span><span class="rhs">${a[i] != null ? kx(q.r[a[i]]) : '—'}</span></div>`).join('');
  if (q.t === 'build') return `<div class="ansline">${a.map(k => `<span class="tk ${mine && k[0] === 'x' ? 'w' : ''}">${kx(c(k))}</span>`).join('')}</div>`;
}

// ---------- Завершение теста ----------
function rFinal() {
  const n = S.ids.length, miss = S.ids.map((k, i) => answered(Q[QI[k]], S.ans[k]) ? null : i + 1).filter(Boolean);
  $m.innerHTML = `
  <div class="topbar"><div class="ttl"><button data-a="back" aria-label="Назад">←</button>Тренировка по курсу «МАТ.АН.»</div>
  <div class="row"><span class="timer" id="tm">Времени прошло: ${fmt((Date.now() - S.t0) / 1000)}</span><button class="btn" data-a="back">Вернуться к вопросам</button><button class="btn big" data-a="finish">Завершить тест</button></div></div>
  <div class="card rv"><h2 style="margin:0">Завершение теста</h2><p class="sub" style="margin:4px 0 0">${miss.length ? 'Без ответа: вопросы ' + miss.join(', ') : 'Дан ответ на все вопросы'}</p>
  <div class="pills">${S.ids.map((k, i) => `<button class="${answered(Q[QI[k]], S.ans[k]) ? 'ans' : ''}" data-p="${i}">${i + 1}</button>`).join('')}</div></div>
  ${S.ids.map((k, i) => { const q = Q[QI[k]]; return `<div class="card rv"><div class="qn">${i + 1}</div><div class="qt" style="margin-bottom:4px">${tx(q.q)}</div><div class="yours">Ваш ответ</div>${showAns(q, S.ans[k], k, true).replace(/var\(--bad\)/g, 'inherit').replace(/ w"/g, '"')}</div>`; }).join('')}`;
  $m.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.a === 'back') { finalView = false; return rerender(); }
    if (b.dataset.p) { finalView = false; S.i = +b.dataset.p; return rerender(); }
    if (b.dataset.a === 'finish') {
      S.sc = S.ids.map(k => grade(Q[QI[k]], S.ans[k]));
      S.ids.forEach((k, i) => { const r = ST.q[k] || { n: 0 }; ST.q[k] = { n: r.n + 1, last: Math.round(S.sc[i] * 100) / 100 }; });
      save(); S.done = true; S.time = (Date.now() - S.t0) / 1000; scrollTo(0, 0); rerender();
    }
  };
}

// ---------- Результаты ----------
function rResult() {
  const n = S.ids.length, tot = S.sc.reduce((a, b) => a + b, 0), pct = tot / n;
  const vd = x => x === 1 ? ['ok', '✓ Верно · 1 балл'] : x > 0 ? ['half', `◐ Частично верно · ${pts(x)} из 1 балла`] : ['no', '✕ Неверно · 0 баллов'];
  const wrongIds = S.ids.filter((k, i) => S.sc[i] < 1);
  const C = 2 * Math.PI * 40;
  $m.innerHTML = `
  <div class="topbar"><div class="ttl"><button data-a="exit" aria-label="К настройкам">←</button>Результаты тренировки</div>
  <div class="row">${wrongIds.length ? '<button class="btn pri" data-a="redo">Повторить ошибки</button>' : ''}${S.variant ? '<button class="btn big" data-a="newv">Новый вариант</button>' : ''}<button class="btn" data-a="again">${S.variant ? 'К настройкам' : 'Новая тренировка'}</button></div></div>
  <div class="card rv score">
    <svg class="ring" viewBox="0 0 96 96"><circle cx="48" cy="48" r="40" fill="none" stroke="var(--soft)" stroke-width="10"/><circle cx="48" cy="48" r="40" fill="none" stroke="var(--acc)" stroke-width="10" stroke-linecap="${pct > 0 ? "round" : "butt"}" stroke-dasharray="${C * pct} ${C}" transform="rotate(-90 48 48)"/><text x="48" y="54" text-anchor="middle" font-size="20" font-weight="700" fill="var(--ink)">${Math.round(pct * 100)}%</text></svg>
    <div><b>${pts(tot)}</b> <span style="color:var(--mute)">из ${n} ${ball(n)}</span><div class="hint" style="margin-top:6px">Время: ${fmt(S.time)} · верно ${S.sc.filter(x => x === 1).length}, частично ${S.sc.filter(x => x > 0 && x < 1).length}, неверно ${S.sc.filter(x => x === 0).length}</div></div>
  </div>
  <div class="pills" style="margin:-4px 0 14px">${S.ids.map((k, i) => `<button class="${vd(S.sc[i])[0]}" data-j="${i}">${i + 1}</button>`).join('')}</div>
  ${S.ids.map((k, i) => { const q = Q[QI[k]], [c, t] = vd(S.sc[i]); return `<div class="card rv" id="r${i}"><div class="head"><div class="qn">${i + 1} · ${TN[q.s]}</div><span class="verdict ${c}">${t}</span></div>
    <div class="qt" style="margin-bottom:4px">${tx(q.q)}</div><div class="yours">Ваш ответ</div>${showAns(q, S.ans[k], k, true)}
    ${S.sc[i] < 1 ? `<details class="ra"><summary>Правильный ответ</summary><div>${showAns(q, null, k, false)}</div></details>` : ''}</div>`; }).join('')}`;
  $m.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.a === 'exit') { return go('train'); }
    if (b.dataset.a === 'again') { S = null; return go('train'); }
    if (b.dataset.a === 'redo') return newSession(shuf(wrongIds), false);
    if (b.dataset.a === 'newv') return startVariant(cfg.vn);
    if (b.dataset.j) document.getElementById('r' + b.dataset.j).scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
}

// ---------- Справочник ----------
const KN = { def: 'Определение', thm: 'Теорема', tab: 'Таблица', rem: 'Замечание' };
const itemHTML = it => `<div class="item" id="i-${it.id}"><div class="k ${it.k}">${KN[it.k]}</div><div class="tt">${tx(it.t)}</div><div class="bd">${tx(it.b)}</div></div>`;
const ITEM = Object.fromEntries(REF.flatMap(s => s.items.map(it => [it.id, it])));
let refHTML = null;
function rRef() {
  if (!refHTML) refHTML = REF.map(s => `<section class="sec" id="s-${s.id}" data-s="${s.id}"><h2><span>${s.title}</span><button class="btn pri" data-tr="${s.id}">Тренировать раздел</button></h2>${s.items.map(itemHTML).join('')}</section>`).join('');
  $m.innerHTML = `<h1>Справочник</h1><p class="sub">Все определения и формулировки теорем первого семестра в порядке пособия.</p>
  <input class="search" id="q" type="search" placeholder="Поиск: Коши, фундаментальная, Лопиталь…" aria-label="Поиск по справочнику">
  <div class="toc">${REF.map(s => `<a href="#ref" data-go="${s.id}">${s.title.replace(/^[\d.–]+ /, '')}</a>`).join('')}</div>
  <div id="refs">${refHTML}</div><p class="empty" id="none" hidden>Ничего не найдено</p>`;
  const inp = document.getElementById('q');
  inp.oninput = () => {
    const w = inp.value.trim().toLowerCase(); let any = 0;
    document.querySelectorAll('#refs .sec').forEach(sec => {
      let vis = 0;
      sec.querySelectorAll('.item').forEach(el => { const ok = !w || el.textContent.toLowerCase().includes(w); el.hidden = !ok; vis += ok; });
      sec.hidden = !vis; any += vis;
    });
    document.getElementById('none').hidden = !!any;
  };
  $m.onclick = e => {
    const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); document.getElementById('s-' + a.dataset.go).scrollIntoView({ behavior: 'smooth' }); return; }
    const b = e.target.closest('[data-tr]'); if (b) startQuiz([b.dataset.tr], 10, 'all');
  };
}

// ---------- Вопросы к зачёту ----------
function rExam() {
  $m.innerHTML = `<h1>Вопросы к зачёту</h1><p class="sub">Список из п. 1.4 пособия. Попробуйте ответить сами, затем раскройте вопрос, чтобы проверить себя.</p>
  <div class="row" style="margin-bottom:12px"><button class="btn" data-a="open">Раскрыть все</button><button class="btn" data-a="close">Свернуть все</button></div>
  ${EXAM.map(([t, ids], i) => `<details class="exq"><summary><i>${i + 1}.</i><span>${t}</span></summary><div class="in">${ids.split(',').map(k => itemHTML(ITEM[k])).join('')}</div></details>`).join('')}`;
  $m.onclick = e => { const b = e.target.closest('[data-a]'); if (b) document.querySelectorAll('.exq').forEach(d => d.open = b.dataset.a === 'open'); };
}

// ---------- восстановление после обновления страницы ----------
const hot = window.claude?.hot;
function snap() { try { hot?.snapshot?.(() => ({ view, S, finalView })); } catch (e) {} }
function start(d) {
  d = d || {};
  if (d.S) { S = d.S; finalView = !!d.finalView; }
  const h = location.hash.slice(1);
  view = ['train', 'ref', 'exam'].includes(h) ? h : (h === 'quiz' && S) ? 'quiz' : (d.view === 'quiz' && S) ? 'quiz' : d.view || 'train';
  render(); snap();
}
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
