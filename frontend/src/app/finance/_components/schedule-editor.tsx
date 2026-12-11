"use client";
import { useState } from "react";
import { AppDateInput } from "../../_components/app-date-input";
import { useI18n } from "../../_i18n/provider";
import { useUnsavedChangesWarning } from "../../_hooks/use-unsaved-changes-warning";
import type { Schedule } from "../_lib/finance";
import type { SaveFinance } from "./payment-detail";
export function ScheduleEditor({ schedule, busy, onSave }: { schedule: Schedule; busy: boolean; onSave: SaveFinance }) {
  const { t } = useI18n();
  const initial = { name: schedule.name, startDate: schedule.startDate, endDate: schedule.endDate, frequency: schedule.frequency || "monthly", interval: schedule.interval || 1, isActive: schedule.isActive };
  const [values, setValues] = useState(initial);
  useUnsavedChangesWarning(!busy && JSON.stringify(values) !== JSON.stringify(initial), t("common.unsavedChangesWarning"));
  return <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (event) => { event.preventDefault(); await onSave(`/schedules/${schedule._id}`, { ...values, revision: schedule.revision || 0 }, "PUT"); }}>
    <label className="grid gap-1 text-sm">{t("finance.name")}<input className="erp-field" value={values.name} required maxLength={150} onChange={(event) => setValues((all) => ({ ...all, name: event.target.value }))} /></label>
    <label className="grid gap-1 text-sm">{t("finance.frequency")}<select className="erp-field" value={values.frequency} onChange={(event) => setValues((all) => ({ ...all, frequency: event.target.value }))}>{["daily", "weekly", "monthly", "yearly"].map((value) => <option key={value} value={value}>{t("finance.frequency." + value)}</option>)}</select></label>
    <label className="grid gap-1 text-sm">{t("finance.interval")}<input type="number" className="erp-field" required min={1} max={365} value={values.interval} onChange={(event) => setValues((all) => ({ ...all, interval: Number(event.target.value) }))} /></label>
    {(["startDate", "endDate"] as const).map((key) => <label className="grid gap-1 text-sm" key={key}>{t("finance." + key)}<AppDateInput className="erp-field" required value={values[key]} onValueChange={(value) => setValues((all) => ({ ...all, [key]: value }))} /></label>)}
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={values.isActive} onChange={(event) => setValues((all) => ({ ...all, isActive: event.target.checked }))} />{t("finance.isActive")}</label>
    <p className="text-sm text-slate-500 sm:col-span-2">{t("finance.scheduleEditHint")}</p>
    <button className="erp-button-primary justify-self-start" disabled={busy}>{t("finance.save")}</button>
  </form>;
}
