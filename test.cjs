const test = require('node:test');
const assert = require('node:assert/strict');
const { analyze } = require('./src/core.js');

const HEADER = 'date,owner,task,minutes,status,project';
const run = (...rows) => analyze([HEADER, ...rows].join('\n'));
const totals = (groups) => groups.map((g) => [g.label, g.count, g.minutes, g.minutesNoDup]);
const results = (r) => r.records.map((x) => x.result);

test('1. Tổng hợp cơ bản theo người và dự án', () => {
  const r = run('2026-01-05,An,A,30,Done,P1', '2026-01-05,Bình,B,45,Todo,P1', '2026-01-06,An,C,60,Done,P2');
  assert.equal(r.ok, true);
  assert.equal(r.structureError, null);
  assert.deepEqual(r.summary, { minutes: 135, minutesNoDup: 135, valid: 3, errors: 0, warnings: 0 });
  assert.deepEqual(totals(r.owners), [['An', 2, 90, 90], ['Bình', 1, 45, 45]]);
  assert.deepEqual(totals(r.projects), [['P1', 2, 75, 75], ['P2', 1, 60, 60]]);
});

test('2. Ngoặc kép chứa dấu phẩy, xuống dòng và ngoặc kép', () => {
  const r = run('2026-01-05,An,"a, ""b""\nc",30,Done,P1', '2026-01-05,An,D,20,Done,P1');
  assert.deepEqual(r.records.map((x) => [x.no, x.task]), [[1, 'a, "b"\nc'], [2, 'D']]);
  assert.equal(r.summary.minutes, 50);
});

test('3. CRLF và dòng trống không ảnh hưởng số thứ tự', () => {
  const r = analyze(HEADER + '\r\n\r\n2026-01-05,An,A,30,Done,P1\r\n\r\n2026-01-05,Bình,B,x,Done,P1\r\n');
  assert.deepEqual(r.records.map((x) => [x.no, x.owner, x.result]), [[1, 'An', 'VALID'], [2, 'Bình', 'ERROR']]);
});

test('4. Header đổi thứ tự, khác hoa/thường, thừa khoảng trắng', () => {
  const r = analyze(' Project ,STATUS,Minutes,task,Owner,date\nP1,Done,30,A,An,2026-01-05');
  assert.equal(r.summary.minutes, 30);
  assert.deepEqual(totals(r.owners), [['An', 1, 30, 30]]);
});

test('5. Header thiếu, thừa, trùng cột và ngoặc kép không đóng là lỗi cấu trúc', () => {
  const row = '\n2026-01-05,An,A,30,Done,P1';
  for (const csv of [
    'date,owner,task,minutes,status' + row,
    HEADER + ',note' + row,
    HEADER + ',owner' + row,
    HEADER + '\n2026-01-05,"An,A,30,Done,P1',
  ]) {
    const r = analyze(csv);
    assert.equal(r.ok, false);
    assert.equal(typeof r.structureError, 'string');
    assert.deepEqual(r.summary, { minutes: 0, minutesNoDup: 0, valid: 0, errors: 0, warnings: 0 });
    assert.deepEqual([r.owners, r.projects, r.warnings, r.records], [[], [], [], []]);
  }
});

test('6. Ngày phải có thật và đúng định dạng', () => {
  const days = ['2024-02-29', '2026-02-29', '2026-04-31', '2026-13-01', '2026-1-5', '05/01/2026'];
  const r = run(...days.map((d) => `${d},An,A,30,Done,P1`));
  assert.deepEqual(results(r), ['VALID', 'ERROR', 'ERROR', 'ERROR', 'ERROR', 'ERROR']);
  assert.equal(r.summary.minutes, 30);
});

