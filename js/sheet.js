// Hình học phiếu trả lời (đơn vị mm, khổ A4 210x297).
// File này dùng chung cho bước tạo phiếu và bước chấm (OpenCV) để toạ độ ô tô luôn khớp nhau.
const SHEET = {
  W: 210, H: 297,
  anchor: { size: 8, centers: [[15, 15], [195, 15], [15, 282], [195, 282]] }, // TL, TR, BL, BR
  bubbleR: 2.4,
  sbd:  { x0: 24, y0: 62, dx: 7, dy: 5.2, cols: 6, label: 'Số báo danh' },
  made: { x0: 92, y0: 62, dx: 7, dy: 5.2, cols: 3, label: 'Mã đề' },
  ans:  { x0: 20, y0: 142, colW: 34, rowDy: 9, perCol: 10, firstBubbleDx: 11, bubbleDx: 6.5, letters: ['A', 'B', 'C', 'D'] }
};

// Toạ độ tâm các ô tròn: dùng để vẽ phiếu và (bước 3) để đo mật độ pixel đen
function sheetGeometry(nQ) {
  const grid = (b) => Array.from({ length: b.cols }, (_, c) =>
    Array.from({ length: 10 }, (_, d) => [b.x0 + c * b.dx, b.y0 + d * b.dy]));
  const a = SHEET.ans;
  const answers = Array.from({ length: nQ }, (_, i) => {
    const col = Math.floor(i / a.perCol), row = i % a.perCol;
    const y = a.y0 + row * a.rowDy, x = a.x0 + col * a.colW;
    return { q: i + 1, numX: x, y, bubbles: a.letters.map((_, k) => [x + a.firstBubbleDx + k * a.bubbleDx, y]) };
  });
  return { sbd: grid(SHEET.sbd), made: grid(SHEET.made), answers };
}

// Sinh phiếu dưới dạng chuỗi SVG (in sắc nét ở mọi độ phân giải)
function buildSheetSVG(nQ, title) {
  const g = sheetGeometry(nQ), r = SHEET.bubbleR, s = SHEET.anchor.size;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SHEET.W} ${SHEET.H}" width="${SHEET.W}mm" height="${SHEET.H}mm" font-family="Arial,sans-serif">`,
    `<rect width="${SHEET.W}" height="${SHEET.H}" fill="#fff"/>`];
  // 4 ô vuông định vị đen đặc
  SHEET.anchor.centers.forEach(([x, y]) => o.push(`<rect x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" fill="#000"/>`));
  o.push(`<text x="105" y="22" text-anchor="middle" font-size="7" font-weight="bold">${esc(title || 'PHIẾU TRẢ LỜI TRẮC NGHIỆM')}</text>`);
  o.push(`<text x="26" y="36" font-size="3.6">Họ và tên: ................................................................</text>`);
  o.push(`<text x="26" y="44" font-size="3.6">Lớp: ..................................   Ngày thi: ....../....../..........</text>`);
  o.push(`<text x="26" y="52" font-size="2.8" fill="#333">Dùng bút chì đen hoặc bút bi đậm, tô kín ô tròn. Không gạch xoá, không làm bẩn phiếu.</text>`);
  // Khối SBD và Mã đề: ô viết số phía trên, ô tròn 0-9 phía dưới
  [[SHEET.sbd, g.sbd], [SHEET.made, g.made]].forEach(([b, cols]) => {
    o.push(`<text x="${b.x0 - 3}" y="${b.y0 - 11}" font-size="3.2" font-weight="bold">${b.label}</text>`);
    cols.forEach((col, c) => {
      o.push(`<rect x="${b.x0 + c * b.dx - 3}" y="${b.y0 - 9}" width="6" height="6" fill="none" stroke="#000" stroke-width=".3"/>`);
      col.forEach(([x, y], d) => o.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#000" stroke-width=".3"/><text x="${x}" y="${y + 1}" font-size="2.6" text-anchor="middle" fill="#444">${d}</text>`));
    });
  });
  // Khối đáp án
  const a = SHEET.ans;
  o.push(`<text x="${a.x0}" y="${a.y0 - 12}" font-size="3.2" font-weight="bold">Phần trả lời (${nQ} câu)</text>`);
  for (let c = 0; c < Math.ceil(nQ / a.perCol); c++) {
    a.letters.forEach((L, k) => o.push(`<text x="${a.x0 + c * a.colW + a.firstBubbleDx + k * a.bubbleDx}" y="${a.y0 - 5.5}" font-size="3" text-anchor="middle" font-weight="bold">${L}</text>`));
  }
  g.answers.forEach((q) => {
    o.push(`<text x="${q.numX + 6}" y="${q.y + 1.2}" font-size="3.4" text-anchor="end">${q.q}</text>`);
    q.bubbles.forEach(([x, y]) => o.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#000" stroke-width=".3"/>`));
  });
  o.push(`<text x="105" y="291" font-size="2.6" text-anchor="middle" fill="#555">Giữ phiếu phẳng, đủ 4 ô vuông đen ở 4 góc khi chụp.</text></svg>`);
  return o.join('');
}
