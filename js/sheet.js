// Hình học phiếu trả lời (đơn vị mm, khổ A4 210x297).
// File này dùng chung cho bước tạo phiếu và bước chấm (OpenCV) để toạ độ ô tròn luôn khớp nhau.
const SHEET = {
  W: 210, H: 297,
  anchor: { size: 8, centers: [[15, 15], [195, 15], [15, 282], [195, 282]] }, // TL, TR, BL, BR
  bubbleR: 1.8,   // bán kính ô tròn (đã thu còn 75% so với 2.4)
  sbd:  { y0: 84, dx: 7, dy: 5.2, cols: 6, label: 'Số báo danh' },
  made: { y0: 84, dx: 7, dy: 5.2, cols: 3, label: 'Mã đề' },
  sign: { x0: 22, x1: 68, y0: 42 },        // khung ký tên giám thị (bên trái)
  region: { x0: 74, x1: 188 },             // vùng bên phải khung ký: họ tên, SBD, mã đề, điểm
  score: { w: 24 },                        // khung điểm bằng số
  ans:  { perCol: 10, rowDy: 10, maxColW: 56, firstBubbleDx: 9.3, bubbleDx: 6, contentW: 31, letters: ['A', 'B', 'C', 'D'] }
};

// Bố cục tự căn giữa: SBD, Mã đề, Điểm nằm giữa vùng bên phải; cột đáp án chia đều theo chiều ngang trang
// và căn giữa theo chiều dọc, tuỳ theo số câu
function sheetLayout(nQ) {
  const a = SHEET.ans, R = SHEET.region, cols = Math.ceil(nQ / a.perCol), rows = Math.min(nQ, a.perCol);
  const colW = Math.min(a.maxColW, 170 / cols);                 // vùng ngang dùng được: x từ 20 đến 190
  const startX = SHEET.W / 2 - (colW * cols) / 2;
  const gap = 12, sbdV = (SHEET.sbd.cols - 1) * SHEET.sbd.dx + 6, madeV = (SHEET.made.cols - 1) * SHEET.made.dx + 6;
  const start = (R.x0 + R.x1) / 2 - (sbdV + gap + madeV + gap + SHEET.score.w) / 2;
  const H = 21 + (rows - 1) * a.rowDy + 5.5, top = 137, bottom = 272;  // 21mm phía trên hàng 1: tiêu đề + dòng chữ A B C D
  return {
    cols, colW, sbdX0: start + 3, madeX0: start + sbdV + gap + 3, scoreX: start + sbdV + gap + madeV + gap,
    colX: (c) => startX + c * colW + (colW - a.contentW) / 2,
    y0: top + (bottom - top - H) / 2 + 21                         // y của hàng câu đầu tiên
  };
}

// Toạ độ tâm các ô tròn (mm): dùng để vẽ phiếu và để đo mật độ pixel đen khi chấm
function sheetGeometry(nQ) {
  const L = sheetLayout(nQ), a = SHEET.ans;
  const grid = (b, x0) => Array.from({ length: b.cols }, (_, c) =>
    Array.from({ length: 10 }, (_, d) => [x0 + c * b.dx, b.y0 + d * b.dy]));
  const answers = Array.from({ length: nQ }, (_, i) => {
    const col = Math.floor(i / a.perCol), row = i % a.perCol, x = L.colX(col), y = L.y0 + row * a.rowDy;
    return { q: i + 1, numX: x, y, bubbles: a.letters.map((_, k) => [x + a.firstBubbleDx + k * a.bubbleDx, y]) };
  });
  return { sbd: grid(SHEET.sbd, L.sbdX0), made: grid(SHEET.made, L.madeX0), answers };
}

