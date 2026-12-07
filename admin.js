// Login admin + edit data distrik (Firebase Auth + Firestore)
import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut }
  from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, collection, onSnapshot, doc, setDoc, serverTimestamp }
  from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const COLLECTION = 'distrik';           // dokumen: distrik/{fid}
// Field yang boleh diedit admin. Tambah di sini kalau butuh field baru.
const FIELDS = [
  { key: 'Penduduk_1', label: 'Jumlah Penduduk', type: 'number' },
  { key: 'keterangan', label: 'Keterangan', type: 'textarea' },
];

if (!firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith('ISI_')) {
  console.warn('[admin] firebase-config.js belum diisi. Fitur login admin dinonaktifkan.');
} else {
  start();
}

function start() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);

  const layer = window.layer_Distrik_Merauke_Luas_1;
  const mapObj = window.map;
  if (!layer || !mapObj) { console.error('[admin] layer peta tidak ditemukan'); return; }

  const byFid = {};
  layer.eachLayer(l => { byFid[String(l.feature.properties.fid)] = l; });

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const nf = (n, d = 0) => Number(n).toLocaleString('id-ID', { maximumFractionDigits: d });
  let user = null;

  // ---------- Popup ----------
  function popupHtml(l) {
    const p = l.feature.properties;
    let h = '<table>' +
      `<tr><th scope="row">Distrik</th><td>${esc(p.WADMKC)}</td></tr>` +
      `<tr><th scope="row">Luas (Ha)</th><td>${nf(p.Luas_Hektar, 2)}</td></tr>` +
      `<tr><th scope="row">Penduduk</th><td>${p.Penduduk_1 != null ? nf(p.Penduduk_1) : '-'}</td></tr>` +
      `<tr><th scope="row">Kepadatan (jiwa/km²)</th><td>${p.Kepadatan != null ? nf(p.Kepadatan, 2) : '-'}</td></tr>` +
      '</table>';
    if (p.keterangan) h += `<div class="adm-note">${esc(p.keterangan)}</div>`;
    if (user) h += `<button class="adm-edit-btn" data-fid="${esc(p.fid)}">Edit data</button>`;
    return h;
  }
  layer.eachLayer(l => { l.unbindPopup(); l.bindPopup(() => popupHtml(l), { maxHeight: 400 }); });

  // ---------- Data dari Firestore (realtime, publik read-only) ----------
  function applyData(fid, d) {
    const l = byFid[fid]; if (!l) return;
    const p = l.feature.properties;
    for (const f of FIELDS) if (d[f.key] !== undefined) p[f.key] = d[f.key];
    if (p.Penduduk_1 != null && p.Luas_Km2) p.Kepadatan = p.Penduduk_1 / p.Luas_Km2;
    if (l.isPopupOpen && l.isPopupOpen()) l.getPopup().update();
  }
  onSnapshot(collection(db, COLLECTION),
    snap => snap.docChanges().forEach(c => { if (c.type !== 'removed') applyData(c.doc.id, c.doc.data()); }),
    err => console.error('[admin] gagal membaca Firestore:', err));

  // ---------- UI ----------
  const fab = document.createElement('div'); fab.className = 'adm-fab'; document.body.appendChild(fab);
  const loginOv = overlay(`
    <h3>Login Admin</h3>
    <label for="adm-email">Email</label><input id="adm-email" type="email" autocomplete="username">
    <label for="adm-pass">Password</label><input id="adm-pass" type="password" autocomplete="current-password">
    <div class="adm-msg" id="adm-login-msg"></div>
    <div class="adm-row"><button class="adm-ghost" data-close>Batal</button><button id="adm-login-go">Masuk</button></div>`);
  const editOv = overlay(`
    <h3 id="adm-edit-title">Edit data</h3>
    <div id="adm-edit-fields"></div>
    <label>Kepadatan (otomatis)</label><input id="adm-kep" class="adm-ro" readonly>
    <div class="adm-msg" id="adm-edit-msg"></div>
    <div class="adm-row"><button class="adm-ghost" data-close>Batal</button><button id="adm-save">Simpan</button></div>`);

  function overlay(inner) {
    const o = document.createElement('div'); o.className = 'adm-overlay';
    o.innerHTML = `<div class="adm-modal">${inner}</div>`;
    o.addEventListener('mousedown', e => { if (e.target === o) o.classList.remove('adm-open'); });
    o.querySelectorAll('[data-close]').forEach(b => b.onclick = () => o.classList.remove('adm-open'));
    ['click', 'dblclick', 'wheel'].forEach(ev => o.addEventListener(ev, e => e.stopPropagation()));
    document.body.appendChild(o); return o;
  }
  const $ = (root, sel) => root.querySelector(sel);

  function renderFab() {
    fab.innerHTML = '';
    if (user) {
      fab.insertAdjacentHTML('beforeend', `<span class="adm-who" title="${esc(user.email)}">Admin: ${esc(user.email)}</span>`);
      const out = document.createElement('button'); out.className = 'adm-ghost'; out.textContent = 'Keluar';
      out.onclick = () => signOut(auth); fab.appendChild(out);
    } else {
      const b = document.createElement('button'); b.textContent = '🔒 Login Admin';
      b.onclick = () => { $(loginOv, '#adm-login-msg').textContent = ''; loginOv.classList.add('adm-open'); $(loginOv, '#adm-email').focus(); };
      fab.appendChild(b);
    }
  }

  onAuthStateChanged(auth, u => { user = u; renderFab(); mapObj.closePopup(); });

  // ---------- Login ----------
  const AUTH_ERR = {
    'auth/invalid-credential': 'Email atau password salah.',
    'auth/invalid-email': 'Format email tidak valid.',
    'auth/user-disabled': 'Akun ini dinonaktifkan.',
    'auth/too-many-requests': 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.',
    'auth/network-request-failed': 'Gagal terhubung ke jaringan.',
  };
  async function doLogin() {
    const msg = $(loginOv, '#adm-login-msg'), btn = $(loginOv, '#adm-login-go');
    msg.textContent = ''; btn.disabled = true;
    try {
      await signInWithEmailAndPassword(auth, $(loginOv, '#adm-email').value.trim(), $(loginOv, '#adm-pass').value);
      $(loginOv, '#adm-pass').value = ''; loginOv.classList.remove('adm-open');
    } catch (e) { msg.textContent = AUTH_ERR[e.code] || ('Gagal login: ' + e.code); }
    btn.disabled = false;
  }
  $(loginOv, '#adm-login-go').onclick = doLogin;
  loginOv.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });

  // ---------- Edit ----------
  let editing = null;
  document.addEventListener('click', e => {
    const b = e.target.closest('.adm-edit-btn'); if (!b || !user) return;
    editing = byFid[b.dataset.fid]; if (!editing) return;
    const p = editing.feature.properties;
    $(editOv, '#adm-edit-title').textContent = 'Edit data: ' + p.WADMKC;
    $(editOv, '#adm-edit-fields').innerHTML = FIELDS.map(f =>
      `<label for="adm-f-${f.key}">${esc(f.label)}</label>` +
      (f.type === 'textarea'
        ? `<textarea id="adm-f-${f.key}">${esc(p[f.key])}</textarea>`
        : `<input id="adm-f-${f.key}" type="${f.type}" step="any" value="${esc(p[f.key])}">`)).join('');
    const upd = () => {
      const n = parseFloat($(editOv, '#adm-f-Penduduk_1')?.value);
      $(editOv, '#adm-kep').value = isFinite(n) && p.Luas_Km2 ? nf(n / p.Luas_Km2, 2) + ' jiwa/km²' : '-';
    };
    $(editOv, '#adm-edit-fields').oninput = upd; upd();
    $(editOv, '#adm-edit-msg').textContent = '';
    editOv.classList.add('adm-open');
  });

  $(editOv, '#adm-save').onclick = async () => {
    if (!user || !editing) return;
    const msg = $(editOv, '#adm-edit-msg'), btn = $(editOv, '#adm-save');
    const data = {};
    for (const f of FIELDS) {
      const raw = $(editOv, '#adm-f-' + f.key).value;
      if (f.type === 'number') {
        const n = parseFloat(raw);
        if (!isFinite(n) || n < 0) { msg.textContent = `${f.label} harus berupa angka ≥ 0.`; return; }
        data[f.key] = n;
      } else data[f.key] = raw.trim().slice(0, 1000);
    }
    msg.textContent = ''; btn.disabled = true;
    const fid = String(editing.feature.properties.fid);
    try {
      await setDoc(doc(db, COLLECTION, fid),
        { ...data, nama: editing.feature.properties.WADMKC, updatedAt: serverTimestamp(), updatedBy: user.email },
        { merge: true });
      editOv.classList.remove('adm-open');   // tampilan ikut ter-update lewat onSnapshot
    } catch (e) {
      msg.textContent = e.code === 'permission-denied'
        ? 'Akun ini tidak punya izin menulis (bukan admin).' : 'Gagal menyimpan: ' + (e.code || e.message);
    }
    btn.disabled = false;
  };
}
