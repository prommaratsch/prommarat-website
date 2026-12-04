// ===== ตั้งค่า: วาง URL /exec ของ Apps Script ตรงนี้ =====
const API_URL = 'https://script.google.com/macros/s/AKfycbzueOFuAaZvYF-KGf0odn7p9HA6v8cZjFnKMf0q-SMMtB99PgA4y1Y_UrRsXIeQNk44AA/exec';
const SLIDE_SECONDS = 6;   // เวลาต่อ 1 สไลด์

// ===== เรียก API =====
async function api(action, params = {}) {
  const qs = new URLSearchParams({ action, ...params });
  const res = await fetch(`${API_URL}?${qs}`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'โหลดข้อมูลไม่สำเร็จ');
  return data;
}

// ===== ตัวช่วย =====
// กันโค้ดแปลกปลอม: ครูพิมพ์ <script> มา ก็แสดงเป็นตัวหนังสือเฉย ๆ
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function thaiDate(iso) {
  return new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
}
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function newsCard(n, featured = false) {
  const cover = n.coverUrl
    ? `<img src="${esc(n.coverUrl)}" alt="" loading="lazy">`
    : `<span>ข่าว${esc(n.category)}</span>`;
  return `
    <a class="news-card${featured ? ' featured' : ''}" href="news-item.html?id=${encodeURIComponent(n.id)}">
      <div class="cover">${cover}</div>
      <div class="body">
        <div class="meta"><span class="tag">${esc(n.category)}</span><span>${thaiDate(n.createdAt)}</span></div>
        <h3>${esc(n.title)}</h3>
      </div>
    </a>`;
}
const skeletons = n => Array.from({ length: n }, () => '<div class="skeleton"></div>').join('');

// ===== ทุกหน้า: เมนูมือถือ + แอนิเมชันเลื่อนแล้วโผล่ =====
(function initCommon() {
  const btn = document.querySelector('.menu-btn');
  const nav = document.querySelector('nav');
  if (btn && nav) {
    btn.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', open);
    });
  }
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .15 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
  // นับปีตั้งแต่ก่อตั้งให้อัตโนมัติ (ไม่ต้องแก้ทุกปี)
  document.querySelectorAll('[data-since]').forEach(el => {
    el.textContent = new Date().getFullYear() + 543 - Number(el.dataset.since);
  });
  const y = document.getElementById('year');
  if (y) y.textContent = new Date().getFullYear() + 543;
})();

