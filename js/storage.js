// Lưu trữ cục bộ bằng localStorage (không cần backend)
const Store = {
  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { alert('Bộ nhớ trình duyệt đã đầy. Hãy xuất CSV rồi xoá bớt dữ liệu cũ.'); return false; }
  },
  exams() { return this.read('omr.exams', []); },
  saveExams(list) { return this.write('omr.exams', list); },
  results() { return this.read('omr.results', []); },
  saveResults(list) { return this.write('omr.results', list); },
  // Điểm = số câu đúng x thang điểm / số câu, làm tròn theo bước cấu hình của kỳ thi (mặc định 0.01)
  score(correct, ex) { const st = ex.step || 0.01; return +(Math.round(correct * ex.scale / ex.nQ / st) * st).toFixed(2); },
  roster() { return this.read('omr.roster', {}); },          // { SBD: họ tên }
  saveRoster(r) { return this.write('omr.roster', r); },
  uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
};
