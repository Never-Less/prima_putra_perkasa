import { dataProvider, fetchAdminList } from "../../_lib/admin-data";
import { formatAppDate, toInputDateValue } from "../../_lib/date";
import { decodeHtmlEntities } from "../../_lib/html-entities";
import {
  type PaginationQueryState,
  type ServerListResult,
} from "../../_lib/pagination";
import { defaultPaymentTerm, normalizePaymentTerm, type PaymentTerm } from "../../_lib/payment-term";

type Locale = "id" | "en";

export type PurchaseOrderBarang = {
  urutan: number;
  namaBarang: string;
  spesifikasi: string;
  kuantitas: number;
  unit: string;
  hargaSatuan: number;
  jumlah: number;
};

export type PurchaseOrderBarangFormRow = {
  urutan: string;
  namaBarang: string;
  spesifikasi: string;
  kuantitas: string;
  unit: string;
  hargaSatuan: string;
};

export const workflowStatusOptions = [
  "toDeliver", "partlyDelivered", "deliveredToBilled", "partlyBilled", "billed", "paid", "archived",
] as const;
export type SalesOrderWorkflowStatus = typeof workflowStatusOptions[number];

export type SalesOrderDocumentReference = {
  id: string;
  number: string;
  date: string;
};

export type SalesOrderItemProgress = {
  namaBarang: string;
  spesifikasi: string;
  unit: string;
  orderedQty: number;
  deliveredQty: number;
  billedQty: number;
  remainingDeliveryQty: number;
  remainingBillingQty: number;
};

export type SalesOrderWorkflow = {
  status: SalesOrderWorkflowStatus;
  statusReason: string;
  automaticStatus: SalesOrderWorkflowStatus;
  isManualStatus: boolean;
  deliveryStatus: "notDelivered" | "partial" | "complete";
  suratJalan: SalesOrderDocumentReference[];
  invoices: Array<SalesOrderDocumentReference & { isPaid: boolean; allocatedAmount: number | null }>;
  items: SalesOrderItemProgress[];
  billing: {
    orderAmount: number;
    invoicedAmount: number;
    remainingAmount: number;
    isComplete: boolean;
  };
};

export type PurchaseOrderItem = {
  id: string;
  noPo: string;
  tanggalPo: string;
  namaCustomer: string;
  nominalPo: number;
  barang: PurchaseOrderBarang[];
  paymentTerm: PaymentTerm;
  tanggalInvoice: string | null;
  noInvoice: string;
  createdAt: string;
  updatedAt: string;
  workflow: SalesOrderWorkflow | null;
  revision: number;
  revisionHistory: Array<{ revision: number; reason: string; revisedAt: string; affectedSuratJalan: number; affectedInvoices: number }>;
};

export type PurchaseOrderCustomerOption = {
  id: string;
  nama: string;
  defaultPaymentTerm: PaymentTerm;
};

export type PurchaseOrderInvoiceOption = {
  id: string;
  noInvoice: string;
};

type FilterDefinition = {
  label: string;
  kind?: "date" | "number" | "integer";
  choices?: ReadonlyArray<readonly [string, string]>;
};

// The list, URL and print view share one set of document fields and enum labels.
export const orderFilterFields = {
  workflowStatus: { label: "field.workflowStatus",
    choices: workflowStatusOptions.map(status => [status, "salesOrderDashboard.status." + status] as const) },
  noPo: { label: "field.noPo" },
  namaCustomer: { label: "field.namaCustomer" },
  tanggalPoDari: { label: "field.tanggalPoDari", kind: "date" },
  tanggalPoSampai: { label: "field.tanggalPoSampai", kind: "date" },
  nominalPoMin: { label: "field.nominalPoMin", kind: "number" },
  nominalPoMax: { label: "field.nominalPoMax", kind: "number" },
  paymentTermType: { label: "field.paymentTermType", choices: [
    ["net", "paymentTerm.net"], ["cashBeforeDelivery", "paymentTerm.cashBeforeDelivery"],
    ["cashOnDelivery", "paymentTerm.cashOnDelivery"], ["dpNet", "paymentTerm.dpNet"],
  ] },
  netDays: { label: "field.netDays", kind: "integer" },
  namaBarang: { label: "field.namaBarang" },
  spesifikasi: { label: "field.spesifikasi" },
  unit: { label: "field.unit" },
  kuantitasMin: { label: "field.kuantitasMin", kind: "number" },
  kuantitasMax: { label: "field.kuantitasMax", kind: "number" },
  hargaSatuanMin: { label: "field.hargaSatuanMin", kind: "number" },
  hargaSatuanMax: { label: "field.hargaSatuanMax", kind: "number" },
  jumlahMin: { label: "field.jumlahMin", kind: "number" },
  jumlahMax: { label: "field.jumlahMax", kind: "number" },
  deliveryStatus: { label: "view.delivery", choices: ["notDelivered", "partial", "complete"]
    .map(status => [status, "suratJalan.deliveryStatus." + status] as const) },
  noSuratJalan: { label: "field.noSuratJalan" },
  tanggalSuratJalanDari: { label: "field.tanggalSuratJalanDari", kind: "date" },
  tanggalSuratJalanSampai: { label: "field.tanggalSuratJalanSampai", kind: "date" },
  noInvoice: { label: "field.noInvoice" },
  tanggalInvoiceDari: { label: "field.tanggalInvoiceDari", kind: "date" },
  tanggalInvoiceSampai: { label: "field.tanggalInvoiceSampai", kind: "date" },
  isPaid: { label: "field.isPaid", choices: [["true", "view.yes"], ["false", "view.no"]] },
  statusReason: { label: "salesOrderDashboard.archiveReason" },
  revision: { label: "view.revision", kind: "integer" },
  revisionReason: { label: "field.revisionReason" },
} satisfies Record<string, FilterDefinition>;