// Sinh phiếu dưới dạng chuỗi SVG. opt = { title, org1, org2 } (cơ quan chủ quản, tên trường/tổ chức)
function buildSheetSVG(nQ, opt) {
  if (typeof opt === 'string') opt = { title: opt };
  opt = opt || {};
  const g = sheetGeometry(nQ), L = sheetLayout(nQ), a = SHEET.ans, r = SHEET.bubbleR, s = SHEET.anchor.size, mid = SHEET.W / 2;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const txt = (x, y, t, size, extra) => `<text x="${x}" y="${y}" font-size="${size}" ${extra || ''}>${esc(t)}</text>`;
  const line = (x1, x2, y, dash) => `<line x1="${x1}" x2="${x2}" y1="${y}" y2="${y}" stroke="#000" stroke-width=".25"${dash ? ' stroke-dasharray=".25 1.1"' : ''}/>`;
  const R = SHEET.region, sg = SHEET.sign, sbdBottom = SHEET.sbd.y0 + 9 * SHEET.sbd.dy + 5; // đáy khung SBD / Mã đề / khung ký tên
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SHEET.W} ${SHEET.H}" width="${SHEET.W}mm" height="${SHEET.H}mm" font-family="Arial,sans-serif">`,
    `<rect width="${SHEET.W}" height="${SHEET.H}" fill="#fff"/>`];
  SHEET.anchor.centers.forEach(([x, y]) => o.push(`<rect x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" fill="#000"/>`));

  // Đầu trang: góc trái 2 dòng cơ quan, góc phải Quốc hiệu và Tiêu ngữ
  o.push(txt(62, 21, opt.org1 || '', 3, 'text-anchor="middle"'), txt(62, 26, opt.org2 || '', 3, 'text-anchor="middle" font-weight="bold"'), line(47, 77, 27.4));
  o.push(txt(148, 21, 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 3, 'text-anchor="middle" font-weight="bold"'),
    txt(148, 26, 'Độc lập - Tự do - Hạnh phúc', 3.1, 'text-anchor="middle" font-weight="bold"'), line(126, 170, 27.4));
  o.push(txt(mid, 37, opt.title || 'PHIẾU TRẢ LỜI TRẮC NGHIỆM', 6.5, 'text-anchor="middle" font-weight="bold"'));

  // Họ và tên, Lớp + Ngày thi, Môn thi (bên phải khung ký tên)
  const field = (y, label, w, x1, x2) => o.push(txt(x1, y, label, 3.4), line(x1 + w, x2, y + 0.6, true));
  field(47, 'Họ và tên:', 19, R.x0, R.x1);
  field(54, 'Lớp:', 9, R.x0, 126); field(54, 'Ngày thi:', 16, 131, R.x1);
  field(61, 'Môn thi:', 16, R.x0, R.x1);
  o.push(txt(R.x0, 65.3, 'Tô kín ô tròn bằng bút chì đen hoặc bút bi đậm. Không gạch xoá.', 2.6, 'fill="#333"'));

  // Khung ký tên giám thị 1 và 2: từ dòng Họ và tên đến hết hàng số 9 của SBD
  const my = (sg.y0 + sbdBottom) / 2;
  o.push(`<rect x="${sg.x0}" y="${sg.y0}" width="${sg.x1 - sg.x0}" height="${sbdBottom - sg.y0}" fill="none" stroke="#000" stroke-width=".35"/>`, line(sg.x0, sg.x1, my));
  [['Giám thị 1', sg.y0], ['Giám thị 2', my]].forEach(([t, y]) => o.push(
    txt((sg.x0 + sg.x1) / 2, y + 5.5, t, 3.2, 'text-anchor="middle" font-weight="bold"'),
    txt((sg.x0 + sg.x1) / 2, y + 9.5, '(Ký, ghi rõ họ tên)', 2.5, 'text-anchor="middle" font-style="italic" fill="#333"')));

  // Khối SBD, Mã đề (ô viết số phía trên, ô tròn 0-9 phía dưới) và khung Điểm bằng số
  [[SHEET.sbd, g.sbd, L.sbdX0], [SHEET.made, g.made, L.madeX0]].forEach(([b, cols, x0]) => {
    o.push(txt(x0 + ((b.cols - 1) * b.dx) / 2, b.y0 - 12, b.label, 3.2, 'text-anchor="middle" font-weight="bold"'));
    o.push(`<rect x="${x0 - 6}" y="${b.y0 - 16}" width="${(b.cols - 1) * b.dx + 12}" height="${sbdBottom - b.y0 + 16}" fill="none" stroke="#000" stroke-width=".35"/>`); // khung viền
    cols.forEach((col, c) => {
      o.push(`<rect x="${x0 + c * b.dx - 3}" y="${b.y0 - 9}" width="6" height="6" fill="none" stroke="#000" stroke-width=".3"/>`);
      col.forEach(([x, y], d) => o.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#000" stroke-width=".3"/>`, txt(x, y + 0.75, d, 1.95, 'text-anchor="middle" fill="#444"')));
    });
  });
  o.push(txt(L.scoreX + SHEET.score.w / 2, SHEET.sbd.y0 - 12, 'Điểm bằng số', 3, 'text-anchor="middle" font-weight="bold"'),
    `<rect x="${L.scoreX}" y="${SHEET.sbd.y0 - 9}" width="${SHEET.score.w}" height="20" fill="none" stroke="#000" stroke-width=".35"/>`);

  // Khối đáp án
  o.push(txt(mid, L.y0 - 16, `Phần trả lời (${nQ} câu)`, 6.4, 'text-anchor="middle" font-weight="bold"'));
  for (let c = 0; c < L.cols; c++) {
    const n = Math.min(a.perCol, nQ - c * a.perCol); // số câu trong nhóm: khung viền ôm sát từng nhóm
    o.push(`<rect x="${L.colX(c)}" y="${L.y0 - 9.5}" width="${a.contentW}" height="${9.5 + (n - 1) * a.rowDy + 5.5}" fill="none" stroke="#000" stroke-width=".35"/>`);
  }
  for (let c = 0; c < L.cols; c++) a.letters.forEach((Lt, k) => o.push(txt(L.colX(c) + a.firstBubbleDx + k * a.bubbleDx, L.y0 - 5.5, Lt, 3, 'text-anchor="middle" font-weight="bold"')));
  g.answers.forEach((q) => {
    o.push(txt(q.numX + 5.3, q.y + 1.2, q.q, 3.4, 'text-anchor="end"'));
    q.bubbles.forEach(([x, y]) => o.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#000" stroke-width=".3"/>`));
  });
  o.push(txt(mid, 291, 'Giữ phiếu phẳng, đủ 4 ô vuông đen ở 4 góc khi chụp.', 2.6, 'text-anchor="middle" fill="#555"'), '</svg>');
  return o.join('');
}