// ===== สไลด์โชว์หน้าแรก =====
async function initSlider(root) {
  const track = root.querySelector('.slides');
  const dotsEl = root.querySelector('.dots');
  const progress = root.querySelector('.progress');
  const pauseBtn = root.querySelector('[data-pause]');

  // ดึงภาพจาก Sheet แท็บ slides — ถ้าไม่มีหรือโหลดไม่ได้ ใช้สไลด์ตั้งต้นใน HTML
  try {
    const { items } = await api('getSlides');
    if (items.length) {
      track.innerHTML = items.map((s, i) => `
        <div class="slide">
          <img src="${esc(s.imageUrl)}" alt="${esc(s.title)}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}>
          <div class="slide-caption"><div class="container">
            <span class="eyebrow">ภาพกิจกรรม</span>
            <h2>${esc(s.title)}</h2>
            ${s.subtitle ? `<p>${esc(s.subtitle)}</p>` : ''}
            ${s.link ? `<a class="btn btn-yellow" href="${esc(s.link)}">อ่านต่อ →</a>` : ''}
          </div></div>
        </div>`).join('');
    }
  } catch (e) { /* ใช้สไลด์ตั้งต้น */ }

  const slides = [...track.querySelectorAll('.slide')];
  let index = 0, timer = null, paused = reduceMotion, visible = true;

  dotsEl.innerHTML = slides.map((_, i) =>
    `<button aria-label="ไปสไลด์ที่ ${i + 1}" data-i="${i}"></button>`).join('');
  const dots = [...dotsEl.children];
  root.querySelectorAll('.ctrl').forEach(b => b.hidden = slides.length < 2);

  function show(i) {
    index = (i + slides.length) % slides.length;
    slides.forEach((s, k) => {
      s.classList.toggle('active', k === index);
      s.setAttribute('aria-hidden', k !== index);
      s.setAttribute('aria-label', `${k + 1} จาก ${slides.length}`);
      s.querySelectorAll('a').forEach(a => a.tabIndex = k === index ? 0 : -1);
    });
    dots.forEach((d, k) => d.setAttribute('aria-current', k === index));
    restart();
  }

  function restart() {
    clearTimeout(timer);
    progress.getAnimations().forEach(a => a.cancel());
    if (paused || !visible || document.hidden || slides.length < 2) return;
    progress.animate([{ width: '0%' }, { width: '100%' }], { duration: SLIDE_SECONDS * 1000, easing: 'linear' });
    timer = setTimeout(() => show(index + 1), SLIDE_SECONDS * 1000);
  }

  function setPaused(p) {
    paused = p;
    pauseBtn.setAttribute('aria-label', p ? 'เล่นสไลด์' : 'หยุดสไลด์');
    pauseBtn.innerHTML = p
      ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
    restart();
  }

  root.querySelector('[data-prev]').onclick = () => show(index - 1);
  root.querySelector('[data-next]').onclick = () => show(index + 1);
  pauseBtn.onclick = () => setPaused(!paused);
  dotsEl.onclick = e => { if (e.target.dataset.i) show(Number(e.target.dataset.i)); };

  // คีย์บอร์ด ← →
  root.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') show(index - 1);
    if (e.key === 'ArrowRight') show(index + 1);
  });

  // ปัดนิ้วบนมือถือ
  let startX = null;
  root.addEventListener('pointerdown', e => { startX = e.clientX; });
  root.addEventListener('pointerup', e => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 50) show(index + (dx < 0 ? 1 : -1));
    startX = null;
  });

  // หยุดเองเมื่อเลื่อนพ้นจอ หรือสลับแท็บ (ประหยัดเน็ต/แบต)
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; restart(); }).observe(root);
  document.addEventListener('visibilitychange', restart);

  setPaused(paused);
  show(0);
}

// ===== หน้าแรก: ข่าวล่าสุด (ข่าวแรกเป็นข่าวเด่น) =====
async function loadLatestNews(el) {
  el.innerHTML = skeletons(3);
  try {
    const { items } = await api('getNews', { limit: 5 });
    el.innerHTML = items.length
      ? items.map((n, i) => newsCard(n, i === 0)).join('')
      : '<p class="status">ยังไม่มีข่าว</p>';
  } catch (e) {
    el.innerHTML = `<p class="status">โหลดข่าวไม่สำเร็จ (${esc(e.message)})</p>`;
  }
}

// ===== หน้ารวมข่าว: กรองหมวด + แบ่งหน้า =====
const CATEGORIES = ['ทั้งหมด', 'ประชาสัมพันธ์', 'กิจกรรม', 'ประกาศ', 'จัดซื้อจัดจ้าง'];

