const { createHash } = require("node:crypto");
const { ensure, date, text } = require("./rules");
const { minor } = require("./money");
function signed(value) {
  ensure(typeof value === "string", "money.invalid");
  return value.startsWith("-") ? -minor(value.slice(1)) : minor(value);
}
// Deliberately narrow normalized bank format. Never guess the meaning of a bank's debit/credit columns.
function parseStatement(csv, accountId) {
  ensure(typeof csv === "string" && csv.length <= 80000, "bank.csv");
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  const source = csv.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  for (let i = 0; i <= source.length; i++) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        ensure(quoted || field === "", "bank.csv");
        quoted = !quoted;
      }
    } else if (
      !quoted &&
      (char === "," || char === "\n" || char === undefined)
    ) {
      row.push(field);
      field = "";
      if (char !== ",") {
        if (row.some((c) => c !== "")) rows.push(row);
        row = [];
      }
    } else if (char !== undefined) field += char;
  }
  ensure(
    !quoted &&
      rows.length >= 2 &&
      rows.length <= 501 &&
      rows[0].join(",") === "date,reference,description,amount",
    "bank.csv",
  );
  const seen = new Set();
  return rows.slice(1).map((cells) => {
    ensure(cells.length === 4, "bank.csv");
    const [at, ref, description, amount] = cells;
    date(at);
    text(ref, 150);
    text(description, 500, false);
    const value = signed(amount);
    ensure(value !== 0n, "bank.csv");
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify([
          String(accountId),
          at,
          ref.trim(),
          description.trim(),
          String(value),
        ]),
      )
      .digest("hex");
    ensure(!seen.has(fingerprint), "source.duplicate", 409);
    seen.add(fingerprint);
    return {
      date: at,
      reference: ref.trim(),
      description: description.trim(),
      signedMinor: String(value),
      fingerprint,
    };
  });
}
function matchLine(statement, journal, lineIndex) {
  const line = journal.lines[lineIndex];
  ensure(
    statement &&
      ["posted", "reversed"].includes(journal.state) && !journal.deletedAt && !journal.isVoided &&
      line &&
      String(statement.accountId) === String(line.accountId),
    "bank.match",
  );
  ensure(
    BigInt(statement.signedMinor) ===
      BigInt(line.debitMinor) - BigInt(line.creditMinor),
    "bank.match",
  );
}
function reconciliationSummary(statement, lines, ledgerClosing) {
  const unmatched = lines.filter((line) => !line.journalId).length;
  const selected = lines.filter((line) => line.journalId).reduce((sum, line) => sum + BigInt(line.signedMinor), 0n);
  const reconciledBalance = BigInt(statement.openingMinor) + selected;
  const reconciliationDifference = reconciledBalance - BigInt(statement.closingMinor);
  const statementDifference =
    statement.mode === "manual" ? 0n : BigInt(statement.openingMinor) +
    lines.reduce((s, l) => s + BigInt(l.signedMinor), 0n) -
    BigInt(statement.closingMinor);
  const ledgerDifference = ledgerClosing - BigInt(statement.closingMinor);
  return {
    unmatched,
    statementDifference: String(statementDifference),
    ledgerDifference: String(ledgerDifference),
    reconciledBalance: String(reconciledBalance),
    reconciliationDifference: String(reconciliationDifference),
    outstandingBalance: String(ledgerClosing - reconciledBalance),
    canReconcile:
      unmatched === 0 && statementDifference === 0n && reconciliationDifference === 0n,
  };
}
module.exports = { signed, parseStatement, matchLine, reconciliationSummary };
