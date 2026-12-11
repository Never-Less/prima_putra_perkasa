"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ConfirmationModal } from "../../_components/confirmation-modal";
import { useI18n } from "../../_i18n/provider";

type Options = { title?: string; confirmLabel?: string; variant?: "default" | "warning" | "danger" };
type Confirm = (description: string, options?: Options) => Promise<boolean>;
const Context = createContext<Confirm | null>(null);
export function FinanceConfirmationProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [request, setRequest] = useState<({ description: string } & Options) | null>(null);
  const pending = useRef<((result: boolean) => void) | null>(null);
  const finish = useCallback((result: boolean) => {
    const resolve = pending.current;
    pending.current = null;
    setRequest(null);
    resolve?.(result);
  }, []);
  const confirm = useCallback<Confirm>((description, options) => {
    pending.current?.(false);
    setRequest({ description, ...options });
    return new Promise<boolean>((resolve) => { pending.current = resolve; });
  }, []);
  const cancel = useCallback(() => finish(false), [finish]);
  useEffect(() => () => { pending.current?.(false); }, []);
  return <Context.Provider value={confirm}>
    {children}
    <ConfirmationModal isOpen={Boolean(request)} title={request?.title || t("finance.confirmAction")}
      description={request?.description || ""} confirmLabel={request?.confirmLabel || t("finance.continueAction")}
      cancelLabel={t("finance.cancelAction")} variant={request?.variant || "warning"}
      onConfirm={() => finish(true)} onCancel={cancel} />
  </Context.Provider>;
}
export function useFinanceConfirmation() {
  const confirm = useContext(Context);
  if (!confirm) throw new Error("Finance confirmation provider is missing");
  return confirm;
}
