"use client";
import { Archive, CheckCheck, CircleCheck, Clock3, RotateCcw } from "lucide-react";
import { useI18n } from "../../_i18n/provider";
export function StatusBadge({ state }: { state: string }) {
  const { t } = useI18n();
  const Icon = state === "draft" ? Clock3 : state === "reversed" ? RotateCcw
    : ["deleted", "inactive"].includes(state) ? Archive
    : state === "reconciled" ? CheckCheck : CircleCheck;
  return <span className={"finance-status finance-status--" + state}>
    <Icon aria-hidden="true" size={14} />
    {t(["active", "inactive"].includes(state) ? "finance." + state : "finance.state." + state)}
  </span>;
}
