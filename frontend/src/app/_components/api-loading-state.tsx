"use client";

import { useI18n } from "../_i18n/provider";

type ApiLoadingStateProps = {
  label?: string;
  className?: string;
};

export function ApiLoadingState({ label, className = "" }: ApiLoadingStateProps) {
  const { t } = useI18n();

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 ${className}`}
    >
      <LoadingSpinner className="size-6" />
      <span>{label || t("common.loading")}</span>
    </div>
  );
}

export function LoadingSpinner({ className = "size-4" }: { className?: string }) {
  return <span aria-hidden="true" className={`ppp-spinner inline-block shrink-0 align-middle bg-contain bg-center bg-no-repeat ${className}`}
    style={{ backgroundImage: "url(/loading.gif)" }} />;
}

export function LoadingLabel() {
  const { t } = useI18n();
  return <span className="inline-flex items-center gap-2 align-middle" role="status">
    <LoadingSpinner />{t("common.loading")}
  </span>;
}
