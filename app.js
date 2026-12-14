import { firebaseConfig } from './config.js';

const KEY = 'hours-data', DEL = Symbol('del');
const blank = () => ({ rate: 15, monthBy: 'day', projects: {}, hours: {}, payments: {}, sent: {} });
const $app = document.getElementById('app'), $nav = document.getElementById('nav'), $dlg = document.getElementById('dlg');

/* ---------- даты (всегда местное время) ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1, 12); };
const add = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
// Неделя: суббота — пятница. Выходные идут в следующую рабочую неделю.
const weekStart = s => add(s, -((parse(s).getDay() + 1) % 7));
const fmt = (s, o) => parse(s).toLocaleDateString('ru-RU', o);
const monthName = m => { const t = fmt(m + '-01', { month: 'long' }); return t[0].toUpperCase() + t.slice(1); };

/* ---------- состояние ---------- */
let data = blank(), today = iso(new Date()), week = weekStart(today), day = today;
let tab = 'week', year = parse(today).getFullYear(), cloud = null, user = null, status = '';

const isObj = v => v && typeof v === 'object';
function merge(target, patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (v === DEL) delete target[k];
    else if (isObj(v)) merge(isObj(target[k]) ? target[k] : (target[k] = {}), v);
    else target[k] = v;
  }
  return target;
}
const readLocal = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
function mutate(patch) {
  merge(data, patch);
  if (cloud) cloud.save(patch);
  else try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { alert('Не удалось сохранить данные в браузере'); }
  later();
}

/* ---------- расчёты ---------- */
const sum = a => Math.round(a.reduce((x, y) => x + y, 0) * 100) / 100;
const hrs = (d, p) => data.hours[d]?.[p] || 0;
const dayTotal = d => sum(Object.values(data.hours[d] || {}));
const days = () => Array.from({ length: 7 }, (_, i) => add(week, i));
const monthOf = d => (data.monthBy === 'friday' ? add(weekStart(d), 6) : d).slice(0, 7);
function months() {
  const m = {};
  for (const d of Object.keys(data.hours)) { const k = monthOf(d); m[k] = sum([m[k] || 0, dayTotal(d)]); }
  return m;
}
// сколько часов месяца ещё не оплачено
const due = (k, m) => Math.max(0, sum([m[k] || 0, -(data.payments[k]?.hours || 0)]));
const eur = n => new Intl.NumberFormat('ru-IE', { style: 'currency', currency: 'EUR' }).format(n);
const h = n => String(n).replace('.', ',') + ' ч';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const projects = () => Object.entries(data.projects).map(([id, p]) => ({ id, ...p }))
  .filter(p => !p.hidden || days().some(d => hrs(d, p.id))).sort((a, b) => a.order - b.order);

/* ---------- экраны ---------- */
const input = (d, p) => `
  <input inputmode="decimal" data-k="${d}|${p.id}" aria-label="${esc(p.name)}, ${fmt(d, { weekday: 'long' })}" value="${hrs(d, p.id) ? String(hrs(d, p.id)).replace('.', ',') : ''}" placeholder="0">
`;