export type PurchaseOrderFilter = Record<keyof typeof orderFilterFields, string>;
export const orderFilters = Object.entries(orderFilterFields) as [keyof PurchaseOrderFilter, FilterDefinition][];
export function readOrderFilters(params: Pick<URLSearchParams, "get">): PurchaseOrderFilter {
  return Object.fromEntries(orderFilters.map(([key, { choices }]) => {
    const value = params.get(key)?.trim() || "";
    return [key, !choices || choices.some(([id]) => id === value) ? value : ""];
  })) as PurchaseOrderFilter;
}

export type PurchaseOrderFormState = {
  noPo: string;
  tanggalPo: string;
  namaCustomer: string;
  nominalPo: string;
  barangRows: PurchaseOrderBarangFormRow[];
  paymentTerm: PaymentTerm;
  tanggalInvoice: string;
  noInvoice: string;
  statusReason: string;
  workflowStatus: SalesOrderWorkflowStatus;
};

export type PurchaseOrderListQuery = PurchaseOrderFilter & PaginationQueryState;

type PurchaseOrderOptionsResponse = {
  customerOptions?: unknown[];
  invoiceOptions?: unknown[];
};


export const defaultPurchaseOrderFilter = readOrderFilters(new URLSearchParams());

function toText(value: unknown) {
  if (typeof value === "string") {
    return value;
  }

  if (value === null || value === undefined) {
    return "";
  }

  return String(value);
}

function toDecodedText(value: unknown) {
  return decodeHtmlEntities(toText(value));
}

function normalizeNumericText(value: string) {
  const text = value.replace(/rp\.?/gi, "").replace(/\s+/g, "").trim();

  if (!text) {
    return "";
  }

  const idThousandsPattern = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/;
  const enThousandsPattern = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/;
  const decimalCommaPattern = /^-?\d+,\d+$/;

  if (idThousandsPattern.test(text)) {
    return text.replace(/\./g, "").replace(",", ".");
  }

  if (enThousandsPattern.test(text)) {
    return text.replace(/,/g, "");
  }

  if (decimalCommaPattern.test(text)) {
    return text.replace(",", ".");
  }

  return text.replace(/[^\d.-]/g, "");
}

function parseNumberFromUnknown(value: unknown, fallback = 0) {
  const parsed =
    typeof value === "string" ? Number(normalizeNumericText(value)) : Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return parsed;
}

function parseReferenceId(value: unknown) {
  if (!value) {
    return "";
  }

  if (typeof value === "string") {
    return value.trim();
  }

  if (typeof value === "object") {
    const row = value as Record<string, unknown>;
    return toText(row.id || row._id).trim();
  }

  return toText(value).trim();
}

