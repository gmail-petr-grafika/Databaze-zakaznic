// ===== Ukládání dat do telefonu (localStorage = paměť prohlížeče) =====
const STORAGE_KEY = 'demi-zakaznice';

function loadCustomers() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch (e) { return []; }
}
function saveCustomers() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(customers));
}

let customers = loadCustomers();
let editingId = null; // id upravované zákaznice (null = nová)

// ===== Pomocné funkce =====
const $ = (id) => document.getElementById(id);

// Odstraní háčky/čárky a velká písmena, aby "sarka" našlo "Šárka"
function normalize(s) {
  return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function formatDate(iso) {
  return new Date(iso).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });
}
function lastOrder(c) {
  return c.orders.length ? c.orders[c.orders.length - 1] : null;
}
function findCustomer(id) {
  return customers.find((c) => c.id === id);
}
// Datum poslední návštěvy: nejnovější zakázka s datem, jinak datum ze Samsung Notes
function lastVisit(c) {
  const dated = c.orders.filter((o) => o.date).map((o) => o.date).sort();
  return dated.length ? dated[dated.length - 1] : (c.noteDate || '');
}

// ===== Přepínání obrazovek podle adresy (#…), aby fungovalo tlačítko Zpět na telefonu =====
function showScreen(name) {
  ['list', 'detail', 'edit'].forEach((s) => { $('screen-' + s).hidden = s !== name; });
  window.scrollTo(0, 0);
}

function route() {
  const hash = location.hash;
  if (hash.startsWith('#z/')) {
    const c = findCustomer(hash.slice(3));
    if (c) { addRecent(c.id); renderDetail(c); showScreen('detail'); return; }
  }
  if (hash === '#nova' || hash.startsWith('#upravit/')) {
    openEdit(hash.startsWith('#upravit/') ? hash.slice(9) : null);
    showScreen('edit');
    return;
  }
  renderList();
  showScreen('list');
}
window.addEventListener('hashchange', route);

// ===== Seznam a vyhledávání =====
function renderList() {
  updateBackupReminder();
  const q = normalize($('search').value.trim());
  const qDigits = q.replace(/\D/g, '');
  const found = customers
    .filter((c) => !q
      || normalize(c.name).includes(q)
      || (qDigits && (c.phone || '').replace(/\D/g, '').includes(qDigits)))
    // Nejnovější návštěva nahoře; bez data na konci, mezi sebou podle abecedy
    .sort((a, b) => lastVisit(b).localeCompare(lastVisit(a))
      || a.name.localeCompare(b.name, 'cs'));

  $('count').textContent = q
    ? `Nalezeno: ${found.length}`
    : `Zákaznic celkem: ${customers.length}`;

  const list = $('list');
  list.innerHTML = '';
  found.forEach((c) => {
    const li = document.createElement('li');
    const last = lastOrder(c);
    li.innerHTML = '<div class="name"></div><div class="sub"></div>';
    li.querySelector('.name').textContent = c.name;
    // Pod jménem jen datum nové zakázky; u starých zápisů nic
    const sub = !last ? 'Zatím bez zakázky'
      : last.date ? 'Poslední zakázka: ' + formatDate(last.date) : '';
    li.querySelector('.sub').textContent = sub;
    li.querySelector('.sub').hidden = !sub;
    li.addEventListener('click', () => { location.hash = '#z/' + c.id; });
    list.appendChild(li);
  });
}
$('search').addEventListener('input', () => { renderList(); updateRecent(); });

// ===== Historie: naposledy otevřené zákaznice (max. 5, starší samy zmizí) =====
const RECENT_KEY = 'demi-naposledy-otevrene';
const RECENT_MAX = 5;

function loadRecent() {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; }
  catch (e) { return []; }
}
// Přesune zákaznici na začátek historie
function addRecent(id) {
  const ids = [id, ...loadRecent().filter((x) => x !== id)].slice(0, RECENT_MAX);
  localStorage.setItem(RECENT_KEY, JSON.stringify(ids));
}
// Ukáže řádek s historií jen při ťuknutí do prázdného vyhledávání
function updateRecent() {
  const search = $('search');
  const recent = loadRecent().map(findCustomer).filter(Boolean); // smazané vynechá
  const show = document.activeElement === search && !search.value.trim() && recent.length > 0;
  $('recent').hidden = !show;
  if (!show) return;
  const box = $('recent-list');
  box.innerHTML = '';
  recent.forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = c.name;
    b.addEventListener('click', () => { location.hash = '#z/' + c.id; });
    box.appendChild(b);
  });
}
$('search').addEventListener('focus', updateRecent);
$('search').addEventListener('blur', updateRecent);
// Ťuknutí na jméno nesmí vyhledávání „odznačit“ dřív, než se klik provede
$('recent').addEventListener('pointerdown', (e) => e.preventDefault());
$('btn-new-customer').addEventListener('click', () => { location.hash = '#nova'; });

