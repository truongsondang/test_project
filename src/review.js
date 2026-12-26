(function () {
  'use strict';

  // Quyết định duyệt: Map từ số thứ tự bản ghi sang { action, reason }.
  // action: KEEP hoặc EXCLUDE cho WARNING, SEEN cho ERROR.
  // Bản ghi không có trong Map là chưa duyệt; WARNING chưa duyệt vẫn được tính.

  const MIN_REASON_LENGTH = 10;
  const MIN_REASON_WORDS = 2;

  function requireResult(result, no, expected) {
    const record = result.records.find((r) => r.no === no);
    if (!record || record.result !== expected) throw new Error(`Thao tác này chỉ dành cho bản ghi ${expected}.`);
  }

  // Đoán theo hình dạng chữ (tiếng Việt hoặc tiếng Anh), không hiểu nghĩa.
  function looksLikeWord(word) {
    const plain = word.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
    return plain.length >= 2
      && /[aeiouy]/.test(plain)
      && !/[^aeiouy]{5}/.test(plain) // quá nhiều phụ âm liền nhau
      && !/(.)\1\1/.test(plain) // aaa
      && !/^(.+)\1+$/.test(plain) // haha, abcabc
      && !/qwe|asd|zxc|uiop|jkl/.test(plain); // gõ bừa theo hàng phím
  }

  // Trả về lý do đã chuẩn hóa khoảng trắng; báo lỗi nếu không đạt.
  function checkReason(text) {
    const reason = text.normalize('NFC').trim().replace(/\s+/g, ' ');
    if (reason === '') throw new Error('Phải nhập lý do khi loại bản ghi.');
    if (reason.length < MIN_REASON_LENGTH) throw new Error(`Lý do quá ngắn: cần ít nhất ${MIN_REASON_LENGTH} ký tự.`);
    const words = new Set((reason.toLowerCase().match(/\p{L}+/gu) || []).filter(looksLikeWord));
    if (words.size < MIN_REASON_WORDS) {
      throw new Error(`Lý do cần ít nhất ${MIN_REASON_WORDS} từ khác nhau có nghĩa, không chỉ gồm số hay ký tự gõ bừa.`);
    }
    return reason;
  }

  function exclude(result, decisions, no, reason) {
    requireResult(result, no, 'WARNING');
    return new Map(decisions).set(no, { action: 'EXCLUDE', reason: checkReason(reason) });
  }

  function keep(result, decisions, no) {
    requireResult(result, no, 'WARNING');
    return new Map(decisions).set(no, { action: 'KEEP', reason: '' });
  }

  // Chỉ lưu trạng thái: ERROR không bao giờ được tính.
  function markSeen(result, decisions, no) {
    requireResult(result, no, 'ERROR');
    return new Map(decisions).set(no, { action: 'SEEN', reason: '' });
  }

  function isExcluded(decisions, no) {
    return decisions.has(no) && decisions.get(no).action === 'EXCLUDE';
  }

  // Sau khi đổi ngưỡng: bỏ quyết định của bản ghi không còn cảnh báo.
  function carryOver(result, decisions) {
    const reviewable = new Set(result.records.filter((r) => r.result !== 'VALID').map((r) => r.no));
    return new Map([...decisions].filter(([no]) => reviewable.has(no)));
  }

  function undo(decisions, no) {
    const next = new Map(decisions);
    next.delete(no);
    return next;
  }

  // Tổng đã duyệt = tổng gốc trừ các bản ghi bị loại.
  function reviewedTotals(result, decisions) {
    const excluded = result.records.filter((r) => isExcluded(decisions, r.no));
    const removedFrom = (numbers) => excluded
      .filter((r) => numbers.includes(r.no))
      .reduce((sum, r) => sum + r.minutes, 0);
    const review = (group) => ({ label: group.label, minutes: group.minutes - removedFrom(group.records) });

    return {
      minutes: result.summary.minutes - removedFrom(excluded.map((r) => r.no)),
      owners: result.owners.map(review),
      projects: result.projects.map(review),
    };
  }

  function decisionLog(result, decisions) {
    return result.records
      .filter((r) => decisions.has(r.no))
      .map((r) => ({ ...r, ...decisions.get(r.no) }));
  }

  const api = { exclude, keep, markSeen, undo, isExcluded, carryOver, reviewedTotals, decisionLog };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    globalThis.review = api;
  }
})();
