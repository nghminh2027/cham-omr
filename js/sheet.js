// Hình học phiếu trả lời (đơn vị mm, khổ A4 210x297).
// File này dùng chung cho bước tạo phiếu và bước chấm (OpenCV) để toạ độ ô tròn luôn khớp nhau.
const SHEET = {
  W: 210, H: 297,
  anchor: { size: 8, centers: [[15, 15], [195, 15], [15, 282], [195, 282]] }, // TL, TR, BL, BR
  bubbleR: 2.4,
  sbd:  { y0: 64, dx: 7, dy: 5.2, cols: 6, label: 'Số báo danh' },
  made: { y0: 64, dx: 7, dy: 5.2, cols: 3, label: 'Mã đề' },
  ans:  { perCol: 10, rowDy: 10, maxColW: 56, firstBubbleDx: 11, bubbleDx: 6.5, contentW: 33, letters: ['A', 'B', 'C', 'D'] }
};

// Bố cục tự căn giữa: khối SBD + Mã đề nằm giữa trang, các cột đáp án chia đều theo chiều ngang
// và khối đáp án căn giữa theo chiều dọc, tuỳ theo số câu
function sheetLayout(nQ) {
  const a = SHEET.ans, cols = Math.ceil(nQ / a.perCol), rows = Math.min(nQ, a.perCol);
  const colW = Math.min(a.maxColW, 170 / cols);                 // vùng ngang dùng được: x từ 20 đến 190
  const startX = SHEET.W / 2 - (colW * cols) / 2;
  const gap = 30, sbdW = (SHEET.sbd.cols - 1) * SHEET.sbd.dx, madeW = (SHEET.made.cols - 1) * SHEET.made.dx;
  const sbdX0 = SHEET.W / 2 - (sbdW + gap + madeW) / 2;
  const H = 15 + (rows - 1) * a.rowDy, top = 122, bottom = 272;  // 15mm = tiêu đề + dòng chữ A B C D
  return {
    cols, colW, sbdX0, madeX0: sbdX0 + sbdW + gap,
    colX: (c) => startX + c * colW + (colW - a.contentW) / 2,
    y0: top + (bottom - top - H) / 2 + 15                         // y của hàng câu đầu tiên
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

// Sinh phiếu dưới dạng chuỗi SVG (in sắc nét ở mọi độ phân giải)
function buildSheetSVG(nQ, title) {
  const g = sheetGeometry(nQ), L = sheetLayout(nQ), a = SHEET.ans, r = SHEET.bubbleR, s = SHEET.anchor.size, mid = SHEET.W / 2;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SHEET.W} ${SHEET.H}" width="${SHEET.W}mm" height="${SHEET.H}mm" font-family="Arial,sans-serif">`,
    `<rect width="${SHEET.W}" height="${SHEET.H}" fill="#fff"/>`];
  SHEET.anchor.centers.forEach(([x, y]) => o.push(`<rect x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" fill="#000"/>`));
  o.push(`<text x="${mid}" y="23" text-anchor="middle" font-size="7" font-weight="bold">${esc(title || 'PHIẾU TRẢ LỜI TRẮC NGHIỆM')}</text>`);
  o.push(`<text x="${mid}" y="33" text-anchor="middle" font-size="3.6">Họ và tên: ......................................................................</text>`);
  o.push(`<text x="${mid}" y="41" text-anchor="middle" font-size="3.6">Lớp: ..................................   Ngày thi: ....../....../..........</text>`);
  o.push(`<text x="${mid}" y="47" text-anchor="middle" font-size="2.8" fill="#333">Dùng bút chì đen hoặc bút bi đậm, tô kín ô tròn. Không gạch xoá, không làm bẩn phiếu.</text>`);
  [[SHEET.sbd, g.sbd, L.sbdX0], [SHEET.made, g.made, L.madeX0]].forEach(([b, cols, x0]) => {
    o.push(`<text x="${x0 + ((b.cols - 1) * b.dx) / 2}" y="${b.y0 - 12}" text-anchor="middle" font-size="3.2" font-weight="bold">${b.label}</text>`);
    cols.forEach((col, c) => {
      o.push(`<rect x="${x0 + c * b.dx - 3}" y="${b.y0 - 9}" width="6" height="6" fill="none" stroke="#000" stroke-width=".3"/>`);
      col.forEach(([x, y], d) => o.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#000" stroke-width=".3"/><text x="${x}" y="${y + 1}" font-size="2.6" text-anchor="middle" fill="#444">${d}</text>`));
    });
  });
  o.push(`<text x="${mid}" y="${L.y0 - 12}" text-anchor="middle" font-size="3.2" font-weight="bold">Phần trả lời (${nQ} câu)</text>`);
  for (let c = 0; c < L.cols; c++) {
    a.letters.forEach((Lt, k) => o.push(`<text x="${L.colX(c) + a.firstBubbleDx + k * a.bubbleDx}" y="${L.y0 - 5.5}" font-size="3" text-anchor="middle" font-weight="bold">${Lt}</text>`));
  }
  g.answers.forEach((q) => {
    o.push(`<text x="${q.numX + 6}" y="${q.y + 1.2}" font-size="3.4" text-anchor="end">${q.q}</text>`);
    q.bubbles.forEach(([x, y]) => o.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#000" stroke-width=".3"/>`));
  });
  o.push(`<text x="${mid}" y="291" font-size="2.6" text-anchor="middle" fill="#555">Giữ phiếu phẳng, đủ 4 ô vuông đen ở 4 góc khi chụp.</text></svg>`);
  return o.join('');
}
