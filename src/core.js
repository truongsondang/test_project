(function () {
  'use strict';

  const COLUMNS = ['date', 'owner', 'task', 'minutes', 'status', 'project'];
  const STATUSES = ['Todo', 'In Progress', 'Done', 'Blocked'];
  const DEFAULT_MAX_DAILY_MINUTES = 480;

  // Tách CSV thành các dòng, mỗi dòng là mảng trường. Dòng trống bị bỏ qua.
  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    let fieldQuoted = false; // trường hiện tại đã có ngoặc kép mở

    function endRow() {
      row.push(field);
      const isBlank = row.length === 1 && !fieldQuoted && field.trim() === '';
      if (!isBlank) rows.push(row);
      row = [];
      field = '';
      fieldQuoted = false;
    }

    // Bỏ BOM mà Excel thường thêm ở đầu file.
    for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c !== '"') {
          field += c;
        } else if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else if (c === '"' && !fieldQuoted && field.trim() === '') {
        // Bỏ khoảng trắng đứng trước ngoặc kép mở.
        field = '';
        inQuotes = true;
        fieldQuoted = true;
      } else if (c === ',') {
        row.push(field);
        field = '';
        fieldQuoted = false;
      } else if (c === '\n') {
        endRow();
      } else if (c === '\r' && text[i + 1] === '\n') {
        endRow();
        i++;
      } else {
        field += c;
      }
    }

    if (inQuotes) return { rows: [], error: 'Ngoặc kép không được đóng.' };
    endRow();
    return { rows, error: null };
  }

  // Trả về chuỗi mô tả lỗi, hoặc null nếu header đúng.
  function checkHeader(names) {
    const missing = COLUMNS.filter((c) => !names.includes(c));
    const extra = names.filter((n) => !COLUMNS.includes(n));
    const repeated = COLUMNS.filter((c) => names.indexOf(c) !== names.lastIndexOf(c));

    const problems = [];
    if (missing.length) problems.push('thiếu cột: ' + missing.join(', '));
    if (extra.length) problems.push('thừa cột: ' + extra.map((n) => n || '(không tên)').join(', '));
    if (repeated.length) problems.push('trùng cột: ' + repeated.join(', '));
    return problems.length ? 'Header sai: ' + problems.join('; ') + '.' : null;
  }

  function emptyResult(structureError) {
    return {
      ok: false,
      structureError,
      summary: { minutes: 0, minutesNoDup: 0, valid: 0, errors: 0, warnings: 0 },
      owners: [],
      projects: [],
      warnings: [],
      records: [],
    };
  }

  function squeeze(text) {
    return text.trim().replace(/\s+/g, ' ');
  }

  // Khóa so sánh: gộp khoảng trắng, không phân biệt hoa/thường.
  function keyOf(text) {
    return squeeze(text).toLowerCase();
  }

  function isRealDate(text) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!m) return false;
    const [year, month, day] = m.slice(1).map(Number);
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const days = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
  }

  // Chữ trong bản ghi giữ nguyên văn để truy vết; chỉ chuẩn hóa khi so sánh.
  function readRecord(fields, names, no) {
    const record = { no };
    for (const c of COLUMNS) record[c] = fields[names.indexOf(c)] ?? '';
    record.result = 'ERROR';
    record.reasons = [];

    if (fields.length !== COLUMNS.length) {
      const kind = fields.length < COLUMNS.length ? 'Thiếu' : 'Thừa';
      record.reasons.push(`${kind} trường: có ${fields.length}, cần ${COLUMNS.length}.`);
      return record;
    }

    const date = record.date.trim();
    const minutes = record.minutes.trim();
    const status = STATUSES.find((s) => s.toLowerCase() === keyOf(record.status));

    if (!isRealDate(date)) record.reasons.push('Ngày không hợp lệ (cần ngày có thật dạng YYYY-MM-DD).');
    for (const c of ['owner', 'task', 'project']) {
      if (record[c].trim() === '') record.reasons.push(`Trường ${c} rỗng.`);
    }
    if (!/^[0-9]+$/.test(minutes)) record.reasons.push('Số phút không hợp lệ (chỉ được gồm chữ số).');
    if (!status) record.reasons.push('Trạng thái không hợp lệ (cần ' + STATUSES.join(', ') + ').');
    if (record.reasons.length) return record;

    record.minutes = Number(minutes);
    record.status = status;
    record.result = 'VALID';
    return record;
  }

  // Gom bản ghi theo khóa, giữ thứ tự xuất hiện.
  function groupBy(records, getKey) {
    const groups = new Map();
    for (const r of records) {
      const key = getKey(r);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    }
    return [...groups.values()];
  }

  function sumMinutes(records) {
    return records.reduce((sum, r) => sum + r.minutes, 0);
  }

  function numbersOf(records) {
    return records.map((r) => r.no);
  }

  function findWarnings(valid, maxDailyMinutes) {
    const warnings = [];
    const repeats = new Set(); // bản ghi trùng, từ bản thứ hai trở đi

    function mark(record, reason) {
      record.result = 'WARNING';
      record.reasons.push(reason);
    }

    const taskKey = (r) => [r.date.trim(), keyOf(r.owner), keyOf(r.task), keyOf(r.project)];

    for (const group of groupBy(valid, (r) => JSON.stringify([...taskKey(r), r.minutes, r.status]))) {
      if (group.length < 2) continue;
      warnings.push({ type: 'DUPLICATE', records: numbersOf(group) });
      for (const r of group.slice(1)) {
        repeats.add(r);
        mark(r, `DUPLICATE: trùng với bản ghi ${group[0].no}.`);
      }
    }

    for (const group of groupBy(valid, (r) => JSON.stringify(taskKey(r)))) {
      const values = [...new Set(group.map((r) => r.minutes))];
      if (values.length < 2) continue;
      warnings.push({ type: 'CONFLICT', records: numbersOf(group) });
      for (const r of group) {
        mark(r, `CONFLICT: cùng ngày, người, việc, dự án nhưng số phút khác nhau (${values.join(', ')}).`);
      }
    }

    for (const group of groupBy(valid, (r) => JSON.stringify([r.date.trim(), keyOf(r.owner)]))) {
      const total = sumMinutes(group);
      if (total <= maxDailyMinutes) continue;
      warnings.push({ type: 'OVERLOAD', records: numbersOf(group) });
      for (const r of group) {
        mark(r, `OVERLOAD: tổng trong ngày ${total} phút, lớn hơn ${maxDailyMinutes}.`);
      }
    }

    return { warnings, repeats };
  }

  function analyze(csv, maxDailyMinutes = DEFAULT_MAX_DAILY_MINUTES) {
    const { rows, error } = parseCsv(csv);
    if (error) return emptyResult(error);
    if (rows.length === 0) return emptyResult('Chưa có dữ liệu: CSV rỗng.');

    const names = rows[0].map((n) => n.trim().toLowerCase());
    const headerError = checkHeader(names);
    if (headerError) return emptyResult(headerError);

    const records = rows.slice(1).map((fields, i) => readRecord(fields, names, i + 1));
    const valid = records.filter((r) => r.result === 'VALID');
    const { warnings, repeats } = findWarnings(valid, maxDailyMinutes);
    const withoutRepeats = (list) => list.filter((r) => !repeats.has(r));

    // records trong mỗi dòng tổng: số thứ tự các bản ghi tạo ra con số đó.
    const totalsBy = (column) => groupBy(valid, (r) => keyOf(r[column])).map((group) => ({
      label: squeeze(group[0][column]),
      count: group.length,
      minutes: sumMinutes(group),
      minutesNoDup: sumMinutes(withoutRepeats(group)),
      records: numbersOf(group),
    }));

    return {
      ok: true,
      structureError: null,
      summary: {
        minutes: sumMinutes(valid),
        minutesNoDup: sumMinutes(withoutRepeats(valid)),
        valid: valid.length,
        errors: records.length - valid.length,
        warnings: warnings.length,
      },
      owners: totalsBy('owner'),
      projects: totalsBy('project'),
      warnings,
      records,
    };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { analyze };
  } else {
    globalThis.analyze = analyze;
  }
})();