function initNewsPage(listEl, filterEl, pagerEl) {
  const state = { page: 1, category: '', limit: 9 };

  filterEl.innerHTML = CATEGORIES.map((c, i) =>
    `<button data-cat="${i ? esc(c) : ''}" class="${i ? '' : 'active'}" aria-pressed="${!i}">${esc(c)}</button>`).join('');
  filterEl.addEventListener('click', e => {
    if (e.target.tagName !== 'BUTTON') return;
    filterEl.querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b === e.target);
      b.setAttribute('aria-pressed', b === e.target);
    });
    state.category = e.target.dataset.cat;
    state.page = 1;
    load();
  });

  async function load() {
    listEl.innerHTML = skeletons(3);
    try {
      const params = { page: state.page, limit: state.limit };
      if (state.category) params.category = state.category;
      const { items, total } = await api('getNews', params);
      const pages = Math.max(1, Math.ceil(total / state.limit));
      listEl.innerHTML = items.length ? items.map(n => newsCard(n)).join('') : '<p class="status">ไม่มีข่าวในหมวดนี้</p>';
      pagerEl.innerHTML = `
        <button ${state.page <= 1 ? 'disabled' : ''} data-go="-1">← ก่อนหน้า</button>
        <span>หน้า ${state.page} / ${pages}</span>
        <button ${state.page >= pages ? 'disabled' : ''} data-go="1">ถัดไป →</button>`;
    } catch (e) {
      listEl.innerHTML = `<p class="status">โหลดข่าวไม่สำเร็จ (${esc(e.message)})</p>`;
    }
  }

  pagerEl.addEventListener('click', e => {
    const go = Number(e.target.dataset.go);
    if (!go || e.target.disabled) return;
    state.page += go;
    load();
    listEl.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  load();
}

// ===== หน้าข่าวเดี่ยว =====
async function loadNewsItem(el) {
  const id = new URLSearchParams(location.search).get('id');
  if (!id) { el.innerHTML = '<p class="status">ไม่พบข่าว</p>'; return; }
  try {
    const { item } = await api('getNewsById', { id });
    document.title = `${item.title} | โรงเรียนวัดพรหมราช`;
    el.innerHTML = `
      <a class="back" href="news.html">← กลับหน้ารวมข่าว</a>
      <div class="meta" style="margin-top:20px"><span class="tag">${esc(item.category)}</span><span>${thaiDate(item.createdAt)} · โดย ${esc(item.author)}</span></div>
      <h1>${esc(item.title)}</h1>
      ${item.coverUrl ? `<img class="cover-full" src="${esc(item.coverUrl)}" alt="${esc(item.title)}">` : ''}
      <div class="content">${esc(item.content)}</div>`;
  } catch (e) {
    el.innerHTML = '<p class="status">ไม่พบข่าวนี้ หรือข่าวยังไม่เผยแพร่</p>';
  }
}

// ===== หน้าบุคลากร: 3 ชั้น =====
// ชั้น 1: ผู้บริหาร (การ์ดใหญ่ตรงกลาง) + หัวหน้าฝ่าย (การ์ดแถวเดียว)
// ชั้น 2: ข้าราชการครู (ชื่อ + กลุ่มสาระ)
// ชั้น 3: ลูกจ้าง / บุคลากรทางการศึกษาอื่น (ชื่อ + ตำแหน่ง)
async function initStaffPage(el) {
  el.innerHTML = `<div class="leader-row">${skeletons(1)}</div><div class="leader-row">${skeletons(4)}</div>`;
  try {
    const { items } = await api('getStaff');
    if (!items.length) { el.innerHTML = '<p class="status">ยังไม่มีข้อมูลบุคลากร</p>'; return; }
    const by = lv => items.filter(p => p.level === lv);
    const execs = by('ผู้บริหาร'), heads = by('หัวหน้าฝ่าย'), teachers = by('ครู'), others = by('บุคลากรอื่น');

    let html = '';
    if (execs.length || heads.length) {
      html += `<div class="tier"><h2 class="group-title">ผู้บริหารและหัวหน้าฝ่าย</h2>
        ${execs.length ? `<div class="leader-row exec">${execs.map(p => leaderCard(p)).join('')}</div>` : ''}
        ${heads.length ? `<div class="leader-row">${heads.map(p => leaderCard(p)).join('')}</div>` : ''}
      </div>`;
    }
    if (teachers.length) html += memberTier('ข้าราชการครู', teachers, p => p.department || p.position);
    if (others.length) html += memberTier('ลูกจ้างและบุคลากรทางการศึกษาอื่น', others, p => p.position || p.department);
    el.innerHTML = html;
    fitNames(el);
  } catch (e) {
    el.innerHTML = `<p class="status">โหลดข้อมูลไม่สำเร็จ (${esc(e.message)})</p>`;
  }
}

// แยกชื่อกับนามสกุลเป็น 2 ก้อน → ถ้าต้องขึ้นบรรทัดใหม่ (มือถือ) จะตัดตรงช่องว่างเท่านั้น ไม่หักกลางนามสกุล
function nameHTML(name) {
  const parts = String(name).trim().split(/\s+/);
  if (parts.length < 2) return `<span class="nw">${esc(name)}</span>`;
  return `<span class="nw">${esc(parts[0])}</span> <span class="nw">${esc(parts.slice(1).join(' '))}</span>`;
}

function nameInitial(name) {
  return String(name).replace(/^(นาย|นางสาว|นาง|ว่าที่ร้อยตรี|ว่าที่ ร\.ต\.)\s*/, '').charAt(0);
}

function leaderCard(p, sub = p.position, cls = 'leader-card') {
  const initial = esc(nameInitial(p.name));
  const photo = p.photoUrl
    ? `<img src="${esc(p.photoUrl)}" alt="${esc(p.name)}" loading="lazy" data-i="${initial}"
         onerror="const s=document.createElement('span');s.className='photo-fallback';s.textContent=this.dataset.i;this.replaceWith(s)">`
    : `<span class="photo-fallback" aria-hidden="true">${initial}</span>`;
  return `
    <figure class="${cls}">
      <div class="photo">${photo}</div>
      <figcaption>
        <strong class="fit">${nameHTML(p.name)}</strong>
        <span class="fit">${esc(sub)}</span>
      </figcaption>
    </figure>`;
}

function memberTier(title, people, sub) {
  return `<div class="tier"><h2 class="group-title">${esc(title)} <span>${people.length} คน</span></h2>
    <div class="member-grid">${people.map(p => leaderCard(p, sub(p), 'leader-card member-card')).join('')}</div></div>`;
}

// ชื่อยาวเกินช่อง → ลดขนาดตัวอักษรทีละนิด (เฉพาะจอกว้าง ส่วนมือถือยอมให้ขึ้น 2 บรรทัด)
function fitNames(root) {
  const run = () => root.querySelectorAll('.fit').forEach(el => {
    el.style.fontSize = '';
    if (!matchMedia('(min-width: 641px)').matches) return;
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > el.clientWidth && size > 12) {
      size -= 0.5;
      el.style.fontSize = size + 'px';
    }
  });
  run();
  if (document.fonts) document.fonts.ready.then(run);
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(run, 150); });
}

