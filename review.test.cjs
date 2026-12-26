const test = require('node:test');
const assert = require('node:assert/strict');
const { analyze } = require('./src/core.js');
const { exclude, keep, markSeen, undo, carryOver, reviewedTotals, decisionLog } = require('./src/review.js');

// 1 VALID; 2 WARNING (trùng với 1); 3 VALID; 4 ERROR
const load = () => analyze(`date,owner,task,minutes,status,project
2026-01-05,An,A,30,Done,P1
2026-01-05,an,A,30,Done,p1
2026-01-05,Bình,B,45,Done,P1
2026-01-05,An,C,-5,Done,P1`);

const BEFORE = {
  minutes: 105,
  owners: [{ label: 'An', minutes: 60 }, { label: 'Bình', minutes: 45 }],
  projects: [{ label: 'P1', minutes: 105 }],
};

test('1. Mặc định giữ: tổng đã duyệt bằng tổng gốc', () => {
  assert.deepEqual(reviewedTotals(load(), new Map()), BEFORE);
});

test('2. Loại WARNING: trừ ở tổng chung, người, dự án; dữ liệu gốc không đổi', () => {
  const result = load();
  const decisions = exclude(result, new Map(), 2, 'Nhập hai lần');
  assert.deepEqual(reviewedTotals(result, decisions), {
    minutes: 75,
    owners: [{ label: 'An', minutes: 30 }, { label: 'Bình', minutes: 45 }],
    projects: [{ label: 'P1', minutes: 75 }],
  });
  assert.deepEqual(result, load());
});

test('3. Bắt buộc nhập lý do', () => {
  assert.throws(() => exclude(load(), new Map(), 2, '   '));
});

test('4. Không được loại VALID, ERROR hoặc bản ghi không tồn tại', () => {
  for (const no of [1, 4, 99]) assert.throws(() => exclude(load(), new Map(), no, 'Nhập hai lần'));
});

test('5. Hoàn tác trả lại tổng ban đầu', () => {
  const result = load();
  const decisions = undo(exclude(result, new Map(), 2, 'Nhập hai lần'), 2);
  assert.deepEqual(reviewedTotals(result, decisions), BEFORE);
});

test('6. Nhật ký có số thứ tự, số phút, lý do', () => {
  const result = load();
  const log = decisionLog(result, exclude(result, new Map(), 2, ' Nhập hai lần '));
  assert.deepEqual(log.map((r) => [r.no, r.minutes, r.reason]), [[2, 30, 'Nhập hai lần']]);
});

test('7. Lý do quá ngắn, toàn số hoặc gõ bừa thì bị chặn', () => {
  for (const reason of ['7', 'Nhầm', 'Bị trùng', '12345678910', '123 456 789 10', 'aaaa aaaa aaaa',
    'sdfgh kjhgf', 'asdf qwer zxcv', 'nhầm nhầm nhầm', '!!! ??? ... ---', 'nhầm           .']) {
    assert.throws(() => exclude(load(), new Map(), 2, reason), undefined, reason);
  }
});

test('8. Lý do có nghĩa được nhận, tiếng Việt có dấu, không dấu hoặc tiếng Anh', () => {
  for (const reason of ['Nhập hai lần', 'Nhap hai lan', 'Trùng bản ghi 1', 'Đã nghỉ phép chiều', 'Duplicate entry',
    'Nhập hai lần'.normalize('NFD')]) {
    const log = decisionLog(load(), exclude(load(), new Map(), 2, reason));
    assert.deepEqual(log.map((r) => r.reason), [reason.normalize('NFC')]);
  }
});

test('9. Giữ WARNING không cần lý do: lưu trạng thái, tổng không đổi', () => {
  const result = load();
  const decisions = keep(result, new Map(), 2);
  assert.deepEqual(decisionLog(result, decisions).map((r) => [r.no, r.action]), [[2, 'KEEP']]);
  assert.deepEqual(reviewedTotals(result, decisions), BEFORE);
  for (const no of [1, 4, 99]) assert.throws(() => keep(result, new Map(), no));
});

test('10. Duyệt ERROR: lưu trạng thái, hoàn tác được, không bao giờ tính vào tổng', () => {
  const result = load();
  const decisions = markSeen(result, new Map(), 4);
  assert.deepEqual(decisionLog(result, decisions).map((r) => [r.no, r.action]), [[4, 'SEEN']]);
  assert.deepEqual(reviewedTotals(result, decisions), BEFORE);
  assert.equal(undo(decisions, 4).size, 0);
  for (const no of [1, 2, 99]) assert.throws(() => markSeen(result, new Map(), no));
});

test('11. Đổi ngưỡng: chỉ bỏ quyết định của bản ghi không còn cảnh báo', () => {
  const csv = `date,owner,task,minutes,status,project
2026-01-05,An,A,300,Done,P1
2026-01-05,An,B,200,Done,P1
2026-01-06,An,C,30,Done,P1
2026-01-06,An,C,30,Done,P1
2026-01-06,An,D,-5,Done,P1`;
  const before = analyze(csv);
  let decisions = exclude(before, new Map(), 2, 'Nhập hai lần');
  decisions = markSeen(before, keep(before, decisions, 4), 5);
  const after = analyze(csv, 500);
  assert.deepEqual([...carryOver(after, decisions).keys()], [4, 5]);
  assert.equal(reviewedTotals(after, carryOver(after, decisions)).minutes, 560);
});
