// Logic giao diện: Kỳ thi, Tạo phiếu, Thống kê
const $ = (s) => document.querySelector(s);
const TITLES = { exams: 'Kỳ thi', sheet: 'Tạo phiếu', stats: 'Thống kê' };
let exams = Store.exams();
let openId = null; // kỳ thi đang xem chi tiết

// ---------- Điều hướng ----------
function showTab(name) {
  ['exams', 'sheet', 'stats'].forEach((t) => $('#tab-' + t).classList.toggle('hidden', t !== name));
  document.querySelectorAll('nav [data-tab]').forEach((b) => b.classList.toggle('tab-on', b.dataset.tab === name));
  $('#title').textContent = TITLES[name];
  if (name === 'exams') renderExams();
  if (name === 'sheet') renderPreview();
  if (name === 'stats') renderStats();
}
document.querySelectorAll('nav [data-tab]').forEach((b) => b.onclick = () => showTab(b.dataset.tab));

// ---------- Tab 1: Kỳ thi ----------
function renderExams() {
  const box = $('#examList'), detail = $('#examDetail');
  detail.classList.toggle('hidden', !openId);
  box.classList.toggle('hidden', !!openId);
  $('#newExam').classList.toggle('hidden', !!openId);
  if (openId) return renderDetail();
  box.innerHTML = exams.length ? '' : '<p class="text-slate-600">Chưa có kỳ thi nào. Bấm "Tạo kỳ thi mới" để bắt đầu.</p>';
  exams.forEach((e) => {
    const d = document.createElement('button');
    d.className = 'w-full text-left p-4 bg-white rounded-xl border border-slate-300';
    d.innerHTML = `<div class="font-bold">${esc(e.name)}</div><div class="text-sm text-slate-600">${e.nQ} câu, thang ${e.scale}, ${Object.keys(e.keys).length} mã đề</div>`;
    d.onclick = () => { openId = e.id; renderExams(); };
    box.appendChild(d);
  });
}
$('#newExam').onclick = () => $('#examForm').classList.remove('hidden');
$('#cancelExam').onclick = () => $('#examForm').classList.add('hidden');
$('#saveExam').onclick = () => {
  const name = $('#fName').value.trim(), nQ = +$('#fN').value, scale = +$('#fScale').value;
  if (!name) return alert('Hãy nhập tên bài kiểm tra.');
  if (!(nQ >= 1 && nQ <= 50)) return alert('Số câu phải từ 1 đến 50.');
  if (!(scale > 0)) return alert('Thang điểm phải lớn hơn 0.');
  exams.push({ id: Store.uid(), name, nQ, scale, keys: {} });
  Store.saveExams(exams);
  $('#examForm').classList.add('hidden'); $('#fName').value = '';
  renderExams();
};

function renderDetail() {
  const e = exams.find((x) => x.id === openId), box = $('#examDetail');
  const codes = Object.keys(e.keys).sort();
  box.innerHTML = `
    <button id="back" class="text-sm underline mb-2">‹ Danh sách kỳ thi</button>
    <h2 class="text-lg font-bold">${esc(e.name)}</h2>
    <p class="text-sm text-slate-600 mb-3">${e.nQ} câu, thang ${e.scale}. Mỗi câu đúng được ${(e.scale / e.nQ).toFixed(3)} điểm.</p>
    <button id="scanBtn" class="btn w-full mb-3" style="background:#0f766e">Chấm bài bằng camera</button>
    <div class="p-4 bg-white rounded-xl border border-slate-300 space-y-3">
      <label class="block text-sm">Mã đề (3 chữ số)<input id="kCode" class="field mt-1" inputmode="numeric" maxlength="3" placeholder="001"></label>
      <label class="block text-sm">Dán chuỗi đáp án (VD: ABCDABCD...)<input id="kPaste" class="field mt-1 uppercase" placeholder="ABCD..."></label>
      <div id="kGrid" class="grid grid-cols-1 gap-1 max-h-72 overflow-y-auto"></div>
      <button id="kSave" class="btn w-full">Lưu đáp án mã đề này</button>
    </div>
    <h3 class="font-bold mt-4 mb-2">Các mã đề đã lưu</h3>
    <div id="kList" class="space-y-2">${codes.length ? '' : '<p class="text-sm text-slate-600">Chưa có mã đề nào.</p>'}</div>
    <button id="delExam" class="btn btn-danger w-full mt-4">Xoá kỳ thi này</button>`;
  let key = Array(e.nQ).fill('');
  const grid = $('#kGrid');
  const drawGrid = () => {
    grid.innerHTML = '';
    key.forEach((v, i) => {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-2';
      row.innerHTML = `<span class="w-8 text-right text-sm">${i + 1}</span>` +
        ['A', 'B', 'C', 'D'].map((L) => `<button class="opt ${v === L ? 'on' : ''}" data-i="${i}" data-l="${L}">${L}</button>`).join('');
      grid.appendChild(row);
    });
  };
  grid.onclick = (ev) => {
    const b = ev.target.closest('.opt'); if (!b) return;
    const i = +b.dataset.i; key[i] = key[i] === b.dataset.l ? '' : b.dataset.l; // bấm lại để bỏ chọn
    drawGrid();
  };
  $('#kPaste').oninput = (ev) => {
    const s = ev.target.value.toUpperCase().replace(/[^ABCD]/g, '');
    key = Array.from({ length: e.nQ }, (_, i) => s[i] || '');
    drawGrid();
  };
  drawGrid();
  $('#kSave').onclick = () => {
    const code = $('#kCode').value.trim();
    if (!/^\d{3}$/.test(code)) return alert('Mã đề phải gồm đúng 3 chữ số, ví dụ 001.');
    const missing = key.map((v, i) => v ? 0 : i + 1).filter(Boolean);
    if (missing.length) return alert('Còn thiếu đáp án câu: ' + missing.slice(0, 10).join(', ') + (missing.length > 10 ? '...' : ''));
    e.keys[code] = key.join('');
    Store.saveExams(exams); renderDetail();
  };
  codes.forEach((c) => {
    const r = document.createElement('div');
    r.className = 'flex items-center justify-between p-3 bg-white rounded-lg border border-slate-300';
    r.innerHTML = `<div><b>Mã ${c}</b><div class="text-xs text-slate-600 break-all">${e.keys[c]}</div></div><button class="text-sm text-red-700 underline ml-3">Xoá</button>`;
    r.querySelector('button').onclick = () => { delete e.keys[c]; Store.saveExams(exams); renderDetail(); };
    $('#kList').appendChild(r);
  });
  $('#scanBtn').onclick = () => codes.length ? Scanner.open(e) : alert('Hãy nhập đáp án cho ít nhất một mã đề trước khi chấm.');
  $('#back').onclick = () => { openId = null; renderExams(); };
  $('#delExam').onclick = () => {
    if (!confirm('Xoá kỳ thi này và toàn bộ đáp án?')) return;
    exams = exams.filter((x) => x.id !== e.id); Store.saveExams(exams); openId = null; renderExams();
  };
}

