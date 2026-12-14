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
  exams.push({ id: Store.uid(), name, nQ, scale, step: +$('#fStep').value, keys: {} });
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
    <p class="text-sm text-slate-600 mb-2">${e.nQ} câu, mỗi câu đúng được ${(e.scale / e.nQ).toFixed(3)} điểm.</p>
    <div class="grid grid-cols-2 gap-2 mb-3">
      <label class="block text-sm">Thang điểm<input id="eScale" type="number" min="1" value="${e.scale}" class="field mt-1"></label>
      <label class="block text-sm">Làm tròn theo bước<select id="eStep" class="field mt-1">${[0.01, 0.05, 0.1, 0.25, 0.5].map((v) => `<option ${(e.step || 0.01) === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    </div>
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
    r.innerHTML = `<div class="min-w-0"><b>Mã ${c}</b><div class="text-xs text-slate-600 break-all">${e.keys[c]}</div></div><div class="flex gap-3 ml-3 shrink-0"><button data-a="edit" class="text-sm underline">Sửa</button><button data-a="del" class="text-sm text-red-700 underline">Xoá</button></div>`;
    // "Sửa": nạp đáp án của mã đề vào bảng nhập phía trên rồi lưu lại là xong
    r.querySelector('[data-a=edit]').onclick = () => { $('#kCode').value = c; $('#kPaste').value = e.keys[c]; key = e.keys[c].split(''); drawGrid(); $('#kCode').scrollIntoView({ behavior: 'smooth' }); };
    r.querySelector('[data-a=del]').onclick = () => { delete e.keys[c]; Store.saveExams(exams); renderDetail(); };
    $('#kList').appendChild(r);
  });
  $('#scanBtn').onclick = () => codes.length ? Scanner.open(e) : alert('Hãy nhập đáp án cho ít nhất một mã đề trước khi chấm.');
  $('#eScale').onchange = () => { const v = +$('#eScale').value; if (v > 0) { e.scale = v; Store.saveExams(exams); } };
  $('#eStep').onchange = () => { e.step = +$('#eStep').value; Store.saveExams(exams); };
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
const stExamId = () => $('#stExam').value || (exams.length === 1 ? exams[0].id : '');
// Danh sách bài đã chấm sau khi lọc theo kỳ thi và ô tìm kiếm (dùng chung cho hiển thị và xuất file)
const nm = (r) => r.name || Store.roster()[r.sbd] || '';
function filteredResults() {
  const q = $('#stSearch').value.trim().toLowerCase(), id = $('#stExam').value;
  return Store.results().filter((r) => (!id || r.examId === id) && (!q || [r.sbd, nm(r), r.made, r.examName].join(' ').toLowerCase().includes(q)));
}
// Thống kê câu sai nhiều: so chuỗi đáp án của từng bài với đáp án hiện hành của mã đề
function renderWrong(rs) {
  const box = $('#wrongList'), ex = exams.find((e) => e.id === stExamId());
  if (!ex) { box.textContent = 'Chọn một kỳ thi để xem thống kê câu sai.'; return; }
  const list = rs.filter((r) => r.examId === ex.id && r.ans && ex.keys[r.made]);
  if (!list.length) { box.textContent = 'Chưa có dữ liệu.'; return; }
  const wrong = Array(ex.nQ).fill(0);
  list.forEach((r) => { const k = ex.keys[r.made]; for (let i = 0; i < ex.nQ; i++) if (r.ans[i] !== k[i]) wrong[i]++; });
  const top = wrong.map((n, i) => [i + 1, n]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 10);
  box.innerHTML = top.map(([q, n]) => `<div class="flex justify-between"><span>Câu ${q}</span><span>${n}/${list.length} bài sai (${Math.round(n * 100 / list.length)}%)</span></div>`).join('') || 'Chưa có câu nào bị sai.';
}
function renderStats() {
  const sel = $('#stExam'), keep = sel.value;
  sel.innerHTML = '<option value="">Tất cả kỳ thi</option>' + exams.map((e) => `<option value="${e.id}">${esc(e.name)}</option>`).join('');
  sel.value = exams.some((e) => e.id === keep) ? keep : '';
  const rs = filteredResults(), box = $('#resultList'), sc = rs.map((r) => r.score);
  $('#statsSummary').textContent = rs.length ? `${rs.length} bài, trung bình ${(sc.reduce((a, b) => a + b, 0) / rs.length).toFixed(2)}, cao nhất ${Math.max(...sc)}, thấp nhất ${Math.min(...sc)}` : '';
  renderWrong(rs);
  const nr = Object.keys(Store.roster()).length;
  $('#rosterInfo').textContent = nr ? `Đã nạp ${nr} học sinh.` : 'Chưa có danh sách lớp.';
  box.innerHTML = rs.length ? '' : '<p class="text-slate-600">Không có bài nào. Kết quả chấm bằng camera sẽ hiện ở đây.</p>';
  rs.slice().reverse().forEach((r) => {
    const d = document.createElement('div');
    d.className = 'p-3 bg-white rounded-lg border border-slate-300 flex items-center gap-3';
    d.innerHTML = `${r.img ? `<img src="${r.img}" class="w-12 h-16 object-cover rounded">` : ''}
      <div class="flex-1 min-w-0"><b>SBD ${esc(r.sbd)}</b>${nm(r) ? ' · ' + esc(nm(r)) : ''}, mã đề ${esc(r.made)}<div class="text-xs text-slate-600 truncate">${esc(r.examName)}, ${r.correct} đúng, ${r.wrong} sai${r.edited ? ', đã sửa tay' : ''}</div>
      <div class="text-sm mt-1"><button data-a="edit" data-id="${r.id}" class="underline mr-3">Sửa điểm</button><button data-a="del" data-id="${r.id}" class="underline text-red-700">Xoá</button></div></div>
      <div class="text-xl font-bold text-teal-700">${r.score}</div>`;
    box.appendChild(d);
  });
}
// Sửa điểm thủ công / xoá một bài ngay trong danh sách
$('#resultList').onclick = (ev) => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const all = Store.results(), r = all.find((x) => x.id === b.dataset.id); if (!r) return;
  if (b.dataset.a === 'edit') {
    const v = parseFloat(String(prompt(`Điểm mới cho SBD ${r.sbd} (hiện tại ${r.score}):`, r.score) ?? '').replace(',', '.'));
    if (isNaN(v)) return;
    r.score = v; r.edited = true;
  } else {
    if (!confirm('Xoá bài này khỏi lịch sử?')) return;
    all.splice(all.indexOf(r), 1);
  }
  Store.saveResults(all); renderStats();
};
$('#stExam').onchange = renderStats; $('#stSearch').oninput = renderStats;

const exportRows = () => [['Kỳ thi', 'SBD', 'Họ tên', 'Mã đề', 'Điểm', 'Số câu đúng', 'Số câu sai', 'Thời gian chấm', 'Sửa tay']]
  .concat(filteredResults().map((r) => [r.examName, r.sbd, nm(r), r.made, r.score, r.correct, r.wrong, new Date(r.time).toLocaleString('vi-VN'), r.edited ? 'x' : '']));
$('#btnCsv').onclick = () => {
  const rows = exportRows(); if (rows.length < 2) return alert('Chưa có dữ liệu để xuất.');
  const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  download('bang-diem.csv', '\ufeff' + rows.map((r) => r.map(q).join(',')).join('\r\n'), 'text/csv;charset=utf-8'); // BOM để Excel đọc đúng tiếng Việt
};
// Xuất .xlsx: thư viện SheetJS tự host (js/xlsx.min.js), chỉ tải khi bấm nút lần đầu
$('#btnXlsx').onclick = async () => {
  const rows = exportRows(); if (rows.length < 2) return alert('Chưa có dữ liệu để xuất.');
  try {
    await new Promise((ok, fail) => {
      if (window.XLSX) return ok();
      const s = document.createElement('script'); s.src = 'js/xlsx.min.js'; s.onload = ok; s.onerror = () => fail(new Error('Không tải được thư viện xuất Excel.'));
      document.head.appendChild(s);
    });
    const ws = XLSX.utils.aoa_to_sheet(rows), wb = XLSX.utils.book_new();
    ws['!cols'] = [24, 12, 22, 8, 8, 12, 10, 20, 8].map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, 'Bảng điểm'); XLSX.writeFile(wb, 'bang-diem.xlsx');
  } catch (e) { alert(e.message); }
};
$('#btnClear').onclick = () => { if (confirm('Xoá toàn bộ lịch sử chấm bài?')) { Store.saveResults([]); renderStats(); } };

// ---------- Tiện ích ----------
function esc(t) { return String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- Sao lưu, danh sách lớp, trạng thái offline ----------
$('#btnBackup').onclick = () => download(`sao-luu-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ v: 1, exams, results: Store.results(), roster: Store.roster() }), 'application/json');
$('#fileRestore').onchange = async (ev) => {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d.exams) || !Array.isArray(d.results)) throw new Error('bad');
    if (!confirm(`Khôi phục ${d.exams.length} kỳ thi và ${d.results.length} bài chấm? Dữ liệu hiện tại sẽ bị thay thế.`)) return;
    exams = d.exams; Store.saveExams(exams); Store.saveResults(d.results); Store.saveRoster(d.roster || {}); openId = null; renderStats();
  } catch (e) { alert('File sao lưu không hợp lệ.'); }
};
$('#fileRoster').onchange = async (ev) => {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  const roster = {}, clean = (t) => (t || '').trim().replace(/^"|"$/g, '');
  (await f.text()).replace(/^\ufeff/, '').split(/\r?\n/).forEach((line) => {   // mỗi dòng: SBD, Họ tên (phân cách , ; hoặc tab)
    const [id, ...rest] = line.split(/[,;\t]/), sbd = clean(id);
    if (/^\d+$/.test(sbd) && rest.length) roster[sbd.padStart(6, '0')] = clean(rest.join(' '));
  });
  Store.saveRoster(roster); renderStats();
};
// Tải sẵn OpenCV và thư viện Excel vào bộ nhớ đệm để dùng khi không có mạng
async function renderOffline() {
  const box = $('#offlineBox'), ready = window.caches && await caches.match('js/opencv.js');
  box.innerHTML = ready ? 'Đã tải sẵn OpenCV: có thể chấm bài khi không có mạng.' : '<button id="btnPre" class="btn btn-alt w-full">Tải sẵn để dùng offline (khoảng 11 MB)</button>';
  if (!ready) $('#btnPre').onclick = async () => {
    $('#btnPre').textContent = 'Đang tải...';
    try { await Promise.all(['js/opencv.js', 'js/xlsx.min.js'].map((u) => fetch(u))); } catch (e) {}
    renderOffline();
  };
}
renderOffline();
showTab('exams');
// Service worker chỉ hoạt động trên https hoặc localhost, không chạy khi mở file trực tiếp
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  try { navigator.serviceWorker.register('service-worker.js').catch(() => {}); } catch (e) {}
}