function normalizeWorkflow(value: unknown): SalesOrderWorkflow | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const validStatuses = workflowStatusOptions;
  const status = String(row.status || "") as SalesOrderWorkflowStatus;
  if (!validStatuses.includes(status)) return null;
  const automaticStatus = String(row.automaticStatus || status) as SalesOrderWorkflowStatus;

  const normalizeDocuments = (items: unknown, numberKey: string) =>
    (Array.isArray(items) ? items : [])
      .map((item) => {
        const document = item && typeof item === "object"
          ? item as Record<string, unknown>
          : {};
        return {
          id: toText(document.id || document._id).trim(),
          number: toText(document[numberKey]).trim(),
          date: toText(document.tanggal).trim(),
          isPaid: Boolean(document.isPaid),
          allocatedAmount: document.allocatedAmount === undefined || document.allocatedAmount === null
            ? null : parseNumberFromUnknown(document.allocatedAmount),
        };
      })
      .filter((item) => item.number);
  const items = (Array.isArray(row.items) ? row.items : [])
    .map((item) => {
      const progress = item && typeof item === "object"
        ? item as Record<string, unknown>
        : {};
      const namaBarang = toText(progress.namaBarang).trim();
      const unit = toText(progress.unit).trim();

      if (!namaBarang || !unit) return null;

      return {
        namaBarang,
        spesifikasi: toText(progress.spesifikasi).trim(),
        unit,
        orderedQty: parseNumberFromUnknown(progress.orderedQty),
        deliveredQty: parseNumberFromUnknown(progress.deliveredQty),
        billedQty: parseNumberFromUnknown(progress.billedQty),
        remainingDeliveryQty: parseNumberFromUnknown(progress.remainingDeliveryQty),
        remainingBillingQty: parseNumberFromUnknown(progress.remainingBillingQty),
      };
    })
    .filter((item): item is SalesOrderItemProgress => Boolean(item));
  const billingRow = row.billing && typeof row.billing === "object"
    ? row.billing as Record<string, unknown>
    : {};

  return {
    status,
    statusReason: String(row.statusReason || ""),
    automaticStatus: validStatuses.includes(automaticStatus) ? automaticStatus : status,
    isManualStatus: Boolean(row.isManualStatus),
    deliveryStatus:
      row.deliveryStatus === "complete" || row.deliveryStatus === "partial"
        ? row.deliveryStatus
        : "notDelivered",
    suratJalan: normalizeDocuments(row.suratJalan, "noSuratJalan"),
    invoices: normalizeDocuments(row.invoices, "noInvoice"),
    items,
    billing: {
      orderAmount: parseNumberFromUnknown(billingRow.orderAmount),
      invoicedAmount: parseNumberFromUnknown(billingRow.invoicedAmount),
      remainingAmount: parseNumberFromUnknown(billingRow.remainingAmount),
      isComplete: Boolean(billingRow.isComplete),
    },
  };
}

export function toPurchaseOrderItem(value: unknown): PurchaseOrderItem | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const row = value as Record<string, unknown>;
  const id = toText(row.id || row._id).trim();

  if (!id) {
    return null;
  }

  return {
    id,
    noPo: toText(row.noPo).trim(),
    tanggalPo: toText(row.tanggalPo).trim(),
    namaCustomer: parseReferenceId(row.namaCustomer),
    nominalPo: parseNumberFromUnknown(row.nominalPo),
    barang: Array.isArray(row.barang)
      ? row.barang
          .map((item, index) => toPurchaseOrderBarang(item, index))
          .filter((item): item is PurchaseOrderBarang => Boolean(item))
      : [],
    paymentTerm: normalizePaymentTerm(row.paymentTerm),
    tanggalInvoice: toText(row.tanggalInvoice || row.tanggalKirim).trim() || null,
    noInvoice: parseReferenceId(row.noInvoice),
    createdAt: toText(row.createdAt).trim(),
    updatedAt: toText(row.updatedAt).trim(),
    workflow: normalizeWorkflow(row.workflow),
    revision: parseNumberFromUnknown(row.revision),
    revisionHistory: Array.isArray(row.revisionHistory) ? row.revisionHistory.map((entry) => {
      const history = entry as Record<string, unknown>;
      return { revision: parseNumberFromUnknown(history.revision), reason: toText(history.reason), revisedAt: toText(history.revisedAt), affectedSuratJalan: parseNumberFromUnknown(history.affectedSuratJalan), affectedInvoices: parseNumberFromUnknown(history.affectedInvoices) };
    }) : [],
  };
}

export function toPurchaseOrderCustomerOption(value: unknown): PurchaseOrderCustomerOption | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const row = value as Record<string, unknown>;
  const id = toText(row.id || row._id).trim();

  if (!id) {
    return null;
  }

  return {
    id,
    nama: toDecodedText(row.nama).trim() || id,
    defaultPaymentTerm: normalizePaymentTerm(row.defaultPaymentTerm),
  };
}

