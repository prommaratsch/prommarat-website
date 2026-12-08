// ===== ห้องครู / หลังบ้าน (admin.html) =====
// เก็บ token ใน sessionStorage → ปิดเบราว์เซอร์แล้วต้องล็อกอินใหม่ (ปลอดภัยกับคอมใช้ร่วมกัน)
const TOKEN_KEY = 'wpr_token';
const store = {
  get() { try { return sessionStorage.getItem(TOKEN_KEY); } catch (e) { return null; } },
  set(t) { try { sessionStorage.setItem(TOKEN_KEY, t); } catch (e) {} },
  clear() { try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) {} },
};
const ROLE_TH = { admin: 'แอดมิน', editor: 'ผู้อนุมัติข่าว', author: 'ครู (ลงข่าว)' };
const app = document.getElementById('app');
let me = null;

// เรียก API ที่ต้องล็อกอิน — ถ้า token หมดอายุ เด้งกลับหน้าเข้าสู่ระบบ
async function call(action, data = {}) {
  const r = await apiPost(action, { token: store.get(), ...data });
  if (!r.ok && r.code === 'AUTH') { store.clear(); renderLogin('หมดเวลาการใช้งาน กรุณาเข้าสู่ระบบใหม่'); throw new Error('AUTH'); }
  if (!r.ok && r.code === 'MUST_CHANGE') { renderMustChange(); throw new Error('MUST_CHANGE'); }
  return r;
}

function busy(btn, on, text) {
  if (!btn) return;
  if (on) { btn.dataset.label = btn.textContent; btn.textContent = text || 'กำลังดำเนินการ...'; btn.disabled = true; }
  else { btn.textContent = btn.dataset.label; btn.disabled = false; }
}

// ---------- 1) หน้าเข้าสู่ระบบ ----------
function renderLogin(msg = '', ok = false) {
  app.innerHTML = `
    <div class="auth-card">
      <img src="logo.png" alt="" class="auth-logo">
      <h1>ห้องครู</h1>
      <p class="muted">เข้าสู่ระบบสำหรับบุคลากรโรงเรียนวัดพรหมราช</p>
      <form id="login-form" novalidate>
        <label>ชื่อผู้ใช้<input name="username" autocomplete="username" autocapitalize="none" required></label>
        <label>รหัสผ่าน<input name="password" type="password" autocomplete="current-password" required></label>
        <p class="form-msg ${msg ? 'show' : ''} ${ok ? 'ok' : ''}" role="alert">${esc(msg)}</p>
        <button class="btn btn-primary btn-block" type="submit">เข้าสู่ระบบ</button>
      </form>
      <p class="muted small">ลืมรหัสผ่าน? ติดต่อแอดมินของโรงเรียนเพื่อรีเซ็ตรหัส</p>
    </div>`;
  const form = document.getElementById('login-form');
  form.username.focus();
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = form.querySelector('button'), out = form.querySelector('.form-msg');
    if (!form.username.value.trim() || !form.password.value) { showMsg(out, 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน'); return; }
    busy(btn, true, 'กำลังตรวจสอบ...');
    try {
      const r = await apiPost('login', { username: form.username.value.trim(), password: form.password.value });
      if (!r.ok) { showMsg(out, r.error); form.password.value = ''; form.password.focus(); return; }
      store.set(r.token); me = r.user;
      me.mustChangePassword ? renderMustChange() : renderDashboard();
    } catch (err) { showMsg(out, 'เชื่อมต่อระบบไม่ได้ ลองใหม่อีกครั้ง'); }
    finally { busy(btn, false); }
  });
}

function showMsg(el, text, ok = false) {
  el.textContent = text; el.classList.add('show'); el.classList.toggle('ok', ok);
}

// ---------- 2) บังคับเปลี่ยนรหัส (ใช้รหัสชั่วคราว) ----------
function renderMustChange() {
  app.innerHTML = `
    <div class="auth-card">
      <h1>ตั้งรหัสผ่านใหม่</h1>
      <p class="muted">คุณกำลังใช้รหัสชั่วคราว กรุณาตั้งรหัสผ่านของตัวเองก่อนใช้งาน</p>
      ${passwordForm('must')}
      <button class="btn-link" id="logout2">ออกจากระบบ</button>
    </div>`;
  bindPasswordForm('must', () => renderDashboard('room', 'ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว'));
  document.getElementById('logout2').onclick = logout;
}

