"use client";
import { LoadingLabel } from "../../_components/api-loading-state";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AppDateInput } from "../../_components/app-date-input";
import { useUnsavedChangesWarning } from "../../_hooks/use-unsaved-changes-warning";
import { dataProvider } from "../../_lib/admin-data";
import { useI18n } from "../../_i18n/provider";
import { decimal, jakartaToday, money, units, type Journal, type OpenItem, type Payment } from "../_lib/finance";
import { useFinanceConfirmation } from "./finance-confirmation";

export type SaveFinance = (path: string, body: unknown, method?: string, close?: boolean) => Promise<boolean>;
type Detail = { payment: Payment; journal: Journal; items: (OpenItem & { allocated: string; available: string })[] };
export function PaymentDetail({ id, canWrite, canAdmin, busy, onSave, journalHref }: {
  id: string; canWrite: boolean; canAdmin: boolean; busy: boolean; onSave: SaveFinance; journalHref: (id: string) => string;
}) {
  const { t, locale } = useI18n(), confirm = useFinanceConfirmation();
  const [data, setData] = useState<Detail | null>(null), [failed, setFailed] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [at, setAt] = useState(jakartaToday), [reason, setReason] = useState("");
  const baseline = useRef("");
  useUnsavedChangesWarning(Boolean(data) && JSON.stringify(values) !== baseline.current && !busy, t("common.unsavedChangesWarning"));
  useEffect(() => {
    let active = true;
    dataProvider.request<Detail>(`/api/finance/payments/${id}`, { cache: "no-store" }).then((next) => {
      if (!active) return;
      const amounts = Object.fromEntries(next.items.map((item) => [item._id, item.allocated]));
      baseline.current = JSON.stringify(amounts); setValues(amounts); setData(next);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id]);
  if (failed) return <p role="alert">{t("finance.error.server.failed")}</p>;
  if (!data) return <p role="status">{<LoadingLabel />}</p>;
  const { payment, journal, items } = data;
  let allocated = BigInt(0), valid = true;
  try {
    for (const item of items) {
      const amount = units(values[item._id] || "0"); allocated += amount;
      if (amount < BigInt(0) || amount > units(item.available)) valid = false;
    }
    if (allocated > units(payment.amount)) valid = false;
  } catch { valid = false; }
  const editable = canWrite && !payment.canceledOn && journal.state === "posted";
  return <div className="space-y-5">
    <div><h3 className="font-semibold">{payment.reference} · {payment.partyName}</h3><p className="mt-2">{t("finance.amount")}: Rp {money(payment.amount, locale)}</p>
      <Link className="text-blue-600" href={journalHref(payment.journalId)}>{t("finance.openJournal")}</Link>
      {payment.creditAmountMinor && <p>{t("finance.creditNote")}: Rp {money(decimal(BigInt(payment.creditAmountMinor)),locale)} · {t("finance.refundAmount")}: Rp {money(decimal(BigInt(payment.refundAmountMinor||"0")),locale)}</p>}
      {payment.refundJournalId && <Link className="ml-3 text-blue-600" href={journalHref(payment.refundJournalId)}>{t("finance.refundJournal")}</Link>}
      {payment.canceledOn && <p className="mt-2 text-red-600">{t("finance.paymentCanceled")} · {payment.canceledOn} · {payment.cancellationReason}</p>}
      {payment.reversalJournalId && <Link className="ml-3 text-blue-600" href={journalHref(payment.reversalJournalId)}>{t("finance.reversalJournal")}</Link>}
    </div>
    <p className="text-sm text-slate-500">{t("finance.reallocateHint")}</p>
    <form className="space-y-4" onSubmit={async (event) => {
      event.preventDefault();
      if (editable && valid) await onSave(`/payments/${id}/allocations`, { revision: payment.revision || 0, allocationDate: at, reason,
        allocations: items.map((item) => ({ openItemId: item._id, amount: values[item._id] || "0" })) }, "PUT", false);
    }}>
      <div className="finance-table-scroll"><table className="w-full"><thead><tr>{["reference", "available", "allocated"].map((key) => <th className="text-left" key={key}>{t("finance." + key)}</th>)}</tr></thead>
        <tbody>{items.map((item) => <tr key={item._id}><td>{item.reference}</td><td>{money(item.available, locale)}</td><td><input aria-label={`${t("finance.allocated")} ${item.reference}`} className="erp-field w-40" inputMode="decimal" value={values[item._id] || ""} disabled={!editable || busy} onChange={(event) => setValues((all) => ({ ...all, [item._id]: event.target.value }))} /></td></tr>)}</tbody></table></div>
      <p aria-live="polite">{t("finance.unapplied")}: Rp {money(decimal(units(payment.amount) - allocated), locale)}</p>
      {editable && <>
        <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1 text-sm">{t("finance.effectiveDate")}<AppDateInput className="erp-field" value={at} onValueChange={setAt} required /></label>
          <label className="grid gap-1 text-sm">{t("finance.reason")}<input className="erp-field" value={reason} maxLength={500} required onChange={(event) => setReason(event.target.value)} /></label></div>
        {!valid && <p role="alert" className="text-red-600">{t("finance.error.allocation.excess")}</p>}
        <div className="flex flex-wrap gap-3"><button className="erp-button-primary" disabled={busy || !valid || !reason.trim()}>{t("finance.saveAllocations")}</button>
          {canAdmin && journal.sourceType === "payment" && <button type="button" className="erp-button text-red-600" disabled={busy || !reason.trim()} onClick={async () => {
            if (await confirm(t("finance.confirmCancelPayment"), { variant: "danger", title: t("finance.cancelPayment") }))
              await onSave(`/payments/${id}/cancel`, { revision: payment.revision || 0, postingDate: at, reason }, "POST", false);
          }}>{t("finance.cancelPayment")}</button>}
        </div>
      </>}
    </form>
  </div>;
}