function weekView() {
  const m = months(), cur = monthOf(week === weekStart(today) ? today : add(week, 6));
  const owed = Object.keys(m).sort().filter(k => due(k, m) > 0);
  const total = sum(owed.map(k => due(k, m)));
  const ds = days(), list = projects(), wt = sum(ds.map(dayTotal)), WD = ['сб', 'вс', 'пн', 'вт', 'ср', 'чт', 'пт'];
  const pt = p => sum(ds.map(d => hrs(d, p.id)));
  return `
    <div class="card hero">
      <small>
        Ожидаемая выплата
      </small>
      <div class="big">
        ${eur(total * data.rate)}
      </div>
      <small>
        ${h(total)} × ${eur(data.rate)}
      </small>
      ${owed.length > 1 ? `
        <small>
          ${owed.map(k => `${monthName(k)}: ${eur(due(k, m) * data.rate)}`).join(' · ')}
        </small>
      ` : ''}
    </div>
    <div class="stats">
      <div class="card">
        <div class="mut">
          Эта неделя
        </div>
        <div class="num">
          ${h(wt)}
        </div>
        <div class="mut">
          ${eur(wt * data.rate)}
        </div>
      </div>
      <div class="card">
        <div class="mut">
          ${monthName(cur)}
        </div>
        <div class="num">
          ${h(m[cur] || 0)}
        </div>
        <div class="mut">
          ${eur((m[cur] || 0) * data.rate)}
        </div>
      </div>
    </div>
    <div class="row">
      <button data-a="prev" aria-label="Предыдущая неделя">
        ‹
      </button>
      <div style="text-align:center">
        <b>
          ${fmt(add(week, 2), { day: 'numeric', month: 'short' })} – ${fmt(add(week, 6), { day: 'numeric', month: 'short' })}
        </b>
        <div class="mut">
          + выходные ${fmt(week, { day: 'numeric' })}–${fmt(add(week, 1), { day: 'numeric', month: 'short' })}
        </div>
      </div>
      <button data-a="next" aria-label="Следующая неделя">
        ›
      </button>
    </div>
    ${week !== weekStart(today) ? `
      <p style="text-align:center">
        <button class="link" data-a="now">
          Вернуться к текущей неделе
        </button>
      </p>
    ` : '<br>'}
    <div class="mob">
      <div class="days">
        ${ds.map((d, i) => `
          <button class="day ${i < 2 ? 'we' : ''} ${d === today ? 'today' : ''} ${d === day ? 'sel' : ''}" data-a="day" data-v="${d}">
            ${WD[i]}
            <b>
              ${parse(d).getDate()}
            </b>
            ${dayTotal(d) ? String(dayTotal(d)).replace('.', ',') : '·'}
          </button>
        `).join('')}
      </div>
      <div class="card">
        <b>
          ${fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}
        </b>
        ${list.map(p => `
          <div class="proj">
            <div class="name">
              ${esc(p.name)}
              <div class="mut">
                за неделю ${h(pt(p))}
              </div>
            </div>
            <div class="step">
              <button data-a="step" data-v="-0.5" data-p="${p.id}" aria-label="Минус полчаса">
                −
              </button>
              ${input(day, p)}
              <button data-a="step" data-v="0.5" data-p="${p.id}" aria-label="Плюс полчаса">
                +
              </button>
            </div>
          </div>
        `).join('') || `
          <p class="mut">
            Добавьте первый проект.
          </p>
        `}
      </div>
    </div>
    <div class="desk card">
      <table>
        <thead>
          <tr>
            <th>
              Проект
            </th>
            ${ds.map((d, i) => `
              <th class="${i < 2 ? 'we-col' : ''}">
                ${WD[i]} ${parse(d).getDate()}
              </th>
            `).join('')}
            <th>
              Всего
            </th>
          </tr>
        </thead>
        <tbody>
          ${list.map(p => `
            <tr>
              <td>
                ${esc(p.name)}
              </td>
              ${ds.map((d, i) => `
                <td class="${i < 2 ? 'we-col' : ''}">
                  ${input(d, p)}
                </td>
              `).join('')}
              <td>
                <b>
                  ${h(pt(p))}
                </b>
              </td>
            </tr>
          `).join('')}
        </tbody>
        <tfoot>
          <tr>
            <td>
              Всего
            </td>
            ${ds.map(d => `
              <td>
                ${h(dayTotal(d))}
              </td>
            `).join('')}
            <td>
              ${h(wt)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
    <div class="row" style="flex-wrap:wrap">
      <button data-a="projects">
        Проекты
      </button>
      <button data-a="copy">
        Скопировать отчёт
      </button>
      <button class="${data.sent[week] ? '' : 'primary'}" data-a="sent">
        ${data.sent[week] != null ? (data.sent[week] === wt ? '✓ Отправлено' : `Отправлено ${h(data.sent[week])}, сейчас ${h(wt)}`) : 'Я отправила часы'}
      </button>
    </div>
  `;
}