test('7. Minutes chỉ gồm chữ số; 0 hợp lệ', () => {
  const values = ['0', ' 30 ', '-5', '15.5', '30.0', '+30', '1e2', '', 'abc'];
  const r = run(...values.map((m, i) => `2026-01-05,An,A${i},${m},Done,P1`));
  assert.deepEqual(results(r), ['VALID', 'VALID', ...Array(7).fill('ERROR')]);
  assert.deepEqual([r.summary.minutes, r.summary.valid, r.summary.errors], [30, 2, 7]);
});

test('8. Status không phân biệt hoa/thường, gộp khoảng trắng', () => {
  const values = ['Todo', ' in   PROGRESS ', 'done', 'BLOCKED', 'InProgress', ''];
  const r = run(...values.map((s, i) => `2026-01-05,An,A${i},10,${s},P1`));
  assert.deepEqual(results(r), ['VALID', 'VALID', 'VALID', 'VALID', 'ERROR', 'ERROR']);
});

test('9. Trường rỗng, thiếu trường, thừa trường là ERROR', () => {
  const r = run('2026-01-05,  ,A,10,Done,P1', '2026-01-05,An,,10,Done,P1', '2026-01-05,An,A,10,Done,',
    '2026-01-05,An,A,10,Done', '2026-01-05,An,A,10,Done,P1,x', '2026-01-05,An,A,10,Done,P1');
  assert.deepEqual(results(r), ['ERROR', 'ERROR', 'ERROR', 'ERROR', 'ERROR', 'VALID']);
  assert.equal(r.summary.minutes, 10);
});

test('10. Gộp nhóm; nhãn lấy từ bản ghi hợp lệ đầu tiên', () => {
  const r = run('2026-01-05,NGUYỄN AN,A,x,Done,P1', '2026-01-05,"  Nguyễn   An ",B,30,Done,web  App',
    '2026-01-06,nguyễn an,C,20,Done,WEB APP');
  assert.deepEqual(totals(r.owners), [['Nguyễn An', 2, 50, 50]]);
  assert.deepEqual(totals(r.projects), [['web App', 2, 50, 50]]);
});

test('11. DUPLICATE: ba bản giống nhau là một cảnh báo, vẫn tính tổng gốc', () => {
  const r = run('2026-01-05,An,Viết  bài,30,Done,P1', '2026-01-05,an,viết bài,30,done,p1',
    '2026-01-05,AN,Viết bài,30,DONE,P1', '2026-01-05,An,Khác,10,Done,P1');
  assert.deepEqual(results(r), ['VALID', 'WARNING', 'WARNING', 'VALID']);
  assert.deepEqual(r.warnings, [{ type: 'DUPLICATE', records: [1, 2, 3] }]);
  assert.deepEqual(r.summary, { minutes: 100, minutesNoDup: 40, valid: 4, errors: 0, warnings: 1 });
  assert.deepEqual(totals(r.owners), [['An', 4, 100, 40]]);
});

test('12. OVERLOAD: 480 chưa quá tải, 481 thì có; ERROR không góp phút', () => {
  const r = run('2026-01-05,An,A,480,Done,P1', '2026-01-05,An,B,-1,Done,P1',
    '2026-01-06,An,C,400,Done,P1', '2026-01-06,an,D,81,Done,P2');
  assert.deepEqual(results(r), ['VALID', 'ERROR', 'WARNING', 'WARNING']);
  assert.deepEqual(r.warnings, [{ type: 'OVERLOAD', records: [3, 4] }]);
  assert.equal(r.summary.minutes, 961);
});

test('13. CONFLICT: khác phút dù khác status; cùng phút khác status thì không', () => {
  const r = run('2026-01-05,An,A,30,Todo,P1', '2026-01-05,an,a,45,Done,P1',
    '2026-01-05,Bình,B,20,Todo,P1', '2026-01-05,Bình,B,20,Done,P1');
  assert.deepEqual(results(r), ['WARNING', 'WARNING', 'VALID', 'VALID']);
  assert.deepEqual(r.warnings, [{ type: 'CONFLICT', records: [1, 2] }]);
  assert.equal(r.summary.minutes, 115);
});