function passwordForm(id) {
  return `
    <form id="pw-${id}" class="pw-form" novalidate>
      <label>รหัสผ่านปัจจุบัน (หรือรหัสชั่วคราว)<input name="old" type="password" autocomplete="current-password" required></label>
      <label>รหัสผ่านใหม่<input name="new1" type="password" autocomplete="new-password" required>
        <small>อย่างน้อย 8 ตัว มีทั้งตัวอักษรภาษาอังกฤษและตัวเลข</small></label>
      <label>ยืนยันรหัสผ่านใหม่<input name="new2" type="password" autocomplete="new-password" required></label>
      <p class="form-msg" role="alert"></p>
      <button class="btn btn-primary btn-block" type="submit">บันทึกรหัสผ่านใหม่</button>
    </form>`;
}

function bindPasswordForm(id, onDone) {
  const f = document.getElementById('pw-' + id);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const out = f.querySelector('.form-msg'), btn = f.querySelector('button');
    if (f.new1.value !== f.new2.value) { showMsg(out, 'รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน'); return; }
    if (f.new1.value.length < 8 || !/[A-Za-z]/.test(f.new1.value) || !/\d/.test(f.new1.value)) {
      showMsg(out, 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัว และมีทั้งตัวอักษรภาษาอังกฤษและตัวเลข'); return;
    }
    busy(btn, true);
    try {
      const r = await call('changePassword', { oldPassword: f.old.value, newPassword: f.new1.value });
      if (!r.ok) { showMsg(out, r.error); return; }
      me = r.user; f.reset(); onDone();
    } catch (err) { if (!['AUTH', 'MUST_CHANGE'].includes(err.message)) showMsg(out, 'เชื่อมต่อระบบไม่ได้'); }
    finally { busy(btn, false); }
  });
}