function moneyView() {
  const m = months();
  const keys = Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`);
  const got = sum(keys.map(k => data.payments[k]?.amount || 0));
  const wait = sum(keys.map(k => due(k, m))) * data.rate;
  return `
    <div class="row">
      <button data-a="year" data-v="-1">
        ‹
      </button>
      <h2>
        ${year}
      </h2>
      <button data-a="year" data-v="1">
        ›
      </button>
    </div>
    <div class="card hero">
      <small>
        Получено за ${year}
      </small>
      <div class="big">
        ${eur(got)}
      </div>
      <small>
        ещё ожидается ${eur(wait)} · отработано ${h(sum(keys.map(k => m[k] || 0)))}
      </small>
    </div>
    <div class="card list">
      ${keys.map(k => { const p = data.payments[k]; return `
        <button data-a="pay" data-v="${k}">
          <span>
            ${monthName(k)}
            <div class="mut">
              ${h(m[k] || 0)}
            </div>
          </span>
          <span style="text-align:right">
            ${p ? `
              <span class="paid">
                ✓ ${eur(p.amount)}
              </span>
            ` : ''}${due(k, m) ? `
              <div>
                ждём ${eur(due(k, m) * data.rate)}
              </div>
            ` : (p ? '' : `
              <span class="mut">
                —
              </span>
            `)}
          </span>
        </button>
      `; }).join('')}
    </div>
    <p class="mut">
      Нажмите на месяц, чтобы отметить получение денег или исправить сумму.
    </p>
  `;
}

function settingsView() {
  return `
    <h2>
      Настройки
    </h2>
    <div class="card">
      <label>
        Ставка, € в час
        <input inputmode="decimal" data-s="rate" value="${data.rate}">
      </label>
      <label>
        Как делить неделю на стыке месяцев
        <select data-s="monthBy">
          <option value="day" ${data.monthBy === 'day' ? 'selected' : ''}>
            По дате, когда я работала
          </option>
          <option value="friday" ${data.monthBy === 'friday' ? 'selected' : ''}>
            Вся неделя — в месяц её пятницы
          </option>
        </select>
      </label>
    </div>
    <div class="card">
      <b>
        Синхронизация
      </b>
      <p class="mut">
        ${cloud ? `Вы вошли как ${esc(user.email)}. ${status}` : 'Выключена: данные хранятся только на этом устройстве. Как включить — в README.'}
      </p>
      ${cloud ? `
        <button data-a="logout">
          Выйти
        </button>
      ` : ''}
    </div>
    <div class="card">
      <b>
        Резервная копия
      </b>
      <p class="mut">
        Скачайте файл со всеми часами и выплатами.
      </p>
      <button data-a="export">
        Скачать копию
      </button>
    </div>
  `;
}

function render() {
  if (firebaseConfig && !user) return;
  const k = document.activeElement?.dataset?.k;
  $app.innerHTML = { week: weekView, money: moneyView, settings: settingsView }[tab]();
  $nav.innerHTML = [['week', 'Неделя'], ['money', 'Деньги'], ['settings', 'Настройки']]
    .map(([id, t]) => `
      <button data-a="tab" data-v="${id}" class="${tab === id ? 'sel' : ''}">
        ${t}
      </button>
    `).join('');
  if (k) [...document.querySelectorAll(`[data-k="${k}"]`)].find(e => e.offsetParent)?.focus();
}
// перерисовка после того, как фокус успел перейти в следующее поле
const later = () => setTimeout(() => { if (!$dlg.open) render(); });

/* ---------- окна ---------- */
function dialog(html, onSubmit) {
  $dlg.innerHTML = `
    <form method="dialog">
      ${html}
    </form>
  `;
  $dlg.querySelector('form').onsubmit = e => { if (e.submitter?.value === 'ok') onSubmit?.(new FormData(e.target)); };
  if (!$dlg.open) $dlg.showModal();
}
$dlg.addEventListener('close', render);

function projectsDialog() {
  const all = Object.entries(data.projects).sort((a, b) => a[1].order - b[1].order);
  $dlg.innerHTML = `
    <h2>
      Проекты
    </h2>
    ${all.map(([id, p]) => `
      <div class="proj">
        <input data-rename="${id}" value="${esc(p.name)}">
        <button data-hide="${id}">
          ${p.hidden ? 'Вернуть' : 'Убрать'}
        </button>
      </div>
    `).join('')}
    <form class="row" style="margin:12px 0">
      <input name="n" placeholder="Новый проект" required maxlength="60">
      <button class="primary">
        Добавить
      </button>
    </form>
    <p class="mut">
      «Убрать» скрывает проект, его часы сохраняются.
    </p>
    <button data-close>
      Готово
    </button>
  `;
  $dlg.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const n = e.target.n.value.trim(); if (!n) return;
    mutate({ projects: { ['p' + Date.now().toString(36)]: { name: n, order: Date.now(), hidden: false } } });
    projectsDialog();
  };
  $dlg.querySelectorAll('[data-rename]').forEach(i => i.onchange = () => i.value.trim() && mutate({ projects: { [i.dataset.rename]: { name: i.value.trim() } } }));
  $dlg.querySelectorAll('[data-hide]').forEach(b => b.onclick = () => { const id = b.dataset.hide; mutate({ projects: { [id]: { hidden: !data.projects[id].hidden } } }); projectsDialog(); });
  $dlg.querySelector('[data-close]').onclick = () => $dlg.close();
  if (!$dlg.open) $dlg.showModal();
}

function payDialog(k) {
  const m = months(), p = data.payments[k], expected = Math.round(((p?.amount || 0) + due(k, m) * data.rate) * 100) / 100;
  dialog(`
    <h2>
      ${monthName(k)} ${k.slice(0, 4)}
    </h2>
    <p class="mut">
      Отработано ${h(m[k] || 0)}, не оплачено ${h(due(k, m))}
    </p>
    <label>
      Всего получено за этот месяц, €
      <input name="amount" inputmode="decimal" value="${expected}" required>
    </label>
    <label>
      Дата получения
      <input type="date" name="date" value="${p?.date || today}" required>
    </label>
    <div class="row">
      <button class="primary" value="ok">
        Деньги получены
      </button>
      <button value="no" formnovalidate>
        Отмена
      </button>
    </div>
    ${p ? `
      <p>
        <button class="link" value="ok" name="undo" formnovalidate>
          Отменить отметку о выплате
        </button>
      </p>
    ` : ''}
  `,
  () => {});
  $dlg.querySelector('form').onsubmit = e => {
    if (e.submitter?.value !== 'ok') return;
    if (e.submitter.name === 'undo') return mutate({ payments: { [k]: DEL } });
    const f = new FormData(e.target), amount = Number(String(f.get('amount')).replace(',', '.'));
    if (!Number.isFinite(amount) || amount < 0) { e.preventDefault(); return alert('Введите сумму числом'); }
    mutate({ payments: { [k]: { amount, hours: m[k] || 0, date: f.get('date') } } });
  };
}

/* ---------- действия ---------- */
function setHours(d, p, v) {
  const others = sum([dayTotal(d), -hrs(d, p)]);
  if (!Number.isFinite(v) || v < 0 || sum([others, v]) > 24) { alert('В сутках может быть от 0 до 24 часов'); return later(); }
  mutate({ hours: { [d]: { [p]: v ? Math.round(v * 100) / 100 : DEL } } });
}
function go(w) { week = w; const t = weekStart(today) === w; day = t ? today : add(w, 2); }

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const { a, v, p } = b.dataset;
  if (a === 'tab') tab = v;
  if (a === 'prev') go(add(week, -7));
  if (a === 'next') go(add(week, 7));
  if (a === 'now') go(weekStart(today));
  if (a === 'day') day = v;
  if (a === 'year') year += Number(v);
  if (a === 'step') return setHours(day, p, Math.max(0, sum([hrs(day, p), Number(v)])));
  if (a === 'projects') return projectsDialog();
  if (a === 'pay') return payDialog(v);
  if (a === 'sent') { const wt = sum(days().map(dayTotal)); return mutate({ sent: { [week]: data.sent[week] === wt ? DEL : wt } }); }
  if (a === 'copy') {
    const lines = projects().map(x => [x.name, sum(days().map(d => hrs(d, x.id)))]).filter(x => x[1]);
    const text = [`Часы за ${fmt(week, { day: 'numeric', month: 'short' })} – ${fmt(add(week, 6), { day: 'numeric', month: 'short' })}`,
      ...lines.map(([n, t]) => `${n}: ${h(t)}`), `Всего: ${h(sum(lines.map(x => x[1])))}`].join('\n');
    try { await navigator.clipboard.writeText(text); b.textContent = 'Скопировано ✓'; } catch { prompt('Скопируйте текст', text); }
    return;
  }
  if (a === 'export') {
    const l = document.createElement('a');
    l.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    l.download = `hours-${today}.json`; l.click(); return;
  }
  if (a === 'logout') return cloud.logout();
  render();
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.k) { const [d, p] = el.dataset.k.split('|'); setHours(d, p, Number(el.value.replace(',', '.') || 0)); }
  if (el.dataset.s === 'rate') { const r = Number(el.value.replace(',', '.')); if (r > 0) mutate({ rate: r }); else later(); }
  if (el.dataset.s === 'monthBy') mutate({ monthBy: el.value });
});

// если приложение открыто несколько дней, переходим на новую неделю
document.addEventListener('visibilitychange', () => {
  const now = iso(new Date());
  if (document.hidden || now === today) return;
  today = now; year = parse(now).getFullYear(); go(weekStart(now)); day = now; render();
});

/* ---------- облако (Firebase) ---------- */
function loginScreen(msg = '') {
  $nav.hidden = true;
  $app.innerHTML = `
    <div class="card hero">
      <div class="big">
        Мои часы
      </div>
      <small>
        Войдите, чтобы видеть данные на всех устройствах
      </small>
    </div>
    <form class="card" id="login">
      <label>
        Email
        <input type="email" name="email" autocomplete="username" required>
      </label>
      <label>
        Пароль (минимум 6 знаков)
        <input type="password" name="pass" autocomplete="current-password" minlength="6" required>
      </label>
      <div class="row">
        <button class="primary" value="in">
          Войти
        </button>
        <button value="up">
          Создать аккаунт
        </button>
      </div>
      <p class="mut" id="msg">
        ${esc(msg)}
      </p>
    </form>
  `;
}

async function startCloud() {
  loginScreen('Подключаемся…');
  const base = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-';
  const [{ initializeApp }, A, F] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(base + n + '.js')));
  const app = initializeApp(firebaseConfig), auth = A.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  const toCloud = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === DEL ? F.deleteField() : isObj(v) ? toCloud(v) : v]));
  let stop;
  A.onAuthStateChanged(auth, u => {
    stop?.(); user = u; data = blank(); cloud = null;
    if (!u) { if ($dlg.open) $dlg.close(); return loginScreen(); }
    const ref = F.doc(db, 'users', u.uid);
    cloud = {
      save: patch => F.setDoc(ref, toCloud(patch), { merge: true }).catch(err => alert('Не сохранилось в облаке: ' + err.code)),
      logout: () => A.signOut(auth)
    };
    $app.innerHTML = `
      <p class="mut">
        Загружаем ваши часы…
      </p>
    `;
    stop = F.onSnapshot(ref, { includeMetadataChanges: true }, s => {
      status = s.metadata.hasPendingWrites ? 'Есть изменения, ждущие отправки.' : 'Всё синхронизировано.';
      if (!s.exists() && !s.metadata.fromCache) {
        // первый вход: переносим то, что было введено без аккаунта
        const local = readLocal();
        return void F.setDoc(ref, local || blank()).then(() => localStorage.removeItem(KEY));
      }
      if (!s.exists()) return;
      data = { ...blank(), ...s.data() }; $nav.hidden = false; later();
    }, err => loginScreen('Нет доступа к данным: ' + err.code + '. Проверьте правила Firestore.'));
  });
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'login') return;
    e.preventDefault();
    const f = new FormData(e.target), fn = e.submitter?.value === 'up' ? A.createUserWithEmailAndPassword : A.signInWithEmailAndPassword;
    try { await fn(auth, f.get('email'), f.get('pass')); }
    catch (err) { document.getElementById('msg').textContent = 'Не получилось: ' + err.code.replace('auth/', ''); }
  });
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
if (firebaseConfig) startCloud().catch(() => loginScreen('Не удалось подключиться. Проверьте интернет и config.js.'));
else { data = { ...blank(), ...(readLocal() || {}) }; render(); }
