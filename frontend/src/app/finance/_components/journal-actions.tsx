"use client";
import { useCallback, useId, useState } from "react";
import { ConfirmationModal } from "../../_components/confirmation-modal";
import { Trash2, Undo2 } from "lucide-react";
import { useI18n } from "../../_i18n/provider";
import type { Journal } from "../_lib/finance";
type Props = {
  journal: Journal;
  canAdmin: boolean;
  busy: boolean;
  error?: string;
  compact?: boolean;
  journalHref?: string;
  close?: boolean;
  onSave: (
    path: string,
    body: unknown,
    method?: string,
    close?: boolean,
  ) => Promise<boolean>;
};
export function JournalActions({
  journal,
  canAdmin,
  busy,
  error,
  compact = false,
  close = false,
  onSave,
}: Props) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [failed, setFailed] = useState(false);
  const reasonId = useId();
  const cancel = useCallback(() => {
    if (!busy) setIsOpen(false);
  }, [busy]);
  if (!canAdmin || journal.isVoided) return null;
  if (!["draft", "posted"].includes(journal.state) || journal.sourceType !== "manual") return null;
  const restoring = Boolean(journal.deletedAt);
  async function confirm() {
    if (busy || !reason.trim() || reason.trim().length > 500) return;
    setFailed(false);
    const saved = await onSave(
      `/transactions/${journal._id}${restoring ? "/restore" : ""}`,
      { reason: reason.trim(), revision: journal.revision || 0 },
      restoring ? "POST" : "DELETE",
      close,
    );
    if (saved) setIsOpen(false);
    else setFailed(true);
  }
  return (
    <>
    <button
      type="button"
      disabled={busy}
      title={t(restoring ? "finance.restoreJournal" : "finance.deleteJournal")}
      aria-label={t(restoring ? "finance.restoreJournal" : "finance.deleteJournal")}
      className={
        compact ? (restoring ? "erp-icon-button" : "erp-icon-button finance-danger-action") : restoring
          ? "text-blue-600 hover:underline"
          : "text-red-600 hover:underline"
      }
      onClick={() => {
        setReason(t("finance.journalCorrectionReason"));
        setFailed(false);
        setIsOpen(true);
      }}
    >
      {compact ? (restoring ? <Undo2 size={16} /> : <Trash2 size={16} />) : t(restoring ? "finance.restoreJournal" : "finance.deleteJournal")}
    </button>
    <ConfirmationModal
      isOpen={isOpen}
      title={t(restoring ? "finance.restoreJournal" : "finance.deleteJournal")}
      description={t(
        restoring ? "finance.confirmRestoreJournal" : "finance.confirmDeleteJournal",
        { reference: journal.reference },
      )}
      confirmLabel={t(restoring ? "finance.restoreJournal" : "finance.deleteJournal")}
      cancelLabel={t("finance.cancelAction")}
      isLoading={busy}
      confirmDisabled={!reason.trim() || reason.trim().length > 500}
      variant={restoring ? "default" : "danger"}
      onCancel={cancel}
      onConfirm={() => { void confirm(); }}
    >
      <p className="mb-3 text-sm font-medium">{journal.postingDate} · {journal.description}</p>
      <label htmlFor={reasonId} className="grid gap-1 text-sm">
        {t("finance.reason")}
        <textarea id={reasonId} className="erp-field w-full" rows={3} maxLength={500}
          value={reason} disabled={busy} required
          onChange={(event) => setReason(event.target.value)} />
      </label>
      {failed && <p role="alert" className="mt-3 text-sm text-red-600">{error || t("finance.error.server.failed")}</p>}
    </ConfirmationModal>
    </>
  );
}