function toPurchaseOrderInvoiceOption(value: unknown): PurchaseOrderInvoiceOption | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const row = value as Record<string, unknown>;
  const id = toText(row.id || row._id).trim();

  if (!id) {
    return null;
  }

  return {
    id,
    noInvoice: toText(row.noInvoice).trim() || id,
  };
}

function toPurchaseOrderBarang(value: unknown, index = 0): PurchaseOrderBarang | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const row = value as Record<string, unknown>;
  const namaBarang = toDecodedText(row.namaBarang).trim();
  const spesifikasi = toDecodedText(row.spesifikasi).trim();
  const kuantitas = parseNumberFromUnknown(row.kuantitas);
  const unit = toDecodedText(row.unit).trim();
  const hargaSatuan = parseNumberFromUnknown(row.hargaSatuan);
  const jumlah = parseNumberFromUnknown(row.jumlah, kuantitas * hargaSatuan);
  const urutan = parseNumberFromUnknown(row.urutan, index + 1);

  if (!namaBarang || kuantitas <= 0 || !unit || hargaSatuan < 0 || jumlah < 0) {
    return null;
  }

  return {
    urutan: Number.isInteger(urutan) && urutan > 0 ? urutan : index + 1,
    namaBarang,
    spesifikasi,
    kuantitas,
    unit,
    hargaSatuan,
    jumlah,
  };
}

function toNormalizedPurchaseOrderPayload(form: PurchaseOrderFormState) {
  const tanggalInvoice = toText(form.tanggalInvoice).trim();
  const noInvoice = toText(form.noInvoice).trim();
  const barang = purchaseOrderBarangRowsToList(form.barangRows);
  const barangTotal = calculatePurchaseOrderBarangTotal(barang);
  const nominalPo = parseNumberFromUnknown(form.nominalPo);

  return {
    noPo: toText(form.noPo).trim(),
    tanggalPo: toText(form.tanggalPo).trim(),
    namaCustomer: toText(form.namaCustomer).trim(),
    nominalPo: barang.length > 0 ? barangTotal : nominalPo,
    barang,
    paymentTerm: normalizePaymentTerm(form.paymentTerm || defaultPaymentTerm),
    tanggalInvoice: tanggalInvoice || null,
    noInvoice: noInvoice || null,
    statusReason: form.statusReason,
    workflowStatus: form.workflowStatus,
  };
}

export async function fetchPurchaseOrderList(
  query: PurchaseOrderListQuery, signal?: AbortSignal
): Promise<ServerListResult<PurchaseOrderItem>> {
  return fetchAdminList("purchase-orders", query, toPurchaseOrderItem, signal);
}

export async function fetchPurchaseOrderExportRows(query: PurchaseOrderFilter) {
  const { data } = await dataProvider.getList("purchase-orders", { filter: query });
  return data.map(toPurchaseOrderItem).filter((item): item is PurchaseOrderItem => Boolean(item));
}

export async function fetchPurchaseOrderById(id: string) {
  const purchaseOrderId = toText(id).trim();

  if (!purchaseOrderId) {
    return null;
  }

  const { data } = await dataProvider.getOne("purchase-orders", { id: purchaseOrderId });
  return toPurchaseOrderItem(data);
}

export async function fetchPurchaseOrderOptions() {
  const response = await dataProvider.request<PurchaseOrderOptionsResponse>("/api/purchase-orders/options");

  return {
    customerOptions: Array.isArray(response?.customerOptions)
      ? response.customerOptions
          .map(toPurchaseOrderCustomerOption)
          .filter((item): item is PurchaseOrderCustomerOption => Boolean(item))
      : [],
    invoiceOptions: Array.isArray(response?.invoiceOptions)
      ? response.invoiceOptions
          .map(toPurchaseOrderInvoiceOption)
          .filter((item): item is PurchaseOrderInvoiceOption => Boolean(item))
      : [],
  };
}

export async function createPurchaseOrder(form: PurchaseOrderFormState) {
  const { data } = await dataProvider.create("purchase-orders", {
    data: toNormalizedPurchaseOrderPayload(form),
  });
  return toPurchaseOrderItem(data);
}

export async function updatePurchaseOrder(
  id: string,
  form: PurchaseOrderFormState,
  options: { continueOnValidationWarning?: boolean } = {}
) {
  const payload = toNormalizedPurchaseOrderPayload(form);
  const { data } = await dataProvider.update("purchase-orders", {
    id, previousData: { id }, data: options.continueOnValidationWarning
      ? { ...payload, continueOnValidationWarning: true }
      : payload,
  });
  return toPurchaseOrderItem(data);
}

