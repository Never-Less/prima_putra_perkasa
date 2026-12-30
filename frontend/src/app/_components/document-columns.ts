"use client";

import { useI18n } from "../_i18n/provider";
import { useViewPreference } from "../_hooks/use-view-preference";
import { formatAppDate } from "../_lib/date";
import { formatPaymentTermLabel, type PaymentTerm } from "../_lib/payment-term";
import type { ColumnOption } from "./list-view-header";

type Value = string | number | null | undefined;
type Detail<T> = [key: string, label: string, read: (row: T) => Value];

export function lines(values: Value[]) {
  return values.map(value => value === "" || value == null ? "–" : String(value)).join("\n");
}

export function useColumnFormats() {
  const { locale, t } = useI18n();
  const currency = new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US",
    { style: "currency", currency: "IDR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
  return {
    money: (value?: number | null) => value == null ? "–" : currency.format(value),
    date: (value: string) => formatAppDate(value, locale),
    yesNo: (value: boolean) => t(value ? "view.yes" : "view.no"),
    term: (value: PaymentTerm) => formatPaymentTermLabel(value, {
      cashBeforeDelivery: t("paymentTerm.cashBeforeDelivery"),
      cashOnDelivery: t("paymentTerm.cashOnDelivery"), days: t("common.days"),
    }),
  };
}

// Keep the original hidden-column preferences when new optional fields become available.
export function useDocumentColumns<T>(base: ColumnOption[], rows: T[], details: Detail<T>[], defaults: string[] = []) {
  const [hidden, setHidden] = useViewPreference<string[]>("hidden", defaults);
  const [extras, setExtras] = useViewPreference<string[]>("extraColumns", []);
  const columns = [...base.map(column => ({ ...column, defaultHidden: defaults.includes(column.key) })), ...details.map(([key, label, read], index) => ({
    key, label, index: base.length + index + 1,
    valueAt: (position: number) => lines([read(rows[position])]),
  }))];
  const optional = details.map(([key]) => key);
  const hiddenColumns = [...hidden, ...optional.filter(key => !extras.includes(key))];
  function setHiddenColumns(next: string[]) {
    setHidden(next.filter(key => !optional.includes(key)));
    setExtras(optional.filter(key => !next.includes(key)));
  }
  return { columns, hiddenColumns, setHiddenColumns };
}
