import { dataProvider } from "../../_lib/admin-data";
import type { InvoiceItem } from "../../invoice/_lib/invoice";
import {
  calculatePembelianStockTotalByMonth,
  getPembelianPaymentStatus,
  fetchPembelianRows,
  type PembelianItem,
} from "../../pembelian/_lib/pembelian";

export type RincianBiayaItem = {
  namaBiaya: string;
  jumlah: number;
};

export type LaporanKeuanganItem = {
  id: string;
  bulan: string;
  rincianBiaya: RincianBiayaItem[];
  totalBiayaOperasional: number;
  createdAt: string;
  updatedAt: string;
};

export type LaporanKeuanganFormState = {
  bulan: string;
  rincianBiaya: RincianBiayaItem[];
};

export type LaporanKeuanganMonthSummary = {
  bulan: string;
  totalInvoice: number;
  totalPembelian: number;
  totalStockBarang: number;
  totalPembayaranSupplier: number;
  totalHutangSupplier: number;
  grossProfit: number;
  totalBiayaOperasional: number;
  netProfit: number;
};

export type PembelianPaymentSummary = {
  totalPembayaranSupplier: number;
  totalHutangSupplier: number;
};

type LaporanKeuanganResponse = {
  laporanKeuangan?: unknown;
};

type AppLocale = "id" | "en";

function toText(value: unknown) {
  if (typeof value === "string") {
    return value;
  }

  if (value === null || value === undefined) {
    return "";
  }

  return String(value);
}

function toNumber(value: unknown) {
  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
}

function toRincianBiayaItem(value: unknown): RincianBiayaItem | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const row = value as Record<string, unknown>;
  const namaBiaya = toText(row.namaBiaya).trim();

  if (!namaBiaya) {
    return null;
  }

  return {
    namaBiaya,
    jumlah: Math.max(0, toNumber(row.jumlah)),
  };
}

function toLaporanKeuanganItem(value: unknown): LaporanKeuanganItem | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const row = value as Record<string, unknown>;
  const id = toText(row.id || row._id).trim();
  const bulan = toText(row.bulan).trim();

  if (!id || !bulan) {
    return null;
  }

  const rincianBiaya = Array.isArray(row.rincianBiaya)
    ? row.rincianBiaya
        .map(toRincianBiayaItem)
        .filter((item): item is RincianBiayaItem => Boolean(item))
    : [];

  return {
    id,
    bulan,
    rincianBiaya,
    totalBiayaOperasional: Math.max(0, toNumber(row.totalBiayaOperasional)),
    createdAt: toText(row.createdAt).trim(),
    updatedAt: toText(row.updatedAt).trim(),
  };
}

export function getCurrentMonthValue() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");

  return `${year}-${month}`;
}

export function getCurrentYearValue() {
  return getCurrentMonthValue().slice(0, 4);
}

export function getYearMonthValues(value: string) {
  const year = Number(value);

  if (!Number.isInteger(year) || year < 1000 || year > 9999) {
    return [];
  }

  return Array.from({ length: 12 }, (_item, index) => {
    const month = String(index + 1).padStart(2, "0");
    return `${year}-${month}`;
  });
}

export function getMonthDateRange(value: string) {
  const [year, month] = value.split("-").map(Number);

  if (!year || !month) {
    return {
      tanggalDari: "",
      tanggalSampai: "",
    };
  }

  const tanggalDari = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDate = new Date(year, month, 0).getDate();
  const tanggalSampai = `${year}-${String(month).padStart(2, "0")}-${String(lastDate).padStart(2, "0")}`;

  return {
    tanggalDari,
    tanggalSampai,
  };
}

export function formatLaporanKeuanganMonth(value: string, locale: AppLocale) {
  const [year, month] = value.split("-").map(Number);

  if (!year || !month) {
    return value || "-";
  }

  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "id-ID", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, 1));
}

export function formatLaporanKeuanganCurrency(value: number, locale: AppLocale) {
  return new Intl.NumberFormat(locale === "en" ? "en-US" : "id-ID", {
    currency: "IDR",
    maximumFractionDigits: 0,
    style: "currency",
  }).format(value);
}

export function buildPurchaseTotalByInvoiceId(pembelianRows: PembelianItem[]) {
  const map = new Map<string, number>();

  pembelianRows.forEach((row) => {
    const invoiceId = String(row.idInvoice || "").trim();

    if (!invoiceId) {
      return;
    }

    const rowTotal = Number(row.nilaiNota || 0);

    map.set(invoiceId, (map.get(invoiceId) || 0) + rowTotal);
  });

  return map;
}