// ---------- 3) แดชบอร์ด ----------
function renderDashboard(tab = 'room', flash = '') {
  const tabs = [['room', 'ห้องครู'], ['password', 'เปลี่ยนรหัสผ่าน']];
  if (me.role === 'admin') tabs.push(['users', 'จัดการผู้ใช้']);
  app.innerHTML = `
    <div class="dash-head">
      <div><p class="muted">สวัสดี</p><h1>${esc(me.name)}</h1>
        <span class="role-chip">${esc(ROLE_TH[me.role] || me.role)}</span></div>
      <button class="btn btn-outline-dark" id="logout">ออกจากระบบ</button>
    </div>
    <div class="dash-tabs" role="tablist">
      ${tabs.map(([k, t]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${t}</button>`).join('')}
    </div>
    ${flash ? `<p class="flash">${esc(flash)}</p>` : ''}
    <div id="panel"></div>`;
  document.getElementById('logout').onclick = logout;
  app.querySelector('.dash-tabs').onclick = e => { if (e.target.dataset.tab) renderDashboard(e.target.dataset.tab); };
  ({ room: panelRoom, password: panelPassword, users: panelUsers })[tab]();
}

function panelRoom() {
  document.getElementById('panel').innerHTML = `
    <div class="panel-box">
      <h2>ห้องครู</h2>
      <p class="muted">ปุ่มลิงก์ไปยังระบบต่าง ๆ ของโรงเรียน (ระบบเช็กชื่อ ระบบส่งงาน ฯลฯ) จะเปิดใช้ในขั้นถัดไป</p>
    </div>`;
}

function panelPassword() {
  document.getElementById('panel').innerHTML = `<div class="panel-box narrow"><h2>เปลี่ยนรหัสผ่าน</h2>${passwordForm('tab')}</div>`;
  bindPasswordForm('tab', () => renderDashboard('password', 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว'));
}

// ---------- 4) จัดการผู้ใช้ (admin) ----------
async function panelUsers() {
  const panel = document.getElementById('panel');
  panel.innerHTML = `<div class="panel-box"><p class="status">กำลังโหลดรายชื่อ...</p></div>`;
  let items = [];
  try {
    const r = await call('listAccounts');
    if (!r.ok) { panel.innerHTML = `<div class="panel-box"><p class="status">${esc(r.error)}</p></div>`; return; }
    items = r.items;
  } catch (err) { return; }

  const withAcc = items.filter(i => i.account).length;
  panel.innerHTML = `
    <div class="panel-box">
      <div class="panel-head">
        <div><h2>จัดการผู้ใช้</h2><p class="muted">มีบัญชีแล้ว ${withAcc} จาก ${items.length} คน · รายชื่อดึงจากแท็บ staff</p></div>
        <label class="search"><span class="sr-only">ค้นหาชื่อ</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
          <input type="search" id="user-search" placeholder="ค้นหาชื่อ..."></label>
      </div>
      <div id="temp-box"></div>
      <ul class="user-list" id="user-list"></ul>
    </div>`;

  const list = document.getElementById('user-list');
  const draw = q => {
    const rows = items.filter(i => !q || i.staffName.includes(q) || (i.account && i.account.username.includes(q)));
    list.innerHTML = rows.map(userRow).join('') || '<li class="status">ไม่พบรายชื่อ</li>';
  };
  draw('');
  document.getElementById('user-search').oninput = e => draw(e.target.value.trim());

  list.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    const li = b.closest('li'), name = li.dataset.name, user = li.dataset.user;
    if (b.dataset.act === 'open') { li.querySelector('.create-form').hidden = false; li.querySelector('input').focus(); b.hidden = true; return; }
    if (b.dataset.act === 'cancel') { li.querySelector('.create-form').hidden = true; li.querySelector('[data-act=open]').hidden = false; return; }

    try {
      if (b.dataset.act === 'create') {
        const f = li.querySelector('.create-form');
        const username = f.querySelector('[name=username]').value.trim().toLowerCase();
        if (!/^[a-z0-9._-]{3,20}$/.test(username)) { showMsg(f.querySelector('.form-msg'), 'ชื่อผู้ใช้: ภาษาอังกฤษตัวเล็ก/ตัวเลข/ . _ - ยาว 3–20 ตัว'); return; }
        busy(b, true);
        const r = await call('createUser', { staffName: name, username, role: f.querySelector('[name=role]').value });
        busy(b, false);
        if (!r.ok) { showMsg(f.querySelector('.form-msg'), r.error); return; }
        showTemp(name, r.username, r.tempPassword, 'สร้างบัญชีสำเร็จ');
        return panelUsersReload();
      }
      if (b.dataset.act === 'reset') {
        if (!confirm(`รีเซ็ตรหัสผ่านของ ${name}?\nรหัสเดิมจะใช้ไม่ได้ทันที`)) return;
        busy(b, true);
        const r = await call('resetPassword', { username: user });
        busy(b, false);
        if (!r.ok) return alert(r.error);
        showTemp(name, r.username, r.tempPassword, 'รีเซ็ตรหัสผ่านสำเร็จ');
        return panelUsersReload();
      }
      if (b.dataset.act === 'toggle') {
        const to = b.dataset.to;
        if (to === 'disabled' && !confirm(`ปิดบัญชีของ ${name}?\nจะเข้าสู่ระบบไม่ได้จนกว่าจะเปิดใหม่`)) return;
        busy(b, true);
        const r = await call('updateUser', { username: user, status: to });
        busy(b, false);
        if (!r.ok) return alert(r.error);
        return panelUsersReload();
      }
    } catch (err) { busy(b, false); }
  });

  list.addEventListener('change', async e => {
    if (e.target.dataset.act !== 'role') return;
    const li = e.target.closest('li');
    try {
      const r = await call('updateUser', { username: li.dataset.user, role: e.target.value });
      if (!r.ok) { alert(r.error); return panelUsersReload(); }
      li.querySelector('.saved').hidden = false;
      setTimeout(() => { const s = li.querySelector('.saved'); if (s) s.hidden = true; }, 1500);
    } catch (err) {}
  });

  // โหลดรายชื่อใหม่แต่ไม่ลบกล่องรหัสชั่วคราว
  async function panelUsersReload() {
    const r = await call('listAccounts');
    if (r.ok) { items = r.items; draw(document.getElementById('user-search').value.trim()); }
  }
}

function roleSelect(value, act) {
  return `<select name="role" ${act ? `data-act="${act}"` : ''} aria-label="สิทธิ์">
    ${Object.entries(ROLE_TH).map(([k, t]) => `<option value="${k}" ${k === value ? 'selected' : ''}>${t}</option>`).join('')}
  </select>`;
}

function userRow(i) {
  const a = i.account;
  const head = `<div class="u-name"><strong>${esc(i.staffName)}</strong><span class="muted">${esc(i.position)}</span></div>`;
  if (!a) {
    return `
      <li data-name="${esc(i.staffName)}">
        ${head}
        <div class="u-actions"><button class="btn btn-small btn-primary" data-act="open">สร้างบัญชี</button></div>
        <div class="create-form" hidden>
          <label>ชื่อผู้ใช้<input name="username" placeholder="เช่น chompoo" autocapitalize="none"></label>
          <label>สิทธิ์${roleSelect('author')}</label>
          <button class="btn btn-small btn-primary" data-act="create">สร้าง</button>
          <button class="btn btn-small btn-ghost-dark" data-act="cancel">ยกเลิก</button>
          <p class="form-msg" role="alert"></p>
        </div>
      </li>`;
  }
  const badges = [
    a.status === 'disabled' ? '<span class="badge off">ปิดบัญชี</span>' : '<span class="badge on">ใช้งาน</span>',
    a.mustChangePassword ? '<span class="badge warn">รอตั้งรหัสใหม่</span>' : '',
    a.locked ? '<span class="badge warn">ถูกล็อกชั่วคราว</span>' : '',
  ].join('');
  const last = a.lastLogin ? `เข้าล่าสุด ${new Date(a.lastLogin).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}` : 'ยังไม่เคยเข้าใช้';
  return `
    <li data-name="${esc(i.staffName)}" data-user="${esc(a.username)}" class="${a.status === 'disabled' ? 'is-off' : ''}">
      ${head}
      <div class="u-meta"><code>${esc(a.username)}</code> ${badges}<span class="muted small">${last}</span></div>
      <div class="u-actions">
        ${roleSelect(a.role, 'role')}<span class="saved" hidden>บันทึกแล้ว ✓</span>
        <button class="btn btn-small btn-ghost-dark" data-act="reset">รีเซ็ตรหัส</button>
        ${a.status === 'disabled'
          ? '<button class="btn btn-small btn-ghost-dark" data-act="toggle" data-to="active">เปิดบัญชี</button>'
          : '<button class="btn btn-small btn-danger" data-act="toggle" data-to="disabled">ปิดบัญชี</button>'}
      </div>
    </li>`;
}

// กล่องรหัสชั่วคราว + ข้อความพร้อมคัดลอกส่งให้ครู
function showTemp(name, username, temp, title) {
  const msg = `เรียน ${name}\nบัญชีห้องครู เว็บไซต์โรงเรียนวัดพรหมราช\nเข้าที่: https://prommarat.ac.th/admin.html\nชื่อผู้ใช้: ${username}\nรหัสชั่วคราว: ${temp}\n(ระบบจะให้ตั้งรหัสผ่านใหม่เมื่อเข้าครั้งแรก)`;
  const box = document.getElementById('temp-box');
  box.innerHTML = `
    <div class="temp-box" role="status">
      <strong>${esc(title)} — ${esc(name)}</strong>
      <p>ชื่อผู้ใช้ <code>${esc(username)}</code> · รหัสชั่วคราว <code class="big">${esc(temp)}</code></p>
      <p class="muted small">รหัสนี้แสดงครั้งเดียว กรุณาคัดลอกส่งให้เจ้าของบัญชี</p>
      <div class="temp-actions">
        <button class="btn btn-small btn-primary" id="copy-temp">คัดลอกข้อความส่งให้ครู</button>
        <button class="btn btn-small btn-ghost-dark" id="close-temp">ปิด</button>
      </div>
    </div>`;
  document.getElementById('copy-temp').onclick = async e => {
    try { await navigator.clipboard.writeText(msg); e.target.textContent = 'คัดลอกแล้ว ✓'; }
    catch (err) { prompt('คัดลอกข้อความนี้', msg); }
  };
  document.getElementById('close-temp').onclick = () => { box.innerHTML = ''; };
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function logout() {
  try { await apiPost('logout', { token: store.get() }); } catch (e) {}
  store.clear(); me = null; renderLogin('ออกจากระบบแล้ว', true);
}

// ---------- เริ่มต้น: มี token อยู่แล้วไหม ----------
(async function start() {
  if (!store.get()) return renderLogin();
  app.innerHTML = '<p class="status">กำลังตรวจสอบการเข้าสู่ระบบ...</p>';
  try {
    const r = await apiPost('me', { token: store.get() });
    if (!r.ok) { store.clear(); return renderLogin(); }
    me = r.user;
    me.mustChangePassword ? renderMustChange() : renderDashboard();
  } catch (e) { renderLogin('เชื่อมต่อระบบไม่ได้ ลองใหม่อีกครั้ง'); }
})();
