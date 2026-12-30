"use client";

import type { CustomerItem } from "../../customer/_lib/customer";
import { QuickParty } from "../../_components/quick-party";
import { LoadingLabel } from "../../_components/api-loading-state";
import Select, { type MultiValue, type StylesConfig } from "react-select";
import { useMemo, useState } from "react";
import { AppDateInput } from "../../_components/app-date-input";
import {
  requestUnsavedChangesConfirmation,
  serializeUnsavedChangesValue,
  useUnsavedChangesWarning,
} from "../../_hooks/use-unsaved-changes-warning";
import {
  buildInvoiceBarangRowsFromSuratJalanSelection,
  calculateInvoiceSummary,
  createEmptyInvoiceBarangRow,
  ensureTrailingEmptyInvoiceBarangRow,
  formatInvoiceBarangLabel,
  formatRupiah,
  formatTanggal,
  invoiceNoSuratJalanListLabel,
  invoiceNoSuratJalanListToText,
  invoiceNoSuratJalanTextToList,
  invoiceBarangNoPoLabel,
  invoiceBarangRowsToList,
  invoiceNoPoListLabel,
  toInvoiceFormState,
  type InvoiceFormState,
  type InvoiceItem,
  type InvoiceSuratJalanOption,
} from "../_lib/invoice";
import { useI18n } from "../../_i18n/provider";
import { useTheme } from "../../_theme/provider";
import { defaultPaymentTerm, normalizePaymentTerm, type PaymentTerm, type PaymentTermType } from "../../_lib/payment-term";
import { InvoiceBarangSpreadsheet } from "./invoice-barang-spreadsheet";
import { DocumentAuditLog } from "../../_components/document-audit-log";

type SelectOption = {
  value: string;
  label: string;
  idCustomer?: string;
  noPo?: string;
};

function getSelectOptionCustomerId(option: SelectOption) {
  return String(option.idCustomer || "").trim();
}

function getFirstSelectOptionCustomerId(options: SelectOption[]) {
  for (const option of options) {
    const idCustomer = getSelectOptionCustomerId(option);

    if (idCustomer) {
      return idCustomer;
    }
  }

  return "";
}

function filterSelectOptionsByCustomer(options: SelectOption[], idCustomer: string) {
  const normalizedIdCustomer = String(idCustomer || "").trim();

  if (!normalizedIdCustomer) {
    return options;
  }

  return options.filter((option) => getSelectOptionCustomerId(option) === normalizedIdCustomer);
}

type InvoiceEditFormProps = {
  item?: InvoiceItem;
  initialForm?: InvoiceFormState;
  customerOptions?: Array<{ id: string; nama: string; defaultPaymentTerm: PaymentTerm }>;
  suratJalanOptions?: InvoiceSuratJalanOption[];
  isSaving?: boolean;
  isDeleting?: boolean;
  actionErrorMessage?: string;
  onSave?: (form: InvoiceFormState, selectedItem?: InvoiceItem) => Promise<void> | void;
  onNewData?: () => void;
  onDelete?: (selectedItem: InvoiceItem) => Promise<void> | void;
};

function createEmptyInvoiceFormState(): InvoiceFormState {
  return {
    tanggal: "",
    noInvoice: "",
    noPo: "",
    noPoList: [],
    noSuratJalanText: "",
    idCustomer: "",
    isPpn: true,
    isPaid: false,
    tanggalBayar: "",
    paymentTerm: { ...defaultPaymentTerm },
    ppnRate: "11",
    barangRows: ensureTrailingEmptyInvoiceBarangRow([createEmptyInvoiceBarangRow()]),
  };
}

function createInvoiceDirtyValue(form: InvoiceFormState) {
  const { barangRows, ...restForm } = form;

  return {
    ...restForm,
    barang: invoiceBarangRowsToList(barangRows),
  };
}

