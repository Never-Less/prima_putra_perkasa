"use client";

import { LoadingLabel } from "../../_components/api-loading-state";
import { useMemo, useState } from "react";
import {
  requestUnsavedChangesConfirmation,
  serializeUnsavedChangesValue,
  useUnsavedChangesWarning,
} from "../../_hooks/use-unsaved-changes-warning";
import { toCustomerFormState, type CustomerFormState, type CustomerItem } from "../_lib/customer";
import { useI18n } from "../../_i18n/provider";
import { defaultPaymentTerm, type PaymentTermType } from "../../_lib/payment-term";

type CustomerEditFormProps = {
  item?: CustomerItem;
  canManageCustomer?: boolean;
  isSaving?: boolean;
  isDeleting?: boolean;
  actionErrorMessage?: string;
  onSave?: (form: CustomerFormState, selectedItem?: CustomerItem) => Promise<void> | void;
  onNewData?: () => void;
  onDelete?: (selectedItem: CustomerItem) => Promise<void> | void;
};

function createEmptyCustomerFormState(): CustomerFormState {
  return {
    nama: "",
    alamat: "",
    npwp: "",
    atasNama: "",
    defaultPaymentTerm: { ...defaultPaymentTerm },
  };
}

export function CustomerEditForm({
  item,
  canManageCustomer = false,
  isSaving = false,
  isDeleting = false,
  actionErrorMessage = "",
  onSave,
  onNewData,
  onDelete,
}: CustomerEditFormProps) {
  const { t } = useI18n();
  const inputPlaceholder = (fieldKey: string) =>
    t("common.placeholder.input", { field: t(fieldKey) });
  const baselineForm = useMemo(
    () => (item ? toCustomerFormState(item) : createEmptyCustomerFormState()),
    [item]
  );
  const [form, setForm] = useState<CustomerFormState>(() => baselineForm);
  const isDirty =
    serializeUnsavedChangesValue(form) !== serializeUnsavedChangesValue(baselineForm);

  useUnsavedChangesWarning(
    isDirty && !isSaving && !isDeleting,
    t("common.unsavedChangesWarning")
  );

  const handleNewData = async () => {
    const canLeave = await requestUnsavedChangesConfirmation(t("common.unsavedChangesWarning"));

    if (!canLeave) {
      return;
    }

    setForm(createEmptyCustomerFormState());
    onNewData?.();
  };

  return (
    <section className="ppp-form-view rounded-2xl border border-sky-200 bg-sky-50/40 p-5 shadow-sm dark:border-sky-900/70 dark:bg-slate-950/85">
      <div className="mb-3">
        <h2 className="text-lg font-semibold text-sky-900 dark:text-sky-100">{t("customer.form.title")}</h2>
        <p className="text-sm text-sky-800 dark:text-sky-200">
          {t("customer.form.description")}
        </p>
      </div>

      <div className="space-y-4">
        <div className="rounded-xl border border-sky-100 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="grid gap-3">
            <label className="text-sm text-slate-700 dark:text-slate-200">
              {t("field.nama")}
              <input
                value={form.nama}
                onChange={(event) => setForm((prev) => ({ ...prev, nama: event.target.value }))}
                placeholder={inputPlaceholder("field.nama")}
                className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>

            <label className="text-sm text-slate-700 dark:text-slate-200">
              {t("field.alamat")}
              <textarea
                rows={4}
                value={form.alamat}
                onChange={(event) => setForm((prev) => ({ ...prev, alamat: event.target.value }))}
                placeholder={inputPlaceholder("field.alamat")}
                className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>

            <label className="text-sm text-slate-700 dark:text-slate-200">
              {t("field.npwp")}
              <input
                value={form.npwp}
                onChange={(event) => setForm((prev) => ({ ...prev, npwp: event.target.value }))}
                placeholder={inputPlaceholder("field.npwp")}
                className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>

            <label className="text-sm text-slate-700 dark:text-slate-200">
              {t("field.atasNama")}
              <input
                value={form.atasNama}
                onChange={(event) => setForm((prev) => ({ ...prev, atasNama: event.target.value }))}
                placeholder={inputPlaceholder("field.atasNama")}
                className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>

            <div className="rounded-lg border border-sky-100 p-3 dark:border-slate-700">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{t("field.defaultPaymentTerm")}</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <label className="text-sm text-slate-700 dark:text-slate-200">
                  {t("field.paymentTermType")}
                  <select
                    value={form.defaultPaymentTerm.type}
                    onChange={(event) => {
                      const type = event.target.value as PaymentTermType;
                      setForm((prev) => ({
                        ...prev,
                        defaultPaymentTerm:
                          type === "dpNet"
                            ? { type, netDays: 30, downPaymentPercent: 30, remainingPaymentPercent: 70 }
                            : type === "net"
                              ? { type, netDays: 30, downPaymentPercent: 0, remainingPaymentPercent: 100 }
                              : { type, netDays: 0, downPaymentPercent: 0, remainingPaymentPercent: 100 },
                      }));
                    }}
                    className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="net">Net</option>
                    <option value="cashBeforeDelivery">{t("paymentTerm.cashBeforeDelivery")}</option>
                    <option value="cashOnDelivery">{t("paymentTerm.cashOnDelivery")}</option>
                    <option value="dpNet">{t("paymentTerm.dpNet")}</option>
                  </select>
                </label>
                {(form.defaultPaymentTerm.type === "net" || form.defaultPaymentTerm.type === "dpNet") ? (
                  <label className="text-sm text-slate-700 dark:text-slate-200">
                    {t("field.netDays")}
                    <input type="number" min={0} max={3650} value={form.defaultPaymentTerm.netDays}
                      onChange={(event) => setForm((prev) => ({ ...prev, defaultPaymentTerm: { ...prev.defaultPaymentTerm, netDays: Number(event.target.value) } }))}
                      className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                  </label>
                ) : null}
                {form.defaultPaymentTerm.type === "dpNet" ? (
                  <>
                    <label className="text-sm text-slate-700 dark:text-slate-200">{t("field.downPaymentPercent")}
                      <input type="number" min={1} max={99} value={form.defaultPaymentTerm.downPaymentPercent}
                        onChange={(event) => { const dp = Number(event.target.value); setForm((prev) => ({ ...prev, defaultPaymentTerm: { ...prev.defaultPaymentTerm, downPaymentPercent: dp, remainingPaymentPercent: 100 - dp } })); }}
                        className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                    </label>
                    <label className="text-sm text-slate-700 dark:text-slate-200">{t("field.remainingPaymentPercent")}
                      <input readOnly value={form.defaultPaymentTerm.remainingPaymentPercent} className="mt-1 w-full rounded-lg border border-sky-100 bg-slate-100 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                    </label>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
            <button
              type="button"
              onClick={() => void onSave?.(form, item)}
              disabled={!canManageCustomer || isSaving || isDeleting}
              className="w-full rounded-lg bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 sm:w-auto"
            >
              {isSaving ? <LoadingLabel /> : t("common.saveChanges")}
            </button>
            <button
              type="button"
              disabled={isSaving || isDeleting}
              onClick={() => void handleNewData()}
              className="w-full rounded-lg border border-sky-300 bg-white px-4 py-2 text-sm text-sky-700 hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-200 dark:hover:bg-slate-800 sm:w-auto"
            >
              {t("common.newData")}
            </button>
            <button
              type="button"
              disabled={isSaving || isDeleting}
              onClick={() => setForm(baselineForm)}
              className="w-full rounded-lg border border-sky-300 bg-white px-4 py-2 text-sm text-sky-700 hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-200 dark:hover:bg-slate-800 sm:w-auto"
            >
              {t("common.resetForm")}
            </button>
            {item ? (
              <button
                type="button"
                onClick={() => void onDelete?.(item)}
                disabled={!canManageCustomer || isSaving || isDeleting}
                className="w-full rounded-lg border border-red-300 bg-white px-4 py-2 text-sm text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-900 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40 sm:w-auto"
              >
                {isDeleting ? <LoadingLabel /> : t("common.delete")}
              </button>
            ) : null}
          </div>
          {!canManageCustomer ? (
            <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">{t("customer.adminOnlyAction")}</p>
          ) : null}
          {actionErrorMessage ? (
            <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
              {actionErrorMessage}
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-sky-100 bg-sky-100/50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t("customer.preview.title")}</p>
          <div className="mt-3 space-y-2 text-sm text-slate-700 dark:text-slate-200">
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.nama")}:</span> {form.nama || "-"}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.alamat")}:</span> {form.alamat || "-"}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.npwp")}:</span> {form.npwp || "-"}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.atasNama")}:</span> {form.atasNama || "-"}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.defaultPaymentTerm")}:</span>{" "}
              {form.defaultPaymentTerm.type === "net" ? `Net ${form.defaultPaymentTerm.netDays}` : form.defaultPaymentTerm.type === "dpNet" ? `DP ${form.defaultPaymentTerm.downPaymentPercent}%, Net ${form.defaultPaymentTerm.remainingPaymentPercent}% / ${form.defaultPaymentTerm.netDays} ${t("common.days")}` : t(`paymentTerm.${form.defaultPaymentTerm.type}`)}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
