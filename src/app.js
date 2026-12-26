(function () {
  'use strict';

  // Giống nội dung sample.csv; nhúng ở đây vì trang chạy qua file:// không đọc được file cục bộ.
  const SAMPLE = `date,owner,task,minutes,status,project
2026-01-05,An,Thiết kế màn hình,120,Done,Website
2026-01-05,Bình,"Viết tài liệu, phần 1",90,In Progress,Website
2026-01-05,An,Thiết kế màn hình,120,Done,Website
2026-01-05, an ,Họp nhóm,30,Done,Nội bộ
2026-01-06,Chi,Kiểm thử,300,Done,Ứng dụng
2026-01-06,Chi,Sửa lỗi,200,In Progress,Ứng dụng
2026-01-06,Bình,Nhập dữ liệu,60,Done,Nội bộ
2026-01-06,Bình,Nhập dữ liệu,75,Done,Nội bộ
2026-01-07,Dũng,"Ghi chú ""gấp""
gồm hai dòng",45,blocked,website
2026-01-07,Dũng,Chờ phản hồi,0,Todo,Website
2026-02-30,An,Ngày không có thật,30,Done,Website
2026-01-07,Bình,Phút bị âm,-5,Done,Nội bộ
2026-01-07,,Thiếu người làm,30,Done,Nội bộ
2026-01-07,Chi,Sai trạng thái,30,Finished,Ứng dụng
2026-01-07,Chi,Thiếu trường,30,Done
`;

  const $ = (id) => document.getElementById(id);

  const ACTION_NAMES = { KEEP: 'Giữ', EXCLUDE: 'Loại', SEEN: 'Đã duyệt' };

  let source = ''; // CSV đã phân tích, dùng lại khi đổi ngưỡng
  let maxDailyMinutes = 480;
  let result = null;
  let decisions = new Map();
  let drafts = new Map(); // bản ghi đang nhập lý do loại: số thứ tự -> chữ đang gõ
  let trace = null; // { title, records }
  let problem = null; // { no, text }: lỗi khi duyệt một bản ghi

  // ---- Tạo phần tử (luôn dùng textContent) ----

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function button(text, onClick, className) {
    const node = el('button', text, className);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  // columns: [{ title, className, cell(item) -> chuỗi, số hoặc phần tử }]
  function table(columns, items, emptyText, rowClass) {
    const node = el('table');
    const headRow = el('tr');
    for (const c of columns) {
      const th = el('th', c.title, c.className);
      th.scope = 'col';
      headRow.append(th);
    }
    const head = el('thead');
    head.append(headRow);
    const body = el('tbody');
    for (const item of items) {
      const row = el('tr', undefined, rowClass && rowClass(item));
      for (const c of columns) {
        const td = el('td', undefined, c.className);
        const content = c.cell(item);
        td.append(content instanceof Node ? content : String(content));
        row.append(td);
      }
      body.append(row);
    }
    if (items.length === 0) {
      const td = el('td', emptyText);
      td.colSpan = columns.length;
      const row = el('tr');
      row.append(td);
      body.append(row);
    }
    node.append(head, body);
    return node;
  }

  // ---- Nhập dữ liệu ----

  function showMessage(text, isError) {
    $('message').textContent = text;
    $('message').className = isError ? 'error' : 'hint';
  }

  function showPaste(open) {
    $('paste-panel').hidden = !open;
    $('paste').setAttribute('aria-expanded', String(open));
  }

  function reset() {
    result = null;
    decisions = new Map();
    drafts = new Map();
    trace = null;
    problem = null;
    $('results').hidden = true;
  }

  function run() {
    reset();
    const csv = $('csv').value;
    const isEmpty = csv.trim() === '';
    $('empty').hidden = !isEmpty;
    showLimitProblem('');
    $('limit').value = maxDailyMinutes;
    if (isEmpty) {
      showMessage('');
      return;
    }
    const analyzed = analyze(csv, maxDailyMinutes);
    if (!analyzed.ok) {
      showMessage('CSV sai cấu trúc, không phân tích được. ' + analyzed.structureError, true);
      return;
    }
    source = csv;
    result = analyzed;
    showMessage(`Đã phân tích ${result.records.length} bản ghi.`);
    showPaste(false);
    $('results').hidden = false;
    render();
  }

  function load(text) {
    $('csv').value = text;
    run();
  }

  function showLimitProblem(text) {
    $('limit-problem').textContent = text;
    $('limit-problem').hidden = text === '';
  }

  function applyLimit() {
    const text = $('limit').value.trim();
    const value = Number(text);
    if (!/^[0-9]+$/.test(text) || value < 1 || value > 1440) {
      showLimitProblem('Ngưỡng phải là số phút nguyên từ 1 đến 1440 (24 giờ).');
      return;
    }
    showLimitProblem('');
    maxDailyMinutes = value;
    $('limit').value = value;
    result = analyze(source, maxDailyMinutes);
    const before = decisions.size;
    decisions = review.carryOver(result, decisions);
    for (const no of drafts.keys()) {
      if (result.records[no - 1].result !== 'WARNING') drafts.delete(no);
    }
    trace = null;
    problem = null;
    const removed = before - decisions.size;
    showMessage(`Đã áp dụng ngưỡng ${maxDailyMinutes} phút/ngày.`
      + (removed ? ` Đã xóa ${removed} quyết định của bản ghi không còn cảnh báo.` : ''));
    render();
  }

  // ---- Hiển thị ----

  function setTrace(title, records) {
    trace = { title, records };
    renderRecords();
    $('details').scrollIntoView();
    $('trace-title').focus({ preventScroll: true });
  }

  function renderSummary(totals) {
    const s = result.summary;
    $('summary').replaceChildren(...[
      ['Tổng gốc (phút)', s.minutes],
      ['Nếu bỏ bản trùng', s.minutesNoDup],
      ['Tổng đã duyệt', totals.minutes, 'reviewed'],
      ['Bản ghi hợp lệ', s.valid, 'valid'],
      ['ERROR', s.errors, 'error'],
      ['Nhóm cảnh báo', s.warnings, 'warning'],
    ].map(([name, value, className]) => {
      const box = el('div', undefined, className);
      box.append(el('dt', name), el('dd', value));
      return box;
    }));
  }

  function renderGroups(id, title, groups, reviewed) {
    $(id).replaceChildren(table([
      { title, cell: (g) => button(g.label, () => setTrace(`${title} ${g.label}`, g.records), 'link') },
      { title: 'Bản ghi', className: 'num', cell: (g) => g.count },
      { title: 'Tổng gốc', className: 'num', cell: (g) => g.minutes },
      { title: 'Bỏ trùng', className: 'num', cell: (g) => g.minutesNoDup },
      { title: 'Đã duyệt', className: 'num', cell: (g) => reviewed[groups.indexOf(g)].minutes },
    ], groups, 'Không có bản ghi hợp lệ.'));
  }

  function warningName(w) {
    if (w.type === 'DUPLICATE') return 'Trùng';
    if (w.type === 'CONFLICT') return 'Xung đột số phút';
    const total = w.records.reduce((sum, no) => sum + result.records[no - 1].minutes, 0);
    return `Tổng ngày ${total} phút, quá ngưỡng ${maxDailyMinutes}`;
  }

  function renderWarnings() {
    if (result.warnings.length === 0) {
      $('warnings').replaceChildren(el('p', 'Không có cảnh báo.', 'hint'));
      return;
    }
    $('warnings').replaceChildren(...result.warnings.map((w, index) => {
      const first = result.records[w.records[0] - 1];
      const title = `${warningName(w)}: ${first.owner.trim()}, ${first.date.trim()}, bản ghi ${w.records.join(', ')}`;
      const card = el('article', undefined, 'warning-card');
      const list = el('ul');
      for (const no of w.records) list.append(reviewItem(result.records[no - 1], index));
      const heading = el('div');
      heading.append(button(title, () => setTrace(`${w.type}, ${title}`, w.records), 'link'));
      card.append(el('span', `WARNING · ${w.type}`, 'tag WARNING'), heading, list);
      return card;
    }));
  }

  function renderErrors() {
    const errors = result.records.filter((r) => r.result === 'ERROR');
    if (errors.length === 0) {
      $('errors').replaceChildren(el('p', 'Không có lỗi.', 'hint'));
      return;
    }
    const list = el('ul');
    for (const r of errors) list.append(reviewItem(r, 'error'));
    const card = el('article', undefined, 'warning-card error-card');
    card.append(el('span', 'ERROR', 'tag ERROR'), list);
    $('errors').replaceChildren(card);
  }

  // Một bản ghi trong thẻ cảnh báo hoặc thẻ lỗi. Trạng thái lấy từ decisions và drafts theo số thứ tự,
  // nên bản ghi nằm trong nhiều nhóm luôn hiện giống nhau ở mọi thẻ.
  function reviewItem(r, card) {
    const item = el('li');
    item.dataset.review = `${card}-${r.no}`;
    const decision = decisions.get(r.no);
    item.append(el('div', `Bản ghi ${r.no} · ${r.owner.trim()} · ${r.task.trim()} · ${r.project.trim()} · ${r.minutes} phút`,
      'record-line' + (review.isExcluded(decisions, r.no) ? ' excluded' : '')));

    if (r.result === 'VALID') {
      item.append(el('div', 'VALID, bản đầu của nhóm: luôn giữ.', 'hint'));
      return item;
    }

    const update = () => {
      problem = null;
      render();
      focusReview(card, r.no);
    };

    for (const reason of r.result === 'ERROR' ? r.reasons : []) item.append(el('div', reason));
    item.append(el('div', decisionText(r), decision ? 'decision' : 'hint'));

    if (decision) {
      item.append(button('Hoàn tác', () => {
        decisions = review.undo(decisions, r.no);
        update();
      }));
      return item;
    }

    if (r.result === 'ERROR') {
      item.append(button('Đánh dấu đã duyệt', () => {
        decisions = review.markSeen(result, decisions, r.no);
        update();
      }));
      return item;
    }

    if (!drafts.has(r.no)) {
      const keep = button('Giữ', () => {
        decisions = review.keep(result, decisions, r.no);
        update();
      });
      const actions = el('div', undefined, 'actions');
      actions.append(keep, button('Loại…', () => {
        drafts.set(r.no, '');
        update();
      }));
      item.append(actions);
      return item;
    }

    const form = el('form', undefined, 'reason');
    const label = el('label', `Lý do loại bản ghi ${r.no} (ít nhất 10 ký tự, 2 từ có nghĩa)`);
    const input = el('input');
    input.dataset.draft = r.no;
    input.value = drafts.get(r.no);
    input.addEventListener('input', () => {
      drafts.set(r.no, input.value);
      for (const other of document.querySelectorAll(`[data-draft="${r.no}"]`)) {
        if (other !== input) other.value = input.value;
      }
    });
    label.append(input);
    form.append(label);
    if (problem && problem.no === r.no) {
      const note = el('p', problem.text, 'problem');
      note.setAttribute('role', 'alert');
      form.append(note);
    }
    const confirm = el('button', 'Xác nhận loại', 'primary');
    const actions = el('div', undefined, 'actions');
    actions.append(confirm, button('Hủy', () => {
      drafts.delete(r.no);
      update();
    }));
    form.append(actions);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        decisions = review.exclude(result, decisions, r.no, input.value);
        drafts.delete(r.no);
        update();
      } catch (e) {
        problem = { no: r.no, text: e.message };
        renderWarnings();
        focusReview(card, r.no);
      }
    });
    item.append(form);
    return item;
  }

  function decisionText(r) {
    if (r.result === 'VALID') return '';
    const decision = decisions.get(r.no);
    if (!decision) return 'Chưa duyệt';
    return ACTION_NAMES[decision.action] + (decision.reason ? ': ' + decision.reason : '');
  }

  // Vẽ lại thẻ làm mất con trỏ; đưa nó về đúng bản ghi vừa thao tác.
  function focusReview(card, no) {
    document.querySelector(`[data-review="${card}-${no}"]`).querySelector('input, button').focus({ preventScroll: true });
  }

  function renderRecords() {
    const shown = result.records.filter((r) => !trace || trace.records.includes(r.no));

    $('trace').hidden = !trace;
    if (trace) $('trace-title').textContent = `Đang lọc: ${trace.title}`;

    const text = (title, key) => ({ title, className: 'text', cell: (r) => r[key] });
    $('records').replaceChildren(table([
      { title: 'No', cell: (r) => r.no },
      { title: 'Ngày', className: 'text date', cell: (r) => r.date },
      text('Người', 'owner'),
      text('Công việc', 'task'),
      { title: 'Phút', className: 'num', cell: (r) => r.minutes },
      text('Status', 'status'),
      text('Dự án', 'project'),
      { title: 'Kết quả', cell: (r) => r.result === 'VALID' ? 'VALID' : el('span', r.result, 'tag ' + r.result) },
      { title: 'Lý do', cell: (r) => {
        const box = el('div');
        for (const reason of r.reasons) box.append(el('div', reason));
        return box;
      } },
      { title: 'Duyệt', cell: (r) => el('span', decisionText(r), decisions.has(r.no) ? 'decision' : 'hint') },
    ], shown, 'Không có bản ghi nào.', (r) => r.result + (review.isExcluded(decisions, r.no) ? ' excluded' : '')));
  }

  function render() {
    const totals = review.reviewedTotals(result, decisions);
    renderSummary(totals);
    renderGroups('owners', 'Người', result.owners, totals.owners);
    renderGroups('projects', 'Dự án', result.projects, totals.projects);
    renderWarnings();
    renderErrors();
    renderRecords();
    const toReview = result.records.filter((r) => r.result !== 'VALID').length;
    $('progress').textContent = `Đã duyệt ${decisions.size}/${toReview} bản ghi cảnh báo và lỗi.`;
    $('export-issues').disabled = toReview === 0;
    $('export-log').disabled = decisions.size === 0;
  }

  // ---- Xuất CSV ----

  function download(name, rows) {
    const quote = (value) => '"' + String(value).replace(/"/g, '""') + '"';
    // BOM giúp Excel đọc đúng tiếng Việt.
    const csv = '\ufeff' + rows.map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n';
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = el('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const FIELDS = ['date', 'owner', 'task', 'minutes', 'status', 'project'];

  function exportIssues() {
    const issues = result.records.filter((r) => r.result !== 'VALID');
    download('workpulse-loi-canh-bao.csv', [
      ['no', 'result', 'reasons', ...FIELDS],
      ...issues.map((r) => [r.no, r.result, r.reasons.join(' '), ...FIELDS.map((f) => r[f])]),
    ]);
  }

  function exportLog() {
    download('workpulse-nhat-ky-quyet-dinh.csv', [
      ['no', ...FIELDS, 'result', 'decision', 'reason'],
      ...review.decisionLog(result, decisions).map((r) => [r.no, ...FIELDS.map((f) => r[f]), r.result, ACTION_NAMES[r.action], r.reason]),
    ]);
  }

  // ---- Sự kiện ----

  $('paste').addEventListener('click', () => {
    const open = $('paste-panel').hidden;
    showPaste(open);
    if (open) $('csv').focus();
  });
  $('analyze').addEventListener('click', run);
  $('sample').addEventListener('click', () => load(SAMPLE));
  $('clear').addEventListener('click', () => load(''));
  $('file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const text = await file.text();
    event.target.value = ''; // để mở lại được cùng một file
    load(text);
  });
  $('limit-form').addEventListener('submit', (event) => {
    event.preventDefault();
    applyLimit();
  });
  $('trace-clear').addEventListener('click', () => {
    trace = null;
    renderRecords();
  });
  $('export-issues').addEventListener('click', exportIssues);
  $('export-log').addEventListener('click', exportLog);

  run();
})();