// ===== Karta zákaznice =====
let currentId = null;

function renderDetail(c) {
  currentId = c.id;
  $('d-name').textContent = c.name;
  const hasPhone = !!(c.phone && c.phone.trim());
  $('d-call').hidden = !hasPhone;
  $('d-nophone').hidden = hasPhone;
  if (hasPhone) {
    $('d-phone').textContent = c.phone;
    $('d-call').href = 'tel:' + c.phone.replace(/[^\d+]/g, '');
  }
  $('order-text').value = '';

  // Historie – nejnovější nahoře
  const ul = $('orders');
  ul.innerHTML = '';
  if (!c.orders.length) {
    ul.innerHTML = '<p class="muted">Zatím žádná zakázka.</p>';
  }
  [...c.orders].reverse().forEach((o) => {
    const li = document.createElement('li');
    li.innerHTML = '<div class="order-head"><span class="date"></span>'
      + '<button type="button" class="link small">Upravit</button></div>'
      + '<div class="text"></div>';
    li.querySelector('.date').textContent = o.date ? formatDate(o.date) : 'starší zápis';
    li.querySelector('.text').textContent = o.text;
    li.querySelector('button').addEventListener('click', () => editOrder(li, c, o));
    ul.appendChild(li);
  });
}

// Oprava / smazání jedné zakázky přímo v historii (datum se nemění)
function editOrder(li, c, o) {
  const textDiv = li.querySelector('.text');
  li.querySelector('.order-head button').hidden = true;
  textDiv.innerHTML = '<textarea rows="3"></textarea>'
    + '<div class="order-actions">'
    + '<button type="button" class="btn act-save">Uložit</button>'
    + '<button type="button" class="btn btn-danger act-delete">Smazat</button>'
    + '<button type="button" class="link act-cancel">Zrušit</button>'
    + '</div>';
  const area = textDiv.querySelector('textarea');
  area.value = o.text;
  area.focus();

  textDiv.querySelector('.act-save').addEventListener('click', () => {
    const text = area.value.trim();
    if (!text) return;
    o.text = text;
    saveCustomers();
    renderDetail(c);
  });
  textDiv.querySelector('.act-delete').addEventListener('click', () => {
    if (!confirm('Opravdu smazat tuto zakázku?\n\n' + o.text)) return;
    c.orders = c.orders.filter((x) => x !== o);
    saveCustomers();
    renderDetail(c);
  });
  textDiv.querySelector('.act-cancel').addEventListener('click', () => renderDetail(c));
}

// Uložení nové zakázky – datum se doplní automaticky (dnešní)
$('order-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('order-text').value.trim();
  const c = findCustomer(currentId);
  if (!text || !c) return;
  c.orders.push({ id: newId(), date: new Date().toISOString(), text });
  saveCustomers();
  renderDetail(c);
});

$('btn-back').addEventListener('click', () => { location.hash = ''; });

// Přejetí prstem zleva doprava na kartě zákaznice = návrat na seznam
let swipeStart = null;
$('screen-detail').addEventListener('touchstart', (e) => {
  // v políčku pro psaní gesto nefunguje (překáželo by při označování textu)
  if (e.touches.length !== 1 || e.target.closest('textarea, input')) { swipeStart = null; return; }
  swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: true });
$('screen-detail').addEventListener('touchend', (e) => {
  if (!swipeStart) return;
  const dx = e.changedTouches[0].clientX - swipeStart.x;
  const dy = e.changedTouches[0].clientY - swipeStart.y;
  swipeStart = null;
  // aspoň 80 px doprava a víc do strany než nahoru/dolů
  if (dx > 80 && Math.abs(dy) < dx * 0.5) location.hash = '';
}, { passive: true });
$('btn-edit').addEventListener('click', () => { location.hash = '#upravit/' + currentId; });

// ===== Přidání / úprava zákaznice =====
function openEdit(id) {
  const c = id ? findCustomer(id) : null;
  editingId = c ? c.id : null;
  $('edit-title').textContent = c ? 'Upravit zákaznici' : 'Nová zákaznice';
  $('f-name').value = c ? c.name : '';
  $('f-phone').value = c ? (c.phone || '') : '';
}

$('customer-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('f-name').value.trim();
  const phone = $('f-phone').value.trim();
  if (!name) return;
  let c = editingId ? findCustomer(editingId) : null;
  if (c) {
    c.name = name;
    c.phone = phone;
  } else {
    c = { id: newId(), name, phone, orders: [] };
    customers.push(c);
  }
  saveCustomers();
  location.replace('#z/' + c.id); // nahradí formulář v historii, Zpět vede na seznam
});