export async function deletePurchaseOrder(id: string) {
  await dataProvider.delete("purchase-orders", { id });
}

export function formatTanggal(value: string | null, locale: Locale = "id") {
  return formatAppDate(value, locale);
}

export function formatRupiah(value: number, locale: Locale = "id") {
  const numberLocale = locale === "en" ? "en-US" : "id-ID";

  return new Intl.NumberFormat(numberLocale, {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function toInputDate(value: string | null) {
  return toInputDateValue(value);
}

export function createEmptyPurchaseOrderBarangRow(): PurchaseOrderBarangFormRow {
  return {
    urutan: "",
    namaBarang: "",
    spesifikasi: "",
    kuantitas: "",
    unit: "",
    hargaSatuan: "",
  };
}

export function isPurchaseOrderBarangRowFilled(row: PurchaseOrderBarangFormRow) {
  return Boolean(
    row.namaBarang.trim() ||
      row.spesifikasi.trim() ||
      row.kuantitas.trim() ||
      row.unit.trim() ||
      row.hargaSatuan.trim()
  );
}

export function ensureTrailingEmptyPurchaseOrderBarangRow(
  rows: PurchaseOrderBarangFormRow[]
) {
  const normalizedRows = rows.map((row, index) => ({
    urutan: String(row.urutan || index + 1),
    namaBarang: String(row.namaBarang || ""),
    spesifikasi: String(row.spesifikasi || ""),
    kuantitas: String(row.kuantitas || ""),
    unit: String(row.unit || ""),
    hargaSatuan: String(row.hargaSatuan || ""),
  }));

  if (normalizedRows.length === 0) {
    return [createEmptyPurchaseOrderBarangRow()];
  }

  while (
    normalizedRows.length > 1 &&
    !isPurchaseOrderBarangRowFilled(normalizedRows[normalizedRows.length - 1]) &&
    !isPurchaseOrderBarangRowFilled(normalizedRows[normalizedRows.length - 2])
  ) {
    normalizedRows.pop();
  }

  const lastRow = normalizedRows[normalizedRows.length - 1];

  if (isPurchaseOrderBarangRowFilled(lastRow)) {
    return [...normalizedRows, createEmptyPurchaseOrderBarangRow()];
  }

  return normalizedRows;
}

export function purchaseOrderBarangRowsToList(rows: PurchaseOrderBarangFormRow[]) {
  return rows
    .map((row, index) => {
      const namaBarang = toDecodedText(row.namaBarang).trim();
      const spesifikasi = toDecodedText(row.spesifikasi).trim();
      const kuantitas = parseNumberFromUnknown(row.kuantitas);
      const unit = toDecodedText(row.unit).trim();
      const hargaSatuan = parseNumberFromUnknown(row.hargaSatuan);
      const jumlah = Math.round(kuantitas * hargaSatuan);

      return {
        urutan: parseNumberFromUnknown(row.urutan, index + 1),
        namaBarang,
        spesifikasi,
        kuantitas,
        unit,
        hargaSatuan,
        jumlah,
      };
    })
    .filter((_item, index) => isPurchaseOrderBarangRowFilled(rows[index]));
}

export function calculatePurchaseOrderBarangTotal(barang: PurchaseOrderBarang[]) {
  return barang.reduce((total, item) => total + item.jumlah, 0);
}

export function toPurchaseOrderFormState(item: PurchaseOrderItem): PurchaseOrderFormState {
  return {
    noPo: item.noPo,
    tanggalPo: toInputDate(item.tanggalPo),
    namaCustomer: item.namaCustomer,
    nominalPo: String(item.nominalPo),
    barangRows: ensureTrailingEmptyPurchaseOrderBarangRow(
      item.barang.map((barang) => ({
        urutan: String(barang.urutan),
        namaBarang: barang.namaBarang,
        spesifikasi: barang.spesifikasi,
        kuantitas: String(barang.kuantitas),
        unit: barang.unit,
        hargaSatuan: String(barang.hargaSatuan),
      }))
    ),
    paymentTerm: normalizePaymentTerm(item.paymentTerm),
    tanggalInvoice: toInputDate(item.tanggalInvoice),
    noInvoice: item.noInvoice,
    statusReason: item.workflow?.statusReason || "",
    workflowStatus: item.workflow?.status || "toDeliver",
  };
}

export function sortPurchaseOrderBarangByUrutan(barang: PurchaseOrderBarang[]) {
  return [...barang].sort((left, right) => left.urutan - right.urutan);
}
