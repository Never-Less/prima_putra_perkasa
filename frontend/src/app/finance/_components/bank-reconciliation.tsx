"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useI18n } from "../../_i18n/provider";
import { useUnsavedChangesWarning } from "../../_hooks/use-unsaved-changes-warning";
import { decimal, money, units, type Account, type Register, type StatementDetail } from "../_lib/finance";
import { useFinanceConfirmation } from "./finance-confirmation";
import type { SaveFinance } from "./payment-detail";

export function BankReconciliation({ data, candidates, accounts, busy, canWrite, canAdmin, journalHref, onSave }: {
  data: StatementDetail; candidates: Register["rows"]; accounts: Account[]; busy: boolean; canWrite: boolean; canAdmin: boolean;
  journalHref: (id: string) => string; onSave: SaveFinance;
}) {
  const { t, locale } = useI18n(), confirm = useFinanceConfirmation();
  const { statement, lines, summary } = data;
  const manual = statement.mode === "manual", editable = canWrite && statement.state === "draft";
  const initial = lines.filter((line) => line.journalId).map((line) => `${line.journalId}:${line.lineIndex}`).sort();
  const [selected, setSelected] = useState<string[]>(initial), [choices, setChoices] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const baseline = useRef(JSON.stringify(initial));
  const dirty = JSON.stringify([...selected].sort()) !== baseline.current;
  useUnsavedChangesWarning(manual && dirty && !busy, t("common.unsavedChangesWarning"));
  const amount = (value: string) => `Rp ${money(value, locale)}`;
  const eligible = candidates.filter((row) => (!row.reservedByStatementId || row.reservedByStatementId === statement._id) && (row.reconcileState !== "y" || row.reservedByStatementId === statement._id));
  const selectedBalance = BigInt(statement.openingMinor) + eligible.filter((row) => selected.includes(`${row.journalId}:${row.lineIndex}`)).reduce((sum, row) => sum + units(row.debit) - units(row.credit), BigInt(0));
  const difference = manual ? selectedBalance - BigInt(statement.closingMinor) : BigInt(summary.reconciliationDifference);
  const cards = [
    ["opening", decimal(BigInt(statement.openingMinor))], ["closing", decimal(BigInt(statement.closingMinor))],
    ["selectedBalance", manual ? decimal(selectedBalance) : decimal(BigInt(summary.reconciledBalance))],
    ["difference", decimal(difference)], ["outstandingBalance", decimal(BigInt(summary.outstandingBalance))],
  ];
  return <div className="space-y-5">
    <p>{statement.reference} · {t(`finance.state.${statement.state}`)}</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([key, value]) => <div key={key} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700"><p className="text-xs text-slate-500">{t("finance." + key)}</p><p className="mt-1 font-semibold">{amount(value)}</p></div>)}</div>
    <p className="text-sm text-slate-500">{t("finance.outstandingHint")}</p>
    {manual ? <>
      <p className="text-sm">{t("finance.selectReconcileHint")}</p>
      <div className="finance-table-scroll"><table className="w-full"><thead><tr>{["selected", "postingDate", "reference", "description", "amount", "reconcileState"].map((key) => <th className="text-left" key={key}>{t("finance." + key)}</th>)}</tr></thead>
        <tbody>{eligible.map((row) => {
          const key = `${row.journalId}:${row.lineIndex}`;
          return <tr key={key}><td><input type="checkbox" aria-label={`${t("finance.selected")} ${row.reference || row.description} ${row.postingDate}`} checked={selected.includes(key)} disabled={busy || !editable} onChange={(event) => setSelected((all) => event.target.checked ? [...all, key] : all.filter((id) => id !== key))} /></td><td>{row.postingDate}</td><td><Link className="text-blue-600" href={journalHref(row.journalId)}>{row.reference || "—"}</Link></td><td>{row.description}</td><td>{amount(decimal(units(row.debit) - units(row.credit)))}</td><td>{row.reconcileState || "n"}</td></tr>;
        })}</tbody></table></div>
      {editable && <button type="button" className="erp-button" disabled={busy || !dirty} onClick={() => void onSave(`/statements/${statement._id}/selections`, { selections: selected.map((key) => { const [journalId, index] = key.split(":"); return { journalId, lineIndex: Number(index) }; }) }, "PUT", false)}>{t("finance.saveSelections")}</button>}
    </> : <>
      <p className="text-sm">{t("finance.unmatched")}: {summary.unmatched}</p>
      <div className="finance-table-scroll"><table className="w-full"><thead><tr>{["postingDate", "reference", "description", "amount", "actions"].map((key) => <th className="text-left" key={key}>{t("finance." + key)}</th>)}</tr></thead>
        <tbody>{lines.map((row) => <tr key={row._id}><td>{row.date}</td><td>{row.reference}</td><td>{row.description}</td><td>{amount(row.amount)}</td><td>
          {row.journalId ? <div className="space-y-2"><Link className="text-blue-600" href={journalHref(row.journalId)}>{t("finance.matched")}</Link>{editable && <button className="erp-button block" disabled={busy} onClick={() => void onSave(`/statement-lines/${row._id}/unmatch`, {}, "POST", false)}>{t("finance.unmatch")}</button>}</div>
            : editable && <div className="grid min-w-64 gap-2">
              <select className="erp-field" aria-label={t("finance.matchTransaction")} value={choices[row._id] || ""} onChange={(event) => setChoices((all) => ({ ...all, [row._id]: event.target.value }))}>
                <option value="">{t("finance.choose")}</option>
                <optgroup label={t("finance.matchTransaction")}>{eligible.filter((item) => !item.reservedByStatementId && units(item.debit) - units(item.credit) === units(row.amount)).map((item) => <option key={`${item.journalId}:${item.lineIndex}`} value={`match:${item.journalId}:${item.lineIndex}`}>{item.postingDate} · {item.reference} · {item.description}</option>)}</optgroup>
                <optgroup label={t("finance.createBankTransaction")}>{accounts.filter((account) => account.isActive && !account.isPlaceholder && account._id !== statement.accountId && !["receivable", "payable"].includes(account.accountType)).map((account) => <option key={account._id} value={`record:${account._id}`}>{account.code} · {account.name}</option>)}</optgroup>
              </select>
              <button type="button" className="erp-button" disabled={busy || !choices[row._id]} onClick={async () => {
                const [action, id, index] = (choices[row._id] || "").split(":");
                if (action === "record") {
                  if (await confirm(t("finance.confirmRecordBank"))) await onSave(`/statement-lines/${row._id}/record`, { transferAccountId: id }, "POST", false);
                } else if (action === "match") await onSave(`/statement-lines/${row._id}/match`, { journalId: id, lineIndex: Number(index) }, "POST", false);
              }}>{t(choices[row._id]?.startsWith("record:") ? "finance.createBankTransaction" : "finance.match")}</button>
            </div>}
        </td></tr>)}</tbody></table></div>
    </>}
    {canAdmin && statement.state === "draft" && <button type="button" className="erp-button-primary" disabled={busy || dirty || !summary.canReconcile} onClick={async () => {
      if (await confirm(t("finance.confirmReconcile"))) await onSave(`/statements/${statement._id}/reconcile`, {}, "POST", false);
    }}>{t("finance.reconcile")}</button>}
    {editable && <div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm">{t("finance.reason")}<input className="erp-field" value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} /></label><button type="button" className="erp-button self-end text-red-600" disabled={busy || !reason.trim()} onClick={async () => {
      if (await confirm(t("finance.discardStatementHint"), { variant: "danger" })) await onSave(`/statements/${statement._id}`, { reason }, "DELETE");
    }}>{t("finance.discardStatement")}</button></div>}
    {canAdmin && statement.state === "reconciled" && <div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm">{t("finance.reason")}<input className="erp-field" value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} /></label><button type="button" className="erp-button self-end" disabled={busy || !reason.trim()} onClick={async () => {
      if (await confirm(t("finance.reopenReconcileHint"))) await onSave(`/statements/${statement._id}/reopen`, { reason }, "POST", false);
    }}>{t("finance.reopenReconcile")}</button></div>}
  </div>;
}