export function InvoiceEditForm({
  item,
  initialForm,
  customerOptions: initialOptions = [],
  suratJalanOptions = [],
  isSaving = false,
  isDeleting = false,
  actionErrorMessage = "",
  onSave,
  onNewData,
  onDelete,
}: InvoiceEditFormProps) {
  const [addedOptions, setAddedOptions] = useState<CustomerItem[]>([]);
  const customerOptions = useMemo(() => [...initialOptions, ...addedOptions], [initialOptions, addedOptions]);
  const { locale, t } = useI18n();
  const { theme } = useTheme();
  const inputPlaceholder = (fieldKey: string) =>
    t("common.placeholder.input", { field: t(fieldKey) });
  const selectPlaceholder = (fieldKey: string) =>
    t("common.placeholder.select", { field: t(fieldKey) });
  const paidLabel = t("invoice.status.paid");
  const unpaidLabel = t("invoice.status.unpaid");
  const baselineForm = useMemo(
    () => (item ? toInvoiceFormState(item) : createEmptyInvoiceFormState()),
    [item]
  );
  const initialFormState = useMemo(
    () =>
      item
        ? baselineForm
        : initialForm
          ? {
              ...initialForm,
              barangRows: ensureTrailingEmptyInvoiceBarangRow(initialForm.barangRows),
            }
          : baselineForm,
    [baselineForm, initialForm, item]
  );
  const [form, setForm] = useState<InvoiceFormState>(() => initialFormState);
  const isDirty =
    serializeUnsavedChangesValue(createInvoiceDirtyValue(form)) !==
    serializeUnsavedChangesValue(createInvoiceDirtyValue(baselineForm));

  useUnsavedChangesWarning(
    isDirty && !isSaving && !isDeleting,
    t("common.unsavedChangesWarning")
  );

  const handleNewData = async () => {
    const canLeave = await requestUnsavedChangesConfirmation(t("common.unsavedChangesWarning"));

    if (!canLeave) {
      return;
    }

    setForm(createEmptyInvoiceFormState());
    onNewData?.();
  };

  const barangList = useMemo(() => invoiceBarangRowsToList(form.barangRows), [form.barangRows]);
  const noSuratJalanList = useMemo(
    () => invoiceNoSuratJalanTextToList(form.noSuratJalanText),
    [form.noSuratJalanText]
  );
  const isDark = theme === "dark";
  const selectStyles = useMemo<StylesConfig<SelectOption, boolean>>(
    () => ({
      control: (base, state) => ({
        ...base,
        minHeight: 42,
        borderRadius: 10,
        borderColor: state.isFocused ? (isDark ? "#38bdf8" : "#7dd3fc") : isDark ? "#334155" : "#bae6fd",
        backgroundColor: isDark ? "#1e293b" : "#ffffff",
        boxShadow: state.isFocused ? `0 0 0 1px ${isDark ? "#38bdf8" : "#0ea5e9"}` : "none",
        "&:hover": {
          borderColor: isDark ? "#38bdf8" : "#0ea5e9",
        },
      }),
      menu: (base) => ({
        ...base,
        borderRadius: 12,
        overflow: "hidden",
        backgroundColor: isDark ? "#0f172a" : "#ffffff",
      }),
      menuList: (base) => ({
        ...base,
        backgroundColor: isDark ? "#0f172a" : "#ffffff",
      }),
      option: (base, state) => ({
        ...base,
        backgroundColor: state.isSelected
          ? isDark
            ? "#38bdf8"
            : "#0ea5e9"
          : state.isFocused
            ? isDark
              ? "#1e293b"
              : "#e0f2fe"
            : isDark
              ? "#0f172a"
              : "#ffffff",
        color: state.isSelected ? (isDark ? "#020617" : "#ffffff") : isDark ? "#e2e8f0" : "#0f172a",
      }),
      input: (base) => ({
        ...base,
        color: isDark ? "#e2e8f0" : "#0f172a",
      }),
      singleValue: (base) => ({
        ...base,
        color: isDark ? "#e2e8f0" : "#0f172a",
      }),
      placeholder: (base) => ({
        ...base,
        color: isDark ? "#94a3b8" : "#64748b",
      }),
      multiValue: (base) => ({
        ...base,
        backgroundColor: isDark ? "#334155" : "#e0f2fe",
      }),
      multiValueLabel: (base) => ({
        ...base,
        color: isDark ? "#e2e8f0" : "#0c4a6e",
      }),
      multiValueRemove: (base) => ({
        ...base,
        color: isDark ? "#cbd5e1" : "#0369a1",
        ":hover": {
          backgroundColor: isDark ? "#475569" : "#bae6fd",
          color: isDark ? "#ffffff" : "#0c4a6e",
        },
      }),
    }),
    [isDark]
  );

  const summary = useMemo(() => {
    const ppnRateNumber = Number(form.ppnRate || "0");
    const normalizedPpnRate = Number.isFinite(ppnRateNumber) ? ppnRateNumber : 0;

    return calculateInvoiceSummary(barangList, form.isPpn, normalizedPpnRate);
  }, [barangList, form.isPpn, form.ppnRate]);
  const isPaymentDateMissing = form.isPaid && !String(form.tanggalBayar || "").trim();
  const paymentDateWarningMessage = t("invoice.validation.tanggalBayarRequiredWhenPaid");
  const normalizedSuratJalanOptions = useMemo(() => {
    const optionMap = new Map<string, InvoiceSuratJalanOption>();

    suratJalanOptions.forEach((option) => {
      const noPo = String(option.noPo || "").trim();
      const idCustomer = String(option.idCustomer || "").trim();
      const noSuratJalanValues = Array.isArray(option.noSuratJalan)
        ? option.noSuratJalan
            .map((item) => ({
              suratJalanId: String(item.suratJalanId || "").trim(),
              noSuratJalan: String(item.noSuratJalan || "").trim(),
              barang: Array.isArray(item.barang) ? item.barang : [],
            }))
            .filter((item) => item.noSuratJalan)
        : [];
      const barangValues = Array.isArray(option.barang) ? option.barang : [];

      if (!noPo || (noSuratJalanValues.length === 0 && barangValues.length === 0)) {
        return;
      }

      const existingOption = optionMap.get(noPo);

      if (!existingOption) {
        optionMap.set(noPo, {
          noPo,
          idCustomer,
          barang: barangValues,
          noSuratJalan: noSuratJalanValues,
        });
        return;
      }

      const rowMap = new Map(
        existingOption.noSuratJalan.map((item) => [item.noSuratJalan, item] as const)
      );

      noSuratJalanValues.forEach((value) => {
        rowMap.set(value.noSuratJalan, value);
      });

      optionMap.set(noPo, {
        noPo,
        idCustomer: existingOption.idCustomer || idCustomer,
        barang: existingOption.barang.length > 0 ? existingOption.barang : barangValues,
        noSuratJalan: Array.from(rowMap.values()),
      });
    });

    form.noPoList.forEach((selectedNoPo, index) => {
      const existingOption = optionMap.get(selectedNoPo);

      if (!existingOption) {
        optionMap.set(selectedNoPo, {
          noPo: selectedNoPo,
          idCustomer: form.idCustomer,
          barang: [],
          noSuratJalan:
            index === 0
              ? noSuratJalanList.map((value) => ({
                  noSuratJalan: value,
                  suratJalanId: "",
                  barang: [],
                }))
              : [],
        });
        return;
      }

      if (index === 0) {
        const rowMap = new Map(existingOption.noSuratJalan.map((item) => [item.noSuratJalan, item] as const));

        noSuratJalanList.forEach((value) => {
          if (!rowMap.has(value)) {
            rowMap.set(value, {
              noSuratJalan: value,
              suratJalanId: "",
              barang: [],
            });
          }
        });

        optionMap.set(selectedNoPo, {
          noPo: existingOption.noPo,
          idCustomer: existingOption.idCustomer || form.idCustomer,
          barang: existingOption.barang,
          noSuratJalan: Array.from(rowMap.values()),
        });
      }
    });

    return Array.from(optionMap.entries())
      .map(([, option]) => ({
        ...option,
        noSuratJalan: [...option.noSuratJalan].sort((left, right) =>
          left.noSuratJalan.localeCompare(right.noSuratJalan)
        ),
      }))
      .sort((left, right) => left.noPo.localeCompare(right.noPo));
  }, [form.idCustomer, form.noPoList, noSuratJalanList, suratJalanOptions]);
  const selectedNoPoDataList = useMemo(() => {
    const selectedNoPoSet = new Set(form.noPoList);

    return normalizedSuratJalanOptions.filter((option) => selectedNoPoSet.has(option.noPo));
  }, [form.noPoList, normalizedSuratJalanOptions]);
  const selectedNoPoCustomerIds = useMemo(() => {
    return Array.from(
      new Set(
        selectedNoPoDataList
          .map((option) => String(option.idCustomer || "").trim())
          .filter(Boolean)
      )
    );
  }, [selectedNoPoDataList]);
  const selectedNoSuratJalanCustomerIds = useMemo(() => {
    const selectedNoSuratJalanSet = new Set(noSuratJalanList);

    return Array.from(
      new Set(
        normalizedSuratJalanOptions
          .filter((option) =>
            option.noSuratJalan.some((value) => selectedNoSuratJalanSet.has(value.noSuratJalan))
          )
          .map((option) => String(option.idCustomer || "").trim())
          .filter(Boolean)
      )
    );
  }, [noSuratJalanList, normalizedSuratJalanOptions]);
  const selectedCustomerIds = useMemo(() => {
    return Array.from(new Set([...selectedNoPoCustomerIds, ...selectedNoSuratJalanCustomerIds]));
  }, [selectedNoPoCustomerIds, selectedNoSuratJalanCustomerIds]);
  const autoSelectedIdCustomer = selectedCustomerIds.length === 1 ? selectedCustomerIds[0] : "";
  const effectiveIdCustomer = autoSelectedIdCustomer || form.idCustomer;
  const resolveCustomerPaymentTerm = (idCustomer: string) =>
    normalizePaymentTerm(
      customerOptions.find((customer) => customer.id === idCustomer)?.defaultPaymentTerm
    );
  const normalizedCustomerOptions = useMemo(() => {
    const customerMap = new Map<string, string>();

    customerOptions.forEach((customer) => {
      const id = String(customer.id || "").trim();
      const nama = String(customer.nama || "").trim();

      if (!id) {
        return;
      }

      customerMap.set(id, nama || id);
    });

    if (effectiveIdCustomer && !customerMap.has(effectiveIdCustomer)) {
      customerMap.set(effectiveIdCustomer, effectiveIdCustomer);
    }

    return Array.from(customerMap.entries()).map(([id, nama]) => ({
      id,
      nama,
    }));
  }, [customerOptions, effectiveIdCustomer]);
  const customerLabelMap = useMemo(() => {
    return new Map(normalizedCustomerOptions.map((customer) => [customer.id, customer.nama]));
  }, [normalizedCustomerOptions]);
  const previewCustomerLabel = customerLabelMap.get(effectiveIdCustomer) || effectiveIdCustomer || "-";
  const noPoSelectOptions = useMemo<SelectOption[]>(() => {
    return normalizedSuratJalanOptions.map((option) => ({
      value: option.noPo,
      label: option.noPo,
      idCustomer: option.idCustomer,
    }));
  }, [normalizedSuratJalanOptions]);
  const selectedNoPoOptions = useMemo<SelectOption[]>(() => {
    return form.noPoList.map((noPo) => {
      return (
        noPoSelectOptions.find((option) => option.value === noPo) || {
          value: noPo,
          label: noPo,
          idCustomer: form.idCustomer,
        }
      );
    });
  }, [form.idCustomer, form.noPoList, noPoSelectOptions]);
  const availableNoSuratJalanOptions = useMemo<SelectOption[]>(() => {
    const optionMap = new Map<string, SelectOption>();

    normalizedSuratJalanOptions.forEach((option) => {
      const optionIdCustomer = String(option.idCustomer || "").trim();

      if (effectiveIdCustomer && optionIdCustomer !== effectiveIdCustomer) {
        return;
      }

      option.noSuratJalan.forEach((value) => {
        if (optionMap.has(value.noSuratJalan)) {
          return;
        }

        const shouldShowNoPo =
          form.noPoList.length !== 1 || form.noPoList[0] !== option.noPo;

        optionMap.set(value.noSuratJalan, {
          value: value.noSuratJalan,
          label: shouldShowNoPo
            ? `${value.noSuratJalan} - ${option.noPo}`
            : value.noSuratJalan,
          idCustomer: option.idCustomer,
          noPo: option.noPo,
        });
      });
    });

    return Array.from(optionMap.values());
  }, [effectiveIdCustomer, form.noPoList, normalizedSuratJalanOptions]);
  const selectedNoSuratJalanOptions = useMemo<SelectOption[]>(() => {
    return noSuratJalanList.map((value) => {
      const option = availableNoSuratJalanOptions.find((item) => item.value === value);

      return (
        option || {
          value,
          label: value,
        }
      );
    });
  }, [availableNoSuratJalanOptions, noSuratJalanList]);
  const isCustomerAutoSelected = Boolean(form.noPoList.length > 0 && autoSelectedIdCustomer);

  function handleNoPoChange(options: MultiValue<SelectOption>) {
    const candidateOptions = Array.from(options);
    const targetIdCustomer = effectiveIdCustomer || getFirstSelectOptionCustomerId(candidateOptions);
    const nextOptions = filterSelectOptionsByCustomer(candidateOptions, targetIdCustomer);
    const nextNoPoList = Array.from(
      new Set(nextOptions.map((option) => String(option.value || "").trim()).filter(Boolean))
    );

    setForm((prev) => {
      const selectedOptions = normalizedSuratJalanOptions.filter((item) =>
        nextNoPoList.includes(item.noPo) &&
        (!targetIdCustomer || String(item.idCustomer || "").trim() === targetIdCustomer)
      );
      const selectedCustomerIds = Array.from(
        new Set(
          selectedOptions
            .map((option) => String(option.idCustomer || "").trim())
            .filter(Boolean)
        )
      );
      const nextNoSuratJalan = selectedOptions.flatMap((option) =>
        option.noSuratJalan.map((item) => item.noSuratJalan)
      );
      const nextIdCustomer = selectedCustomerIds.length === 1 ? selectedCustomerIds[0] : "";

      return {
        ...prev,
        noPo: invoiceNoPoListLabel(nextNoPoList),
        noPoList: nextNoPoList,
        noSuratJalanText: invoiceNoSuratJalanListToText(nextNoSuratJalan),
        idCustomer: nextNoPoList.length > 0 ? nextIdCustomer : "",
        paymentTerm: nextIdCustomer ? resolveCustomerPaymentTerm(nextIdCustomer) : prev.paymentTerm,
        barangRows: buildInvoiceBarangRowsFromSuratJalanSelection(
          normalizedSuratJalanOptions,
          nextNoPoList,
          nextNoSuratJalan,
          prev.barangRows
        ),
      };
    });
  }

  function handleNoSuratJalanChange(options: MultiValue<SelectOption>) {
    const candidateOptions = Array.from(options);
    const targetIdCustomer = effectiveIdCustomer || getFirstSelectOptionCustomerId(candidateOptions);
    const nextOptions = filterSelectOptionsByCustomer(candidateOptions, targetIdCustomer);
    const nextValueMap = new Map<string, string>();

    nextOptions.forEach((option) => {
      const value = String(option.value || "").trim();
      const key = value.toLowerCase();

      if (value && !nextValueMap.has(key)) {
        nextValueMap.set(key, value);
      }
    });

    const nextValues = Array.from(nextValueMap.values());

    setForm((prev) => {
      const selectedNoSuratJalanSet = new Set(nextValues);
      const nextNoPoMap = new Map<string, string>();

      normalizedSuratJalanOptions.forEach((option) => {
        if (targetIdCustomer && String(option.idCustomer || "").trim() !== targetIdCustomer) {
          return;
        }

        const hasSelectedSuratJalan = option.noSuratJalan.some((value) =>
          selectedNoSuratJalanSet.has(value.noSuratJalan)
        );
        const noPo = String(option.noPo || "").trim();
        const noPoKey = noPo.toLowerCase();

        if (hasSelectedSuratJalan && noPo && !nextNoPoMap.has(noPoKey)) {
          nextNoPoMap.set(noPoKey, noPo);
        }
      });

      const nextNoPoList = Array.from(nextNoPoMap.values());
      const selectedOptions = normalizedSuratJalanOptions.filter((item) =>
        nextNoPoList.includes(item.noPo) &&
        (!targetIdCustomer || String(item.idCustomer || "").trim() === targetIdCustomer)
      );
      const selectedCustomerIds = Array.from(
        new Set(
          selectedOptions
            .map((option) => String(option.idCustomer || "").trim())
            .filter(Boolean)
        )
      );
      const nextIdCustomer = selectedCustomerIds.length === 1 ? selectedCustomerIds[0] : "";

      return {
        ...prev,
        noPo: invoiceNoPoListLabel(nextNoPoList),
        noPoList: nextNoPoList,
        noSuratJalanText: invoiceNoSuratJalanListToText(nextValues),
        idCustomer: nextNoPoList.length > 0 ? nextIdCustomer : "",
        paymentTerm: nextIdCustomer ? resolveCustomerPaymentTerm(nextIdCustomer) : prev.paymentTerm,
        barangRows: buildInvoiceBarangRowsFromSuratJalanSelection(
          normalizedSuratJalanOptions,
          nextNoPoList,
          nextValues,
          prev.barangRows
        ),
      };
    });
  }

  return (
    <section className="ppp-form-view rounded-2xl border border-sky-200 bg-sky-50/40 p-5 shadow-sm dark:border-sky-900/70 dark:bg-slate-950/85">
      <div className="mb-3">
        <h2 className="text-lg font-semibold text-sky-900 dark:text-sky-100">{t("invoice.form.title")}</h2>
        <p className="text-sm text-sky-800 dark:text-sky-200">
          {t("invoice.form.description")}
        </p>
      </div>

      <div className="space-y-4">
        <div className="rounded-xl border border-sky-100 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-slate-700 dark:text-slate-200">
              {t("field.tanggal")}
                <AppDateInput
                  value={form.tanggal}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, tanggal: value }))}
                  className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
            </label>

            <label className="text-sm text-slate-700 dark:text-slate-200">
              {t("field.noInvoice")}
              <input
                value={form.noInvoice}
                onChange={(event) => setForm((prev) => ({ ...prev, noInvoice: event.target.value }))}
                placeholder={inputPlaceholder("field.noInvoice")}
                className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>

            <label className="text-sm text-slate-700 dark:text-slate-200">
              {t("field.noPo")}
              <div className="mt-1">
                <Select<SelectOption, true>
                  inputId="invoice-no-po-select"
                  isMulti={true}
                  value={selectedNoPoOptions}
                  options={noPoSelectOptions}
                  isClearable={true}
                  closeMenuOnSelect={false}
                  isDisabled={isSaving || isDeleting}
                  isOptionDisabled={(option) =>
                    Boolean(effectiveIdCustomer && option.idCustomer && option.idCustomer !== effectiveIdCustomer)
                  }
                  placeholder={t("invoice.form.noPoSelectPlaceholder")}
                  noOptionsMessage={() => t("invoice.form.noPoNoOptions")}
                  styles={selectStyles}
                  onChange={handleNoPoChange}
                />
              </div>
            </label>

            <label className="text-sm text-slate-700 dark:text-slate-200">
              {t("field.noSuratJalan")}
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("invoice.form.noSuratJalanHint")}</p>
              <div className="mt-1">
                <Select<SelectOption, true>
                  inputId="invoice-no-surat-jalan-select"
                  isMulti={true}
                  value={selectedNoSuratJalanOptions}
                  options={availableNoSuratJalanOptions}
                  isDisabled={isSaving || isDeleting}
                  isOptionDisabled={(option) =>
                    Boolean(effectiveIdCustomer && option.idCustomer && option.idCustomer !== effectiveIdCustomer)
                  }
                  placeholder={t("invoice.form.noSuratJalanSelectPlaceholder")}
                  noOptionsMessage={() => t("invoice.form.noSuratJalanNoOptions")}
                  styles={selectStyles}
                  onChange={handleNoSuratJalanChange}
                />
              </div>
            </label>

            <div className="sm:col-span-2">
            <label className="text-sm text-slate-700 dark:text-slate-200 sm:col-span-2">
              {t("field.namaCustomer")}
              {isCustomerAutoSelected ? (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t("invoice.form.customerAutoHint")}
                </p>
              ) : null}
              <select
                value={effectiveIdCustomer}
                onChange={(event) => {
                  const idCustomer = event.target.value;
                  setForm((prev) => ({
                    ...prev,
                    idCustomer,
                    paymentTerm: idCustomer ? resolveCustomerPaymentTerm(idCustomer) : prev.paymentTerm,
                  }));
                }}
                disabled={isSaving || isDeleting || isCustomerAutoSelected}
                className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:disabled:bg-slate-900"
              >
                <option value="">{selectPlaceholder("field.namaCustomer")}</option>
                {normalizedCustomerOptions.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.nama}
                  </option>
                ))}
              </select>
            </label>
              {!isSaving && !isDeleting && !isCustomerAutoSelected && <QuickParty kind="customer" onCreated={item => {
                setAddedOptions(current => [...current, item]);
                setForm(prev => ({ ...prev, idCustomer: item.id, paymentTerm: item.defaultPaymentTerm }));
              }} />}
            </div>

            <div className="rounded-lg border border-sky-100 p-3 dark:border-slate-700 sm:col-span-2">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{t("field.paymentTerm")}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("invoice.form.paymentTermHint")}</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-sm text-slate-700 dark:text-slate-200">
                  {t("field.paymentTermType")}
                  <select value={form.paymentTerm.type} onChange={(event) => {
                    const type = event.target.value as PaymentTermType;
                    setForm((prev) => ({ ...prev, paymentTerm: type === "dpNet" ? { type, netDays: 30, downPaymentPercent: 30, remainingPaymentPercent: 70 } : type === "net" ? { type, netDays: 30, downPaymentPercent: 0, remainingPaymentPercent: 100 } : { type, netDays: 0, downPaymentPercent: 0, remainingPaymentPercent: 100 } }));
                  }} className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                    <option value="net">Net</option>
                    <option value="cashBeforeDelivery">{t("paymentTerm.cashBeforeDelivery")}</option>
                    <option value="cashOnDelivery">{t("paymentTerm.cashOnDelivery")}</option>
                    <option value="dpNet">{t("paymentTerm.dpNet")}</option>
                  </select>
                </label>
                {(form.paymentTerm.type === "net" || form.paymentTerm.type === "dpNet") ? (
                  <label className="text-sm text-slate-700 dark:text-slate-200">{t("field.netDays")}
                    <input type="number" min={0} max={3650} value={form.paymentTerm.netDays} onChange={(event) => setForm((prev) => ({ ...prev, paymentTerm: { ...prev.paymentTerm, netDays: Number(event.target.value) } }))} className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                  </label>
                ) : null}
                {form.paymentTerm.type === "dpNet" ? (
                  <>
                    <label className="text-sm text-slate-700 dark:text-slate-200">{t("field.downPaymentPercent")}
                      <input type="number" min={1} max={99} value={form.paymentTerm.downPaymentPercent} onChange={(event) => { const dp = Number(event.target.value); setForm((prev) => ({ ...prev, paymentTerm: { ...prev.paymentTerm, downPaymentPercent: dp, remainingPaymentPercent: 100 - dp } })); }} className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                    </label>
                    <label className="text-sm text-slate-700 dark:text-slate-200">{t("field.remainingPaymentPercent")}
                      <input readOnly value={form.paymentTerm.remainingPaymentPercent} className="mt-1 w-full rounded-lg border border-sky-100 bg-slate-100 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                    </label>
                  </>
                ) : null}
              </div>
            </div>

            <label className="text-sm text-slate-700 dark:text-slate-200">
              {t("field.isPpn")}
              <select
                value={String(form.isPpn)}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    isPpn: event.target.value === "true",
                  }))
                }
                className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="true">{t("common.true")}</option>
                <option value="false">{t("common.false")}</option>
              </select>
            </label>

            <label className="text-sm text-slate-700 dark:text-slate-200">
              {t("field.ppnRate")}
              <input
                type="number"
                min={0}
                max={100}
                value={form.ppnRate}
                onChange={(event) => setForm((prev) => ({ ...prev, ppnRate: event.target.value }))}
                placeholder={inputPlaceholder("field.ppnRate")}
                className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>

            <label className="text-sm text-slate-700 dark:text-slate-200">
              {t("field.isPaid")}
              <select
                value={String(form.isPaid)}
                onChange={(event) => {
                  const isPaid = event.target.value === "true";

                  setForm((prev) => ({
                    ...prev,
                    isPaid,
                    tanggalBayar: isPaid ? prev.tanggalBayar : "",
                  }));
                }}
                className="mt-1 w-full rounded-lg border border-sky-100 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="true">{paidLabel}</option>
                <option value="false">{unpaidLabel}</option>
              </select>
            </label>

            <label className="text-sm text-slate-700 dark:text-slate-200">
              {t("field.tanggalBayar")}
              <AppDateInput
                value={form.isPaid ? form.tanggalBayar : ""}
                onValueChange={(value) => setForm((prev) => ({ ...prev, tanggalBayar: value }))}
                disabled={!form.isPaid}
                className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 shadow-sm disabled:cursor-not-allowed disabled:bg-slate-100 dark:bg-slate-800 dark:text-slate-100 dark:disabled:bg-slate-900 ${
                  isPaymentDateMissing
                    ? "border-amber-400 dark:border-amber-500"
                    : "border-sky-100 dark:border-slate-700"
                }`}
              />
              {isPaymentDateMissing ? (
                <p className="mt-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  {paymentDateWarningMessage}
                </p>
              ) : null}
            </label>

            <div className="text-sm text-slate-700 dark:text-slate-200 sm:col-span-2">
              <p>{t("invoice.form.items.title")}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t("invoice.form.items.hint")}</p>
              <InvoiceBarangSpreadsheet
                rows={form.barangRows}
                disabled={isSaving || isDeleting}
                onRowsChange={(barangRows) => setForm((prev) => ({ ...prev, barangRows }))}
              />
            </div>
          </div>

          <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
            <button
              type="button"
              onClick={() =>
                void onSave?.(
                  effectiveIdCustomer !== form.idCustomer
                    ? {
                        ...form,
                        idCustomer: effectiveIdCustomer,
                      }
                    : form,
                  item
                )
              }
              disabled={isSaving || isDeleting || isPaymentDateMissing}
              className="w-full rounded-lg bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 sm:w-auto"
            >
              {isSaving ? <LoadingLabel /> : t("common.saveChanges")}
            </button>
            <button
              type="button"
              onClick={() => void handleNewData()}
              disabled={isSaving || isDeleting}
              className="w-full rounded-lg border border-sky-300 bg-white px-4 py-2 text-sm text-sky-700 hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-200 dark:hover:bg-slate-800 sm:w-auto"
            >
              {t("common.newData")}
            </button>
            <button
              type="button"
              onClick={() => setForm(baselineForm)}
              disabled={isSaving || isDeleting}
              className="w-full rounded-lg border border-sky-300 bg-white px-4 py-2 text-sm text-sky-700 hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-200 dark:hover:bg-slate-800 sm:w-auto"
            >
              {t("common.resetForm")}
            </button>
            {item ? (
              <button
                type="button"
                onClick={() => void onDelete?.(item)}
                disabled={isSaving || isDeleting}
                className="w-full rounded-lg border border-red-300 bg-white px-4 py-2 text-sm text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-900 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40 sm:w-auto"
              >
                {isDeleting ? <LoadingLabel /> : t("common.delete")}
              </button>
            ) : null}
          </div>
          {actionErrorMessage ? (
            <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
              {actionErrorMessage}
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-sky-100 bg-sky-100/50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t("invoice.preview.title")}</p>
          <div className="mt-3 space-y-1 text-sm text-slate-700 dark:text-slate-200">
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.tanggal")}:</span> {formatTanggal(form.tanggal, locale)}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.noInvoice")}:</span> {form.noInvoice || "-"}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.noPo")}:</span>{" "}
              {invoiceNoPoListLabel(form.noPoList) || "-"}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.noSuratJalan")}:</span>{" "}
              {invoiceNoSuratJalanListLabel(noSuratJalanList)}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.namaCustomer")}:</span> {previewCustomerLabel}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.isPpn")}:</span> {String(form.isPpn)}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.isPaid")}:</span>{" "}
              {form.isPaid ? paidLabel : unpaidLabel}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.paymentTerm")}:</span>{" "}
              {form.paymentTerm.type === "net" ? `Net ${form.paymentTerm.netDays}` : form.paymentTerm.type === "dpNet" ? `DP ${form.paymentTerm.downPaymentPercent}%, Net ${form.paymentTerm.remainingPaymentPercent}% / ${form.paymentTerm.netDays} ${t("common.days")}` : t(`paymentTerm.${form.paymentTerm.type}`)}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.tanggalBayar")}:</span>{" "}
              {formatTanggal(form.isPaid ? form.tanggalBayar || null : null, locale)}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">{t("field.ppnRate")}:</span> {form.ppnRate || "0"}%
            </p>
          </div>

          <div className="mt-3 rounded-lg border border-sky-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-slate-500 dark:text-slate-400">
              {t("field.barang")}
            </p>
            {barangList.length > 0 ? (
              <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
                {barangList.map((barang, index) => (
                  <li key={`preview-barang-${index}`}>
                    {invoiceBarangNoPoLabel(barang, form.noPoList)} - {formatInvoiceBarangLabel(barang.namaBarang, barang.spesifikasi)}: {barang.kuantitas} {barang.unit} x{" "}
                    {formatRupiah(barang.hargaSatuan, locale)} = {formatRupiah(barang.jumlah, locale)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">{t("common.noItems")}</p>
            )}
          </div>

          <div className="mt-3 rounded-lg border border-dashed border-sky-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
            <p className="text-sm text-slate-700 dark:text-slate-200">
              <span className="text-slate-500 dark:text-slate-400">{t("field.subtotal")}:</span> {formatRupiah(summary.subtotal, locale)}
            </p>
            <p className="text-sm text-slate-700 dark:text-slate-200">
              <span className="text-slate-500 dark:text-slate-400">{t("field.ppnAmount")}:</span> {formatRupiah(summary.ppnAmount, locale)}
            </p>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              <span className="text-slate-500 dark:text-slate-400">{t("field.grandTotal")}:</span> {formatRupiah(summary.grandTotal, locale)}
            </p>
          </div>
        </div>
      </div>
      {item ? <DocumentAuditLog entityType="invoice" entityId={item.id} /> : null}
    </section>
  );
}
