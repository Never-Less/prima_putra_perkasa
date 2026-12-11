"use client";
import Link from "next/link";
import Select from "react-select";
import { ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { AppDateInput } from "../../_components/app-date-input";
import { useI18n } from "../../_i18n/provider";
import { JournalActions } from "./journal-actions";
import { StatusBadge } from "./status-badge";
import { decimal, displayDate, jakartaToday, money, units, type Account, type Journal, type JournalLine, type Register } from "../_lib/finance";

type Props = {
  accounts: Account[]; accountId: string; rows: Register["rows"]; journals: Journal[];
  canWrite: boolean; canAdmin: boolean; busy: boolean; error?: string;
  accountHref: (id: string) => string; journalHref: (id: string) => string;
  onSave: (path: string, body: unknown, method?: string, close?: boolean) => Promise<boolean>;
};
export function LedgerTable({ accounts, accountId, rows, journals, canWrite, canAdmin, busy, error: saveError, accountHref, journalHref, onSave }: Props) {
  const { t, locale } = useI18n();
  const [entry, setEntry] = useState({
    postingDate: jakartaToday(), reference: "", description: "", fromAccountId: "", toAccountId: "",
    transferAccountId: "", debit: "", credit: "", amount: "", cashFlowCategory: "unclassified",
  });
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [error, setError] = useState("");
  const [quickEntry, setQuickEntry] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const allowed = accounts.filter((a) => a.isActive && !a.isPlaceholder && !["receivable", "payable"].includes(a.accountType));
  const writable = canWrite && (!accountId || allowed.some((a) => a._id === accountId));
  const set = (name: keyof typeof entry, value: string) => setEntry((e) => ({ ...e, [name]: value }));
  const amount = (value: string) => <span className="finance-money"><span>Rp</span><span>{money(value, locale)}</span></span>;
  const accountLinks = (ids: string[]) => <div className="space-y-1">{ids.map((id) => {
    const a = accounts.find((item) => item._id === id);
    return <Link key={id} href={accountHref(id)} className="text-blue-600 block hover:underline">{a ? a.code + " · " + a.name : id}</Link>;
  })}</div>;
  const field = (name: "reference" | "description" | "debit" | "credit" | "amount") => <label>
    <span>{t("finance." + name)}</span>
    <input className="erp-field" value={entry[name]} inputMode={["debit", "credit", "amount"].includes(name) ? "decimal" : "text"}
      onChange={(e) => set(name, e.target.value)} />
  </label>;
  const selectAccount = (name: "transferAccountId" | "fromAccountId" | "toAccountId") => {
    const options = allowed.filter((a) => name !== "transferAccountId" || a._id !== accountId).map((a) => ({ value: a._id, label: a.code + " · " + a.name }));
    return <label><span>{t("finance." + name)}</span><Select inputId={"register-" + name} aria-label={t("finance." + name)}
      classNamePrefix="finance-select" options={options} value={options.find((a) => a.value === entry[name]) || null}
      onChange={(option) => set(name, option?.value || "")} placeholder={t("finance.choose")} noOptionsMessage={() => t("finance.empty")} isSearchable isClearable required /></label>;
  };
  async function submit() {
    setError("");
    try {
      const debit = units(accountId ? entry.debit || "0" : entry.amount || "0"), credit = units(accountId ? entry.credit || "0" : "0");
      if (!((debit > BigInt(0) && credit === BigInt(0)) || (credit > BigInt(0) && debit === BigInt(0)))) {
        setError(t("finance.error.journal.direction")); return;
      }
      const selected = accountId || entry.toAccountId, transfer = accountId ? entry.transferAccountId : entry.fromAccountId;
      if (!selected || !transfer || selected === transfer) { setError(t("finance.error.register.sameAccount")); return; }
      if (!entry.postingDate) { setError(t("finance.error.input.invalid")); return; }
      if (await onSave("/register-entries", { ...entry, accountId: selected, transferAccountId: transfer, debit: decimal(debit), credit: decimal(credit), idempotencyKey: key }, "POST", false)) {
        setKey(crypto.randomUUID());
        setEntry((e) => ({ ...e, reference: "", description: "", amount: "", debit: "", credit: "" }));
      }
    } catch { setError(t("finance.error.money.invalid")); }
  }
  const headers = accountId
    ? ["postingDate", "transaction", "transferAccountId", "debit", "credit", "balance", "reconcileState", "state", "actions"]
    : ["postingDate", "transaction", "accountMovement", "totalDebit", "totalCredit", "state", "actions"];
  const numeric = new Set(["debit", "credit", "balance", "totalDebit", "totalCredit"]);
  const toggle = (id: string, reference: string) => <button type="button" className="erp-icon-button"
    aria-label={t(expanded.has(id) ? "finance.hideSplits" : "finance.showSplits") + " · " + reference}
    title={t(expanded.has(id) ? "finance.hideSplits" : "finance.showSplits")}
    aria-expanded={expanded.has(id)} aria-controls={"splits-" + id}
    onClick={() => setExpanded((all) => { const next = new Set(all); if (next.has(id)) next.delete(id); else next.add(id); return next; })}>
    {expanded.has(id) ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
  </button>;
  const transaction = (id: string, description: string, reference: string, selectedAccount?: string) => <div>
    <Link className="finance-transaction-link" href={journalHref(id)}>{description || t("finance.transaction")}<span>{reference || "—"}</span></Link>
    {selectedAccount && selectedAccount !== accountId && <div className="mt-1 text-xs">{accountLinks([selectedAccount])}</div>}
  </div>;
  const display: { id: string; lines: JournalLine[]; cells: ReactNode[] }[] = accountId
    ? rows.map((r) => ({
      id: r.journalId + ":" + r.lineIndex, lines: r.lines,
      cells: [
        displayDate(r.postingDate, locale), transaction(r.journalId, r.description, r.reference, r.accountId),
        <div key="transfer" className="finance-account-direction">{r.isSplit && <span className="text-xs text-slate-500">{t("finance.splitTransaction")}</span>}{accountLinks(r.transferAccountIds)}</div>,
        amount(r.debit), amount(r.credit), amount(decimal(units(r.balance) * (["liability","payable","equity","income"].includes(accounts.find(a=>a._id===r.accountId)?.accountType || "") ? BigInt(-1) : BigInt(1)))),
        ["bank", "cash"].includes(accounts.find((a) => a._id === r.accountId)?.accountType || "") ? <button key="clear" type="button" className="erp-button" title={t("finance.reconcileStateHint")} disabled={busy || !canWrite || ["y", "v"].includes(r.reconcileState || "") || Boolean(r.reservedByStatementId)} onClick={() => void onSave(`/journals/${r.journalId}/lines/${r.lineIndex}/clear`, { state: r.reconcileState === "c" ? "n" : "c" }, "PATCH", false)}>{r.reconcileState || "n"}</button> : "—",
        <StatusBadge key="state" state={r.isVoided ? "voided" : r.state} />,
        <div key="actions" className="finance-row-actions">{toggle(r.journalId + ":" + r.lineIndex, r.reference)}</div>,
      ],
    }))
    : journals.map((j) => ({
      id: j._id, lines: j.lines,
      cells: [
        displayDate(j.postingDate, locale), transaction(j._id, j.description, j.reference),
        <div key="movement" className="finance-account-direction">
          <div><span>{t("finance.fromAccountShort")}</span>{accountLinks([...new Set(j.lines.filter((l) => units(l.credit) > BigInt(0)).map((l) => l.accountId))])}</div>
          <div><span>{t("finance.toAccountShort")}</span>{accountLinks([...new Set(j.lines.filter((l) => units(l.debit) > BigInt(0)).map((l) => l.accountId))])}</div>
        </div>,
        amount(decimal(j.lines.reduce((sum, l) => sum + units(l.debit), BigInt(0)))),
        amount(decimal(j.lines.reduce((sum, l) => sum + units(l.credit), BigInt(0)))),
        <StatusBadge key="state" state={j.deletedAt ? "deleted" : j.isVoided ? "voided" : j.state} />,
        <div key="actions" className="finance-row-actions">{toggle(j._id, j.reference)}
          <JournalActions journal={j} canAdmin={canAdmin} busy={busy} error={saveError} compact journalHref={journalHref(j._id)} onSave={onSave} />
        </div>,
      ],
    }));
  return <div>
    <div className="finance-table-tools">
      <details className="finance-table-help"><summary>{t("finance.howToRead")}</summary><p>{t(accountId ? "finance.registerScope" : "finance.journalScope")}</p></details>
      {writable && <button type="button" className="erp-button" aria-expanded={quickEntry} aria-controls="finance-quick-entry" onClick={() => setQuickEntry((value) => !value)}>
        {quickEntry ? <X size={16} /> : <Plus size={16} />}{t(quickEntry ? "finance.closeEntry" : "finance.quickEntry")}
      </button>}
    </div>
    {writable && quickEntry && <form id="finance-quick-entry" className="finance-entry" onSubmit={(event) => { event.preventDefault(); if (!busy) void submit(); }}>
      <div className="mb-4"><h3 className="font-semibold">{t("finance.newEntry")}</h3><p className="mt-1 text-sm text-slate-500">{t("finance.quickEntryHint")}</p></div>
      <div className="finance-entry-fields">
        <label><span>{t("finance.postingDate")}</span><AppDateInput className="erp-field" value={entry.postingDate} onValueChange={(value) => set("postingDate", value)} required /></label>
        {field("reference")}{field("description")}
        {accountId ? <>{selectAccount("transferAccountId")}{field("debit")}{field("credit")}</> : <>{selectAccount("fromAccountId")}{selectAccount("toAccountId")}{field("amount")}</>}
        <label><span>{t("finance.cashFlowCategory")}</span><select className="erp-field" value={entry.cashFlowCategory} onChange={(e) => set("cashFlowCategory", e.target.value)}>
          {["unclassified", "operating", "investing", "financing"].map((key) => <option key={key} value={key}>{t("finance." + key)}</option>)}
        </select></label>
      </div>
      <div className="finance-entry-actions">
        <button type="submit" className="erp-button erp-button-primary" disabled={busy}>{t("finance.recordTransaction")}</button>
        <span className="text-xs text-slate-500">{t("finance.recordImmediatelyHint")}</span>
      </div>
      {error && <p className="finance-entry-feedback" role="alert">{error}</p>}
    </form>}
    <div className="finance-table-scroll"><table className="w-full">
      <thead><tr>{headers.map((key) => <th key={key} className="text-left" data-numeric={numeric.has(key)}>{t("finance." + key)}</th>)}</tr></thead>
      <tbody>{display.map((row) => <Fragment key={row.id}>
        <tr>{row.cells.map((cell, index) => <td className="align-top" key={index} data-numeric={numeric.has(headers[index])}>{cell}</td>)}</tr>
        {expanded.has(row.id) && <tr id={"splits-" + row.id} className="bg-slate-50/60 dark:bg-slate-900/40"><td colSpan={headers.length}>
          <table className="w-full"><caption className="pb-3 text-left text-sm font-semibold">{t("finance.allSplits")}</caption>
            <thead><tr>{["accountId", "memo", "debit", "credit"].map((key) => <th className="text-left" key={key} data-numeric={numeric.has(key)}>{t("finance." + key)}</th>)}</tr></thead>
            <tbody>{row.lines.map((line, index) => <tr key={index}>
              <td>{accountLinks([line.accountId])}</td><td>{line.memo || "—"}</td><td>{amount(line.debit)}</td><td>{amount(line.credit)}</td>
            </tr>)}</tbody>
            <tfoot><tr><td colSpan={2}>{t("finance.splitTotals")}</td>
              <td>{amount(decimal(row.lines.reduce((sum, l) => sum + units(l.debit), BigInt(0))))}</td>
              <td>{amount(decimal(row.lines.reduce((sum, l) => sum + units(l.credit), BigInt(0))))}</td>
            </tr></tfoot>
          </table>
        </td></tr>}
      </Fragment>)}
      {!display.length && <tr><td colSpan={headers.length}><div className="finance-empty"><strong>{t("finance.noTransactions")}</strong><p>{t("finance.checkFiltersHint")}</p></div></td></tr>}
      </tbody>
    </table></div>
    {canWrite && accountId && !writable && <p className="px-6 py-4 text-sm text-slate-500">{t("finance.registerRestricted")}</p>}
  </div>;
}