$('btn-edit-cancel').addEventListener('click', () => { history.back(); });

// ===== Nabídka ⋮ – otevření a zavření (i klepnutím kamkoli mimo) =====
function toggleMenu(open) {
  $('menu').hidden = !open;
  $('btn-menu').setAttribute('aria-expanded', open);
}
$('btn-menu').addEventListener('click', (e) => {
  e.stopPropagation();
  toggleMenu($('menu').hidden);
});
document.addEventListener('click', () => toggleMenu(false));

// ===== Záloha: všechna data do jednoho souboru =====
const BACKUP_KEY = 'demi-posledni-zaloha';
const BACKUP_REMIND_DAYS = 7;

async function backup() {
  const today = new Date().toISOString().slice(0, 10);
  const fileName = `zaloha-zakaznice-${today}.json`;
  const blob = new Blob([JSON.stringify(customers, null, 1)], { type: 'application/json' });
  const file = new File([blob], fileName, { type: 'application/json' });

  // V telefonu nabídne, kam zálohu poslat (Dropbox, e-mail…)
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Záloha zákaznic' });
      markBackupDone();
      return;
    } catch (err) {
      if (err.name === 'AbortError') return; // uživatel sdílení zrušil
    }
  }
  // Jinak soubor jen stáhne (počítač, starší prohlížeč)
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(a.href);
  markBackupDone();
}

function markBackupDone() {
  localStorage.setItem(BACKUP_KEY, new Date().toISOString());
  updateBackupReminder();
}

// Ukáže pruh s připomínkou, když záloha nebyla déle než 7 dní (nebo nikdy)
function updateBackupReminder() {
  const last = localStorage.getItem(BACKUP_KEY);
  const days = last ? Math.floor((Date.now() - new Date(last)) / 86400000) : null;
  const show = customers.length > 0 && (days === null || days >= BACKUP_REMIND_DAYS);
  $('backup-reminder').hidden = !show;
  if (show) {
    $('backup-reminder-text').textContent = days === null
      ? 'Záloha zatím nebyla uložena'
      : `Poslední záloha před ${days} dny`;
  }
}

$('btn-backup').addEventListener('click', backup);
$('btn-backup-now').addEventListener('click', backup);

// ===== Načtení zákaznic ze souboru (zakaznice.json nebo záloha) =====
$('btn-import').addEventListener('click', () => $('import-file').click());

$('import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let data;
  try {
    data = JSON.parse(await file.text());
    if (data && data.type === 'doplneni-dat' && data.dates) {
      fillNoteDates(data.dates);
      return;
    }
    if (data && data.type === 'prejmenovani' && data.names) {
      renameCustomers(data.names);
      return;
    }
    if (!Array.isArray(data) || !data.every((c) => c && c.name && Array.isArray(c.orders))) throw 0;
  } catch (err) {
    alert('Tento soubor nejde načíst. Vyberte soubor zakaznice.json.');
    return;
  }
  if (customers.length && !confirm(
    `V aplikaci už je ${customers.length} zákaznic. Nahradit je ${data.length} zákaznicemi ze souboru?\n\nPůvodní data v aplikaci se smažou.`)) return;
  customers = data;
  saveCustomers();
  alert(`Načteno ${data.length} zákaznic.`);
  location.hash = '';
  renderList();
});

// Doplní datum ze Samsung Notes k zákaznicím podle jména – nic jiného nemění
function fillNoteDates(dates) {
  const byName = {};
  Object.keys(dates).forEach((name) => { byName[normalize(name.trim())] = dates[name]; });
  let filled = 0;
  customers.forEach((c) => {
    const d = byName[normalize(c.name.trim())];
    if (d && !c.noteDate) { c.noteDate = d; filled++; }
  });
  saveCustomers();
  alert(`Datum doplněno u ${filled} zákaznic. Nic jiného se nezměnilo.`);
  location.hash = '';
  renderList();
}

// Přejmenuje zákaznice podle seznamu {staré jméno: nové jméno} – zakázky nemění
function renameCustomers(names) {
  const clean = (s) => s.replace(/\s+/g, ' ').trim();
  const byOld = {};
  Object.keys(names).forEach((old) => { byOld[clean(old)] = names[old]; });
  let renamed = 0;
  customers.forEach((c) => {
    const n = byOld[clean(c.name)];
    if (n) { c.name = n; renamed++; }
  });
  saveCustomers();
  alert(`Přejmenováno ${renamed} zákaznic. Nic jiného se nezměnilo.`);
  location.hash = '';
  renderList();
}

// ===== Práce bez internetu (jen když běží na webu, ne z disku) =====
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js');
}

route();
