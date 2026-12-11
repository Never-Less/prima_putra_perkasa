const { ensure, date } = require("./rules");
function occurrences(schedule, from, to) {
  date(from);
  date(to);
  ensure(
    from <= to && Number(to.slice(0, 4)) - Number(from.slice(0, 4)) <= 10,
    "date.invalid",
  );
  date(schedule.startDate); date(schedule.endDate);
  const start = schedule.startDate > from ? schedule.startDate : from;
  const end = schedule.endDate < to ? schedule.endDate : to;
  const frequency = schedule.frequency || "monthly", interval = schedule.interval ?? 1;
  ensure(["daily", "weekly", "monthly", "yearly"].includes(frequency) && Number.isInteger(interval) && interval >= 1 && interval <= 365, "input.invalid");
  const result = [], day = Number(schedule.startDate.slice(8));
  const anchor = Date.parse(schedule.startDate), startMs = Date.parse(start);
  const anchorYear = Number(schedule.startDate.slice(0, 4)), anchorMonth = Number(schedule.startDate.slice(5, 7));
  if (["daily", "weekly"].includes(frequency)) {
    const step = interval * (frequency === "weekly" ? 7 : 1) * 86400000;
    for (let at = anchor + Math.max(0, Math.ceil((startMs - anchor) / step)) * step; at <= Date.parse(end); at += step)
      result.push(new Date(at).toISOString().slice(0, 10));
  } else {
    const step = interval * (frequency === "yearly" ? 12 : 1);
    const offset = (Number(start.slice(0, 4)) - anchorYear) * 12 + Number(start.slice(5, 7)) - anchorMonth;
    for (let index = Math.max(0, Math.floor(offset / step)); ; index++) {
      const first = new Date(Date.UTC(anchorYear, anchorMonth - 1 + index * step, 1));
      const year = first.getUTCFullYear(), month = first.getUTCMonth() + 1;
      if (year > 9999) break;
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const at = `${year}-${String(month).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
      if (at > end) break;
      if (at >= start) result.push(at);
    }
  }
  return result;
}
function distributeAnnual(total) {
  return Array.from(
    { length: 12 },
    (_, i) => total / 12n + (BigInt(i) < total % 12n ? 1n : 0n),
  );
}
module.exports = { occurrences, distributeAnnual };