test('14. Một bản ghi có nhiều lý do; quá tải xét trên tổng gốc', () => {
  const r = run('2026-01-05,An,A,250,Done,P1', '2026-01-05,An,A,250,Done,P1', '2026-01-05,An,A,10,Done,P1');
  assert.deepEqual(r.warnings.map((w) => w.type).sort(), ['CONFLICT', 'DUPLICATE', 'OVERLOAD']);
  assert.deepEqual(r.records.map((x) => x.reasons.length), [2, 3, 2]);
  assert.deepEqual(r.summary, { minutes: 510, minutesNoDup: 260, valid: 3, errors: 0, warnings: 3 });
});

test('15. Chỉ có header thì hợp lệ với 0 bản ghi; rỗng là lỗi cấu trúc', () => {
  assert.equal(analyze(HEADER).ok, true);
  assert.deepEqual(analyze(HEADER).records, []);
  assert.equal(analyze('').ok, false);
});

test('16. Cột xáo trộn: nhận trường theo header; nhóm trùng gồm cả bản ghi đầu', () => {
  const r = analyze(`minutes,project,date,status,owner,task
30,P1, 2026-01-05 ,Done,An,A
30,P1,2026-01-05,Done,,A
20,P1,2026-01-05,Done,An,B
30,p1,2026-01-05,done,an,a`);
  assert.deepEqual(results(r), ['VALID', 'ERROR', 'VALID', 'WARNING']);
  assert.deepEqual(r.warnings, [{ type: 'DUPLICATE', records: [1, 4] }]);
  assert.deepEqual(r.summary, { minutes: 80, minutesNoDup: 50, valid: 3, errors: 1, warnings: 1 });
  assert.equal(r.records[0].date, ' 2026-01-05 ');
});

test('17. Mẫu 12 bản ghi của đề', () => {
  const r = run(
    '2026-12-01,Alice,Prepare report,30,Done,Alpha',
    '2026-12-01,Bob,"Call, supplier",45,In Progress,Alpha',
    '2026-12-01," Alice ",Review report,15,Done,Alpha',
    '2026-12-01,Carol,Fix dashboard,0,Blocked,Beta',
    '2026-12-02,Bob,Update spec,60,Done,Beta',
    '2026-12-02,Alice,Deploy patch,510,In Progress,Alpha',
    '2026-12-02,Carol,Fix dashboard,30,Blocked,Beta',
    '2026-02-30,Alice,Correct date,20,Done,Alpha',
    '2026-12-02,,Missing owner,20,Done,Alpha',
    '2026-12-02,Bob,Negative minutes,-5,Done,Beta',
    '2026-12-02,Bob,Decimal minutes,15.5,Done,Beta',
    '2026-12-01,Alice,Prepare report,30,Done,Alpha',
  );
  assert.deepEqual(r.summary, { minutes: 720, minutesNoDup: 690, valid: 8, errors: 4, warnings: 2 });
  assert.deepEqual(r.records.filter((x) => x.result === 'ERROR').map((x) => x.no), [8, 9, 10, 11]);
  assert.deepEqual(r.warnings.map((w) => [w.type, w.records]), [['DUPLICATE', [1, 12]], ['OVERLOAD', [6]]]);
});

test('18. Từng bản ghi dưới ngưỡng nhưng tổng ngày vượt; ngưỡng chỉnh được', () => {
  const csv = `${HEADER}\n2026-01-06,Chi,A,300,Done,P1\n2026-01-06,Chi,B,200,Done,P1`;
  const overload = [{ type: 'OVERLOAD', records: [1, 2] }];
  assert.deepEqual(analyze(csv).warnings, overload);
  assert.deepEqual(analyze(csv, 499).warnings, overload);
  assert.deepEqual(analyze(csv, 500).warnings, []);
  assert.deepEqual(results(analyze(csv, 500)), ['VALID', 'VALID']);
  assert.equal(analyze(csv, 500).summary.minutes, 500);
});