// ===== หน้าดาวน์โหลด: ค้นหา + กรองหมวด =====
async function initDownloadsPage(listEl, filterEl, searchEl) {
  listEl.innerHTML = '<p class="status">กำลังโหลด...</p>';
  let items = [];
  const state = { category: '', q: '' };
  try {
    ({ items } = await api('getDownloads'));
  } catch (e) {
    listEl.innerHTML = `<p class="status">โหลดข้อมูลไม่สำเร็จ (${esc(e.message)})</p>`;
    return;
  }

  const cats = ['ทั้งหมด', ...new Set(items.map(i => i.category))];
  filterEl.innerHTML = cats.map((c, i) =>
    `<button data-cat="${i ? esc(c) : ''}" class="${i ? '' : 'active'}" aria-pressed="${!i}">${esc(c)}</button>`).join('');
  filterEl.addEventListener('click', e => {
    if (e.target.tagName !== 'BUTTON') return;
    filterEl.querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b === e.target);
      b.setAttribute('aria-pressed', b === e.target);
    });
    state.category = e.target.dataset.cat;
    render();
  });
  searchEl.addEventListener('input', () => { state.q = searchEl.value.trim().toLowerCase(); render(); });

  function render() {
    const rows = items.filter(i =>
      (!state.category || i.category === state.category) &&
      (!state.q || i.title.toLowerCase().includes(state.q)));
    listEl.innerHTML = rows.length ? rows.map(i => `
      <a class="dl-row" href="${esc(i.url)}" target="_blank" rel="noopener">
        <span class="dl-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/></svg></span>
        <span class="dl-text"><strong>${esc(i.title)}</strong><span class="tag">${esc(i.category)}</span></span>
        <span class="dl-action">ดาวน์โหลด
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
        </span>
      </a>`).join('') : '<p class="status">ไม่พบเอกสาร</p>';
  }
  render();
}