function toDateKey(value: string | null | undefined) {
  const normalizedValue = String(value || "").trim();
  const isoDateMatch = normalizedValue.match(/^(\d{4}-\d{2}-\d{2})/);

  if (isoDateMatch) {
    return isoDateMatch[1];
  }

  const parsedDate = new Date(normalizedValue);

  if (Number.isNaN(parsedDate.getTime())) {
    return "";
  }

  const year = parsedDate.getFullYear();
  const month = String(parsedDate.getMonth() + 1).padStart(2, "0");
  const day = String(parsedDate.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function calculatePembelianPaymentSummaryByMonth(
  pembelianRows: PembelianItem[],
  bulan: string
): PembelianPaymentSummary {
  const { tanggalDari, tanggalSampai } = getMonthDateRange(bulan);

  if (!tanggalDari || !tanggalSampai) {
    return {
      totalPembayaranSupplier: 0,
      totalHutangSupplier: 0,
    };
  }

  return pembelianRows.reduce<PembelianPaymentSummary>(
    (summary, row) => {
      const tanggalNota = toDateKey(row.tanggalNota);
      const tanggalBayarEfektif = row.hutang
        ? toDateKey(row.tanggalBayar)
        : tanggalNota;
      const rowTotal = Math.max(0, Number(row.nilaiNota || 0));

      if (
        tanggalBayarEfektif &&
        tanggalBayarEfektif >= tanggalDari &&
        tanggalBayarEfektif <= tanggalSampai
      ) {
        summary.totalPembayaranSupplier += rowTotal;
      }

      if (
        row.hutang &&
        tanggalNota &&
        tanggalNota <= tanggalSampai &&
        getPembelianPaymentStatus(row) === "unpaid"
      ) {
        summary.totalHutangSupplier += rowTotal;
      }

      return summary;
    },
    {
      totalPembayaranSupplier: 0,
      totalHutangSupplier: 0,
    }
  );
}

export function calculateLaporanKeuanganMonthSummary({
  bulan,
  invoiceRows,
  laporanKeuangan,
  pembelianRows,
}: {
  bulan: string;
  invoiceRows: Pick<InvoiceItem, "id" | "grandTotal">[];
  laporanKeuangan: LaporanKeuanganItem | null;
  pembelianRows: PembelianItem[];
}): LaporanKeuanganMonthSummary {
  const purchaseTotalByInvoiceId = buildPurchaseTotalByInvoiceId(pembelianRows);
  const totalInvoice = invoiceRows.reduce(
    (total, row) => total + Number(row.grandTotal || 0),
    0
  );
  const totalPembelian = invoiceRows.reduce(
    (total, row) => total + (purchaseTotalByInvoiceId.get(row.id) || 0),
    0
  );
  const totalStockBarang = calculatePembelianStockTotalByMonth(pembelianRows, bulan);
  const { totalPembayaranSupplier, totalHutangSupplier } =
    calculatePembelianPaymentSummaryByMonth(pembelianRows, bulan);
  const grossProfit = totalInvoice - totalPembelian;
  const totalBiayaOperasional = laporanKeuangan?.totalBiayaOperasional || 0;
  const netProfit = grossProfit - totalBiayaOperasional;

  return {
    bulan,
    totalInvoice,
    totalPembelian,
    totalStockBarang,
    totalPembayaranSupplier,
    totalHutangSupplier,
    grossProfit,
    totalBiayaOperasional,
    netProfit,
  };
}

export async function fetchYearSummary(year: string, signal: AbortSignal) {
  type Month = {
    bulan: string;
    laporanKeuangan: unknown;
    invoices: Pick<InvoiceItem, "id" | "grandTotal">[];
  };
  const [result, pembelians] = await Promise.all([
    dataProvider.request<{ months: Month[] }>(`/api/laporan-keuangan/year?year=${encodeURIComponent(year)}`, { signal }),
    fetchPembelianRows(),
  ]);
  const summaries = result.months.map(month => calculateLaporanKeuanganMonthSummary({
    bulan: month.bulan,
    invoiceRows: month.invoices,
    laporanKeuangan: toLaporanKeuanganItem(month.laporanKeuangan),
    pembelianRows: pembelians,
  }));
  return { summaries, pembelians };
}

export async function fetchLaporanKeuangan(bulan: string, signal?: AbortSignal) {
  const response = await dataProvider.request<LaporanKeuanganResponse>(
    `/api/laporan-keuangan?bulan=${encodeURIComponent(bulan)}`, { signal }
  );

  return toLaporanKeuanganItem(response?.laporanKeuangan);
}

export async function saveLaporanKeuangan(form: LaporanKeuanganFormState) {
  const response = await dataProvider.request<LaporanKeuanganResponse>("/api/laporan-keuangan", {
    method: "POST",
    body: form,
    invalidateCachePaths: "/api/laporan-keuangan",
  });

  return toLaporanKeuanganItem(response?.laporanKeuangan);
}
