// Máy quét OMR: camera -> tìm 4 ô vuông neo -> làm phẳng -> đọc ô tô -> chấm điểm
const Scanner = (() => {
  const $ = (s) => document.querySelector(s);
  const S = 5;                       // số pixel trên mỗi mm sau khi làm phẳng
  const OFF = 15;                    // tâm ô neo trái-trên nằm ở (15,15)mm
  const PW = 180 * S, PH = 267 * S;  // vùng giữa 4 tâm neo: 180 x 267 mm
  const LET = SHEET.ans.letters;
  let exam, stream, timer, cvPromise, busy = false, stable = 0, last = null, cur = null;
  const cam = $('#cam'), ov = $('#ov'), res = $('#resCv'), work = document.createElement('canvas'), base = document.createElement('canvas');
  const msg = (t) => { $('#scanMsg').textContent = t; };
  const BLUR_MIN = 40, BRIGHT_MIN = 70; // ngưỡng cảnh báo: độ nét (phương sai Laplacian) và độ sáng trung bình 0-255

  // Đo độ nét và độ sáng của khung hình xám
  function quality(gray) {
    const lap = new cv.Mat(), m = new cv.Mat(), sd = new cv.Mat();
    try { cv.Laplacian(gray, lap, cv.CV_64F); cv.meanStdDev(lap, m, sd); return { blur: sd.doubleAt(0, 0) ** 2, bright: cv.mean(gray)[0] }; }
    finally { lap.delete(); m.delete(); sd.delete(); }
  }

  // Tải OpenCV.js khi cần (file lớn, chỉ tải ở lần đầu rồi được cache)
  function loadCV() {
    if (cvPromise) return cvPromise;
    cvPromise = new Promise((ok, fail) => {
      if (window.cv && cv.Mat) return ok();
      const s = document.createElement('script');
      s.src = 'js/opencv.js'; s.async = true; // tự host cùng web, tải nhanh và dùng được offline
      s.onerror = () => { cvPromise = null; fail(new Error('Không tải được OpenCV.js, hãy kiểm tra mạng.')); };
      s.onload = () => {
        msg('Đã tải xong OpenCV.js, đang khởi tạo (có thể mất 10-30 giây)...');
        setTimeout(() => { if (!(window.cv && cv.Mat)) { cvPromise = null; fail(new Error('Khởi tạo OpenCV quá lâu. Hãy đóng và mở lại màn hình quét.')); } }, 90000);
        if (cv.Mat) ok();
        else if (typeof cv.then === 'function') cv.then((m) => { window.cv = m; ok(); });
        else cv.onRuntimeInitialized = ok;
      };
      document.head.appendChild(s);
    });
    return cvPromise;
  }

  // Tìm 4 hình vuông đen đặc; trả về [TL, TR, BL, BR] hoặc null
  function findAnchors(gray) {
    const w = gray.cols, blur = new cv.Mat(), bin = new cv.Mat(), cs = new cv.MatVector(), hi = new cv.Mat(), out = [];
    try {
      cv.GaussianBlur(gray, blur, new cv.Size(5, 5), 0);
      let blk = Math.round(w * 0.08); if (blk % 2 === 0) blk++;
      cv.adaptiveThreshold(blur, bin, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, blk, 10);
      cv.findContours(bin, cs, hi, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE); // RETR_LIST: vẫn thấy ô neo khi phiếu nằm trên nền bàn tối (ô neo nằm lồng trong vùng nền)
      const lo = (w * 0.012) ** 2, up = (w * 0.07) ** 2;
      for (let i = 0; i < cs.size(); i++) {
        const c = cs.get(i), a = cv.contourArea(c);
        if (a > lo && a < up) {
          const rr = cv.minAreaRect(c), sw = rr.size.width, sh = rr.size.height;
          // hình vuông đặc: lấp đầy hình chữ nhật xoay > 85% (hình tròn chỉ ~78%) và gần như vuông
          if (sw && sh && a / (sw * sh) > 0.85 && Math.min(sw, sh) / Math.max(sw, sh) > 0.65) {
            const m = cv.moments(c); out.push({ x: m.m10 / m.m00, y: m.m01 / m.m00, a });
          }
        }
        c.delete();
      }
    } finally { blur.delete(); bin.delete(); cs.delete(); hi.delete(); }
    if (out.length < 4) return null;
    const pick = (f, max) => out.reduce((b, p) => ((max ? f(p) > f(b) : f(p) < f(b)) ? p : b));
    const tl = pick((p) => p.x + p.y), br = pick((p) => p.x + p.y, 1), tr = pick((p) => p.x - p.y, 1), bl = pick((p) => p.x - p.y);
    let q = [tl, tr, bl, br];
    if (new Set(q).size < 4) return null;
    const A = q.map((p) => p.a), srt = A.slice().sort((x, y) => y - x);
    if (srt[0] / srt[1] > 5) return null;
    // Nhận hướng phiếu: ô neo trái-trên của phiếu to hơn 3 ô còn lại, xoay thứ tự điểm cho đúng dù phiếu bị xoay
    if (srt[0] / srt[1] > 1.3) {
      const cw = [tl, tr, br, bl], k = cw.indexOf(q[A.indexOf(srt[0])]), o = [0, 1, 2, 3].map((i) => cw[(k + i) % 4]);
      q = [o[0], o[1], o[3], o[2]];
    }
    const d = (p, s) => Math.hypot(p.x - s.x, p.y - s.y);
    const ratio = (d(q[0], q[1]) + d(q[2], q[3])) / (d(q[0], q[2]) + d(q[1], q[3])); // chuẩn: 180/267 = 0.674
    return ratio > 0.5 && ratio < 0.9 ? q.map((p) => [p.x, p.y]) : null;
  }

  // Tỉ lệ pixel đen trong lòng ô tròn (bán kính 65% để bỏ qua nét viền in sẵn)
  function fill(bin, [mx, my]) {
    const cx = (mx - OFF) * S, cy = (my - OFF) * S, r = SHEET.bubbleR * S * 0.65;
    let n = 0, on = 0;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r || x < 0 || y < 0 || x >= bin.cols || y >= bin.rows) continue;
      n++; if (bin.data[y * bin.cols + x]) on++;
    }
    return n ? on / n : 0;
  }

  // Chọn ô được tô trong một nhóm: '' = bỏ trống, '*' = tô nhiều ô
  function choose(vals, minFill) {
    const o = vals.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
    if (o[0][0] < minFill) return -1;
    if (o[1][0] > minFill && o[0][0] - o[1][0] < 0.25) return -2;
    return o[0][1];
  }

  function readSheet(grayWarp) {
    const t = new cv.Mat(), bin = new cv.Mat(), n = new cv.Mat();
    try {
      cv.normalize(grayWarp, n, 0, 255, cv.NORM_MINMAX, cv.CV_8U); // kéo giãn độ tương phản
      cv.GaussianBlur(n, t, new cv.Size(5, 5), 0);
      cv.adaptiveThreshold(t, bin, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 71, 14);
      const g = sheetGeometry(exam.nQ);
      const digits = (cols) => cols.map((col) => { const k = choose(col.map((p) => fill(bin, p)), SENS() + 0.05); return k < 0 ? (k === -2 ? '?' : '') : String(k); }).join('');
      const answers = g.answers.map((q) => { const k = choose(q.bubbles.map((p) => fill(bin, p)), SENS()); return k === -1 ? '' : k === -2 ? '*' : LET[k]; });
      return { sbd: digits(g.sbd), made: digits(g.made), answers };
    } finally { t.delete(); bin.delete(); n.delete(); }
  }

  // Chấm điểm theo mã đề đang chọn, vẽ lớp phủ: xanh = đúng, đỏ = sai, vàng = tô nhiều ô hoặc bỏ trống
  function render() {
    const key = exam.keys[$('#scanCode').value], g = sheetGeometry(exam.nQ), ctx = res.getContext('2d');
    res.width = PW; res.height = PH; ctx.drawImage(base, 0, 0);
    const pos = (p) => [(p[0] - OFF) * S, (p[1] - OFF) * S], R = SHEET.bubbleR * S * 1.25;
    const ring = (p, color, lw) => { const [x, y] = pos(p); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.lineWidth = lw; ctx.strokeStyle = color; ctx.stroke(); };
    let ok = 0, multi = 0, blank = 0;
    g.answers.forEach((q, i) => {
      const a = cur.answers[i], k = key[i];
      if (a === k) { ok++; ring(q.bubbles[LET.indexOf(a)], '#16a34a', 5); return; }
      if (a === '*' || a === '') {  // cảnh báo: khung vàng quanh cả hàng ô để giáo viên xem lại
        a === '*' ? multi++ : blank++;
        const [x1, y] = pos(q.bubbles[0]), [x2] = pos(q.bubbles[3]);
        ctx.lineWidth = 5; ctx.strokeStyle = '#eab308'; ctx.strokeRect(x1 - R - 6, y - R - 6, x2 - x1 + 2 * R + 12, 2 * R + 12);
      } else ring(q.bubbles[LET.indexOf(a)], '#dc2626', 5);
      ring(q.bubbles[LET.indexOf(k)], '#16a34a', 2.5);  // khoanh đáp án đúng
    });
    Object.assign(cur, { correct: ok, wrong: exam.nQ - ok, score: Store.score(ok, exam) });
    $('#scanScore').textContent = `${cur.score}/${exam.scale}`;
    $('#scanStat').textContent = `${ok} câu đúng, ${cur.wrong} câu sai hoặc bỏ trống`;
    $('#scanName').textContent = Store.roster()[$('#scanSbd').value] || '';
    const warn = [];
    if (multi) warn.push(`${multi} câu tô nhiều hơn 1 ô`);
    if (blank) warn.push(`${blank} câu bỏ trống`);
    if (!/^\d{6}$/.test($('#scanSbd').value)) warn.push('SBD chưa đọc rõ, hãy sửa tay');
    if (!/^\d{3}$/.test(cur.made)) warn.push('mã đề chưa đọc rõ, hãy chọn lại');
    if (cur.dark) warn.push('ảnh hơi tối');
    $('#scanWarn').textContent = warn.length ? 'Cần kiểm tra (khung vàng): ' + warn.join('; ') : '';
  }

  function capture() {
    busy = true; msg('Đang chấm bài...');
    const w = Math.min(cam.videoWidth, 1280), h = Math.round(cam.videoHeight * w / cam.videoWidth);
    work.width = w; work.height = h; work.getContext('2d').drawImage(cam, 0, 0, w, h);
    const src = cv.imread(work), gray = new cv.Mat(), warped = new cv.Mat(), wg = new cv.Mat();
    let M, a, b;
    try {
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
      const pts = findAnchors(gray);
      if (!pts) { msg('Chưa nhận đủ 4 góc, hãy chụp lại rõ hơn.'); busy = false; stable = 0; return; }
      a = cv.matFromArray(4, 1, cv.CV_32FC2, pts.flat());
      b = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, PW, 0, 0, PH, PW, PH]);
      M = cv.getPerspectiveTransform(a, b);
      cv.warpPerspective(src, warped, M, new cv.Size(PW, PH));
      cv.cvtColor(warped, wg, cv.COLOR_RGBA2GRAY);
      cur = readSheet(wg);
      cur.dark = cv.mean(gray)[0] < BRIGHT_MIN;
      cv.imshow(base, warped);
    } finally { [src, gray, warped, wg, M, a, b].forEach((m) => m && m.delete()); }
    clearInterval(timer);
    const codes = Object.keys(exam.keys);
    $('#scanCode').innerHTML = codes.map((c) => `<option>${c}</option>`).join('');
    $('#scanCode').value = codes.includes(cur.made) ? cur.made : codes[0];
    $('#scanSbd').value = cur.sbd;
    ov.classList.add('hidden'); cam.classList.add('hidden'); res.classList.remove('hidden');
    $('#scanLive').classList.add('hidden'); $('#scanInfo').classList.remove('hidden');
    render(); busy = false;
  }

  function tick() {
    if (busy || !cam.videoWidth) return;
    const w = 640, h = Math.round(cam.videoHeight * w / cam.videoWidth);
    work.width = w; work.height = h; work.getContext('2d').drawImage(cam, 0, 0, w, h);
    const src = cv.imread(work), gray = new cv.Mat();
    let pts, q;
    try { cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY); pts = findAnchors(gray); if (pts) q = quality(gray); } finally { src.delete(); gray.delete(); }
    ov.width = w; ov.height = h;
    const c = ov.getContext('2d'), gh = h * 0.9, gw = gh * 0.707, x0 = (w - gw) / 2, y0 = (h - gh) / 2, L = 28;
    c.strokeStyle = '#fff'; c.lineWidth = 4;  // khung ngắm 4 góc
    [[x0, y0, 1, 1], [x0 + gw, y0, -1, 1], [x0, y0 + gh, 1, -1], [x0 + gw, y0 + gh, -1, -1]].forEach(([x, y, dx, dy]) => {
      c.beginPath(); c.moveTo(x + dx * L, y); c.lineTo(x, y); c.lineTo(x, y + dy * L); c.stroke();
    });
    if (!pts) { stable = 0; msg('Chưa đúng khung: đưa cả 4 ô vuông đen vào khung, phiếu đặt thẳng (tiêu đề ở trên).'); return; }
    c.strokeStyle = '#22c55e'; c.beginPath(); [0, 1, 3, 2].forEach((i, k) => c[k ? 'lineTo' : 'moveTo'](...pts[i])); c.closePath(); c.stroke();
    if (q.bright < BRIGHT_MIN) { stable = 0; msg('Thiếu sáng: hãy bật đèn hoặc chuyển ra chỗ sáng hơn.'); return; }
    if (q.blur < BLUR_MIN) { stable = 0; msg('Ảnh bị mờ: giữ chắc máy và chờ máy lấy nét.'); return; }
    stable = last && Math.hypot(pts[0][0] - last[0][0], pts[0][1] - last[0][1]) < 8 ? stable + 1 : 1; last = pts;
    const auto = $('#autoCap').checked, need = 4; // 4 khung liên tiếp (~0,8 giây) khớp và đứng yên thì chụp
    msg(auto ? `Đã khớp 4 góc, giữ yên máy... ${Math.min(stable, need)}/${need}` : 'Đã khớp 4 góc. Bấm "Chụp ngay" để chấm.');
    if (auto && stable >= need) { if (navigator.vibrate) navigator.vibrate(80); capture(); }
  }

  async function start() {
    cur = null; stable = 0; last = null; busy = false;
    res.classList.add('hidden'); cam.classList.remove('hidden'); ov.classList.remove('hidden');
    $('#scanInfo').classList.add('hidden'); $('#scanLive').classList.remove('hidden');
    clearInterval(timer); timer = setInterval(tick, 200);
  }

  async function open(ex) {
    exam = ex; $('#scan').classList.remove('hidden'); $('#scanTitle').textContent = ex.name; msg('Đang tải OpenCV.js, lần đầu có thể mất vài chục giây...');
    try {
      await loadCV();
      msg('Đang mở camera... Hãy chọn Cho phép nếu trình duyệt hỏi quyền.');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      cam.srcObject = stream; await cam.play(); torchOn = false;
      const tr = stream.getVideoTracks()[0], caps = tr.getCapabilities ? tr.getCapabilities() : {};
      $('#scanTorch').classList.toggle('hidden', !caps.torch); start();
    } catch (e) { msg(e.name === 'NotAllowedError' ? 'Bạn chưa cho phép dùng camera. Hãy cấp quyền trong cài đặt trình duyệt.' : (e.message || 'Không mở được camera.') + ' (Camera cần HTTPS hoặc localhost.)'); }
  }
  function close() { clearInterval(timer); if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; $('#scan').classList.add('hidden'); }

  // Lưu bài: cảnh báo trùng SBD; chỉ giữ ảnh của 60 bài gần nhất để không đầy bộ nhớ trình duyệt
  let lastId = null, torchOn = false;
  function save() {
    const th = document.createElement('canvas'); th.width = 420; th.height = Math.round(420 * PH / PW);
    th.getContext('2d').drawImage(res, 0, 0, th.width, th.height);
    const sbd = $('#scanSbd').value || '?';
    let list = Store.results();
    const dup = /^\d{6}$/.test(sbd) && list.find((r) => r.examId === exam.id && r.sbd === sbd);
    if (dup && confirm(`SBD ${sbd} đã được chấm (${dup.score} điểm). Bấm OK để thay bằng bài mới, Huỷ để giữ cả hai.`)) list = list.filter((r) => r !== dup);
    const rec = { id: Store.uid(), examId: exam.id, examName: exam.name, sbd, made: $('#scanCode').value, score: cur.score, correct: cur.correct, wrong: cur.wrong,
      ans: cur.answers.map((x) => x || '-').join(''), time: Date.now(), img: th.toDataURL('image/jpeg', 0.55) };
    list.push(rec);
    list.slice(0, -60).forEach((r) => delete r.img);
    if (Store.saveResults(list)) { lastId = rec.id; $('#scanUndo').classList.remove('hidden'); start(); }
  }

  // Chạm vào hàng ô trên ảnh kết quả để sửa đáp án đọc sai (chạm lại ô đang chọn để bỏ trống)
  res.onclick = (ev) => {
    if (!cur) return;
    const r = res.getBoundingClientRect(), k = Math.min(r.width / PW, r.height / PH);
    const mx = (ev.clientX - r.left - (r.width - PW * k) / 2) / k / S + OFF, my = (ev.clientY - r.top - (r.height - PH * k) / 2) / k / S + OFF;
    const q = sheetGeometry(exam.nQ).answers.find((q) => Math.abs(q.y - my) < SHEET.ans.rowDy / 2 && mx > q.bubbles[0][0] - 5 && mx < q.bubbles[3][0] + 5);
    if (!q) return;
    let best = 0; q.bubbles.forEach((b, j) => { if (Math.abs(b[0] - mx) < Math.abs(q.bubbles[best][0] - mx)) best = j; });
    cur.answers[q.q - 1] = cur.answers[q.q - 1] === LET[best] ? '' : LET[best];
    render();
  };
  $('#scanSbd').oninput = () => { $('#scanName').textContent = Store.roster()[$('#scanSbd').value] || ''; };
  $('#scanUndo').onclick = () => { Store.saveResults(Store.results().filter((r) => r.id !== lastId)); lastId = null; $('#scanUndo').classList.add('hidden'); msg('Đã hoàn tác bài vừa lưu.'); };
  $('#scanTorch').onclick = async () => { torchOn = !torchOn; try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: torchOn }] }); } catch (e) {} };
  // Độ nhạy nhận ô tô: Nhạy 0.4 / Chuẩn 0.5 / Chặt 0.6, được nhớ cho lần sau
  const SENS = () => +$('#sens').value;
  $('#sens').value = Store.read('omr.sens', '0.5'); $('#sens').onchange = () => Store.write('omr.sens', $('#sens').value);

  $('#scanClose').onclick = close; $('#scanRetry').onclick = start; $('#scanSave').onclick = save;
  $('#scanCode').onchange = () => cur && render();
  $('#scanNow').onclick = () => { if (!busy && cam.videoWidth) capture(); };
  return { open };
})();
