import { useI18n } from "../../_i18n/provider";
import type { SalesOrderWorkflowStatus, PurchaseOrderFormState } from "../_lib/purchase-order";

import { workflowStatusOptions } from "../_lib/purchase-order";

type Fields = Pick<PurchaseOrderFormState, "workflowStatus" | "statusReason">;

export function StatusFields({ value, onChange, automatic }: {
  value: Fields;
  onChange: (fields: Fields) => void;
  automatic: SalesOrderWorkflowStatus;
}) {
  const { t } = useI18n();
  const archived = value.workflowStatus === "archived";
  const input = "mt-1 block w-full rounded-lg border border-amber-200 bg-white px-3 py-2 dark:border-amber-800 dark:bg-slate-800";
  return (
    <div className="space-y-2 text-sm text-slate-700 dark:text-slate-200 sm:col-span-2">
      <label className="block">
        {t("field.workflowStatus")}
        <select className={input} value={value.workflowStatus} onChange={event => onChange({
          workflowStatus: event.target.value as SalesOrderWorkflowStatus, statusReason: "",
        })}>
          {workflowStatusOptions.map(status => (
            <option key={status} value={status}>{t(`salesOrderDashboard.status.${status}`)}</option>
          ))}
        </select>
      </label>
      {archived ? <label className="block">
        {t("salesOrderDashboard.archiveReason")} *
        <textarea required maxLength={500} className={input} value={value.statusReason}
          onChange={event => onChange({ ...value, statusReason: event.target.value })} />
      </label> : <p className="text-xs text-amber-700 dark:text-amber-300">
        {t("purchaseOrder.form.workflowStatusHint", { automaticStatus: t(`salesOrderDashboard.status.${automatic}`) })}
      </p>}
    </div>
  );
}