// ---------- Tab 2: Tạo phiếu ----------
const sheetN = () => Math.min(50, Math.max(1, +$('#sN').value || 40));
function renderPreview() { $('#preview').innerHTML = buildSheetSVG(sheetN(), sheetOpts()).replace(/width="210mm" height="297mm"/, 'style="width:100%;height:auto"'); }
document.querySelectorAll('[data-n]').forEach((b) => b.onclick = () => { $('#sN').value = b.dataset.n; renderPreview(); });
// Nội dung đầu phiếu được nhớ lại cho lần sau
const SHEET_DEFAULT = { title: 'PHIẾU TRẢ LỜI TRẮC NGHIỆM', org1: 'SỞ GIÁO DỤC VÀ ĐÀO TẠO', org2: 'TRƯỜNG ...............' };
function sheetOpts() { return { title: $('#sTitle').value, org1: $('#sOrg1').value, org2: $('#sOrg2').value }; }
(() => { const o = Store.read('omr.sheetOpts', SHEET_DEFAULT); $('#sTitle').value = o.title; $('#sOrg1').value = o.org1; $('#sOrg2').value = o.org2; })();
$('#sN').oninput = renderPreview;
$('#sTitle').oninput = $('#sOrg1').oninput = $('#sOrg2').oninput = () => { Store.write('omr.sheetOpts', sheetOpts()); renderPreview(); };
$('#btnPrint').onclick = () => { $('#printArea').innerHTML = buildSheetSVG(sheetN(), sheetOpts()); window.print(); };
$('#btnSvg').onclick = () => download(`phieu-${sheetN()}-cau.svg`, buildSheetSVG(sheetN(), sheetOpts()), 'image/svg+xml');

// ---------- Tab 3: Thống kê ----------
function renderStats() {
  const rs = Store.results(), box = $('#resultList');
  $('#statsSummary').textContent = rs.length
    ? `${rs.length} bài đã chấm, điểm trung bình ${(rs.reduce((s, r) => s + r.score, 0) / rs.length).toFixed(2)}`
    : '';
  box.innerHTML = rs.length ? '' : '<p class="text-slate-600">Chưa có bài nào được chấm. Kết quả chấm bằng camera sẽ hiện ở đây.</p>';
  rs.slice().reverse().forEach((r) => {
    const d = document.createElement('div');
    d.className = 'p-3 bg-white rounded-lg border border-slate-300 flex items-center';
    d.innerHTML = `${r.img ? `<img src="${r.img}" class="w-12 h-16 object-cover rounded mr-3">` : ''}<div class="flex-1"><b>SBD ${esc(r.sbd)}</b>, mã đề ${esc(r.made)}<div class="text-xs text-slate-600">${esc(r.examName)}, ${r.correct} đúng, ${r.wrong} sai</div></div><div class="text-xl font-bold text-teal-700">${r.score}</div>`;
    box.appendChild(d);
  });
}
$('#btnCsv').onclick = () => {
  const rs = Store.results();
  if (!rs.length) return alert('Chưa có dữ liệu để xuất.');
  const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const rows = [['Kỳ thi', 'SBD', 'Mã đề', 'Điểm', 'Số câu đúng', 'Số câu sai', 'Thời gian chấm']]
    .concat(rs.map((r) => [r.examName, r.sbd, r.made, r.score, r.correct, r.wrong, new Date(r.time).toLocaleString('vi-VN')]));
  // BOM giúp Excel hiển thị đúng tiếng Việt
  download('bang-diem.csv', '\ufeff' + rows.map((r) => r.map(q).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
};
$('#btnClear').onclick = () => { if (confirm('Xoá toàn bộ lịch sử chấm bài?')) { Store.saveResults([]); renderStats(); } };

// ---------- Tiện ích ----------
function esc(t) { return String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

showTab('exams');
// Service worker chỉ hoạt động trên https hoặc localhost, không chạy khi mở file trực tiếp
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  try { navigator.serviceWorker.register('service-worker.js').catch(() => {}); } catch (e) {}
}
