"use client";
import { useEffect, useState } from "react";
import { ConfirmationModal } from "../../_components/confirmation-modal";
import { AppDateInput } from "../../_components/app-date-input";
import { useI18n } from "../../_i18n/provider";
import { dataProvider } from "../../_lib/admin-data";
import { decimal, jakartaToday, money, units, type Account, type Journal } from "../_lib/finance";
import { useFinanceConfirmation } from "./finance-confirmation";
import type { SaveFinance } from "./payment-detail";

type Event = { _id: string; action: string; createdAt: string; details?: { revision?: number; reason?: string; previous?: { postingDate?: string; description?: string; reference?: string; lines?: { accountId: string; debitMinor: string; creditMinor: string }[] } } };
export function TransactionTools({ journal, accounts, canWrite, canAdmin, busy, onSave }: { journal: Journal; accounts: Account[]; canWrite: boolean; canAdmin: boolean; busy: boolean; onSave: SaveFinance }) {
  const { t, locale } = useI18n(), confirm = useFinanceConfirmation();
  const [tool, setTool] = useState(""), [at, setAt] = useState(jakartaToday), [reference, setReference] = useState("");
  const [kind, setKind] = useState("receivable"), [partyId, setPartyId] = useState(""), [control, setControl] = useState(""), [reason, setReason] = useState("");
  const [parties, setParties] = useState<{ id: string; label: string }[]>([]), [events, setEvents] = useState<Event[]>([]), [failed, setFailed] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  useEffect(() => {
    let active = true;
    dataProvider.request<{ events: Event[] }>(`/api/finance/transactions/${journal._id}/history`, { cache: "no-store" }).then((data) => { if (active) setEvents(data.events); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [journal._id, journal.revision]);
  useEffect(() => {
    if (tool !== "assign") return;
    let active = true;
    dataProvider.request<{ parties: { id: string; label: string }[] }>(`/api/finance/party-options?kind=${kind}`, { cache: "no-store" }).then((data) => { if (active) setParties(data.parties); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [kind, tool]);
  const bank = journal.lines.filter((line) => ["bank", "cash"].includes(accounts.find((account) => account._id === line.accountId)?.accountType || ""));
  const manual = journal.sourceType === "manual" && !journal.deletedAt;
  const source = ["invoice", "bill"].includes(journal.sourceType);
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-3">
      {canWrite && manual && journal.state === "posted" && <button type="button" className="erp-button" disabled={busy} onClick={()=>{setReason("");setTool(journal.isVoided?"unvoid":"void");}}>{t(journal.isVoided?"finance.unvoidTransaction":"finance.voidTransaction")}</button>}
      {journal.isVoided && <p role="status">{t("finance.voided")} · {journal.voidReason}</p>}
      {canWrite && !journal.deletedAt && !journal.isVoided && ["manual", "transfer"].includes(journal.sourceType) && <button type="button" className="erp-button" disabled={busy} onClick={() => setTool(tool === "duplicate" ? "" : "duplicate")}>{t("finance.duplicateTransaction")}</button>}
      {canWrite && manual && !journal.isVoided && journal.state === "posted" && journal.lines.length === 2 && bank.length === 1 && <button type="button" className="erp-button" disabled={busy} onClick={() => { setTool(tool === "assign" ? "" : "assign"); setKind(units(bank[0].debit) > BigInt(0) ? "receivable" : "payable"); }}>{t("finance.assignPayment")}</button>}
      {canAdmin && source && journal.state === "posted" && <button type="button" className="erp-button" disabled={busy} onClick={() => setTool(tool === "unpost" ? "" : "unpost")}>{t("finance.unpostSource")}</button>}
    </div>
    <ConfirmationModal isOpen={tool==="void" || tool==="unvoid"} title={t(tool==="unvoid"?"finance.unvoidTransaction":"finance.voidTransaction")}
      description={t("finance.confirmVoid")} confirmLabel="OK" cancelLabel={t("finance.cancelAction")}
      isLoading={busy} confirmDisabled={!reason.trim()} variant="warning" onCancel={()=>{if(!busy)setTool("");}}
      onConfirm={()=>{void (async()=>{if(reason.trim() && await onSave("/transactions/"+journal._id+"/"+tool,{revision:journal.revision||0,reason},"POST",false))setTool("");})();}}>
      <label className="grid gap-1">{t("finance.reason")}<textarea className="erp-field" value={reason} required maxLength={500} disabled={busy} onChange={event=>setReason(event.target.value)} /></label>
    </ConfirmationModal>
    {tool && !["void","unvoid"].includes(tool) && <form className="grid gap-4 rounded-lg border border-slate-200 p-4 sm:grid-cols-2 dark:border-slate-700" onSubmit={async (event) => {
      event.preventDefault();
      if (tool === "duplicate") await onSave(`/transactions/${journal._id}/duplicate`, { postingDate: at, reference, idempotencyKey: key });
      if (tool === "assign" && await confirm(t("finance.assignPaymentHint"))) await onSave(`/journals/${journal._id}/assign-payment`, { revision: journal.revision || 0, kind, partyId, controlAccountId: control, bankAccountId: bank[0]?.accountId, reason }, "POST", false);
      if (tool === "unpost" && await confirm(t("finance.unpostSourceHint"))) await onSave(`/journals/${journal._id}/unpost-source`, { revision: journal.revision || 0, reason }, "POST", false);
    }}>
      {tool === "duplicate" ? <>
        <label className="grid gap-1 text-sm">{t("finance.postingDate")}<AppDateInput className="erp-field" value={at} onValueChange={setAt} required /></label>
        <label className="grid gap-1 text-sm">{t("finance.reference")}<input className="erp-field" value={reference} maxLength={100} onChange={(event) => setReference(event.target.value)} /></label>
      </> : <>
        {tool === "assign" && <>
          <p className="text-sm sm:col-span-2">{t("finance.assignPaymentHint")}</p>
          <label className="grid gap-1 text-sm">{t("finance.partyId")}<select className="erp-field" required value={partyId} onChange={(event) => setPartyId(event.target.value)}><option value="">{t("finance.choose")}</option>{parties.map((party) => <option key={party.id} value={party.id}>{party.label}</option>)}</select></label>
          <label className="grid gap-1 text-sm">{t("finance.controlAccountId")}<select className="erp-field" required value={control} onChange={(event) => setControl(event.target.value)}><option value="">{t("finance.choose")}</option>{accounts.filter((account) => account.isActive && !account.isPlaceholder && account.accountType === kind).map((account) => <option key={account._id} value={account._id}>{account.code} · {account.name}</option>)}</select></label>
        </>}
        {tool === "unpost" && <p className="text-sm sm:col-span-2">{t("finance.unpostSourceHint")}</p>}
        <label className="grid gap-1 text-sm sm:col-span-2">{t("finance.reason")}<input className="erp-field" value={reason} maxLength={500} required onChange={(event) => setReason(event.target.value)} /></label>
      </>}
      <div className="flex gap-3 sm:col-span-2"><button type="submit" className="erp-button-primary" disabled={busy}>{t(tool === "void" ? "finance.voidTransaction" : tool === "unvoid" ? "finance.unvoidTransaction" : tool === "duplicate" ? "finance.duplicateTransaction" : tool === "assign" ? "finance.assignPayment" : "finance.unpostSource")}</button><button className="erp-button" type="button" disabled={busy} onClick={() => setTool("")}>{t("finance.cancelAction")}</button></div>
    </form>}
    <details className="rounded-lg border border-slate-200 p-4 dark:border-slate-700"><summary className="cursor-pointer font-medium">{t("finance.revisionHistory")} · {journal.revision || 0}</summary>
      {failed && <p role="alert">{t("finance.error.server.failed")}</p>}
      <ol className="mt-3 space-y-3">{events.map((event) => <li key={event._id} className="border-t border-slate-200 pt-3 text-sm dark:border-slate-700"><p>{new Date(event.createdAt).toLocaleString(locale === "en" ? "en-GB" : "id-ID")} · {t(`finance.audit.${event.action}`)}</p>{event.details?.reason && <p className="mt-1">{event.details.reason}</p>}
        {event.details?.previous && <details className="mt-2"><summary>{t("finance.previousVersion")}</summary><p className="mt-2">{event.details.previous.postingDate} · {event.details.previous.reference} · {event.details.previous.description}</p><ul>{event.details.previous.lines?.map((line, index) => <li key={index}>{accounts.find((account) => account._id === line.accountId)?.name || line.accountId} · {t("finance.debit")}: {money(decimal(BigInt(line.debitMinor)), locale)} · {t("finance.credit")}: {money(decimal(BigInt(line.creditMinor)), locale)}</li>)}</ul></details>}
      </li>)}</ol>
    </details>
  </div>;
}
