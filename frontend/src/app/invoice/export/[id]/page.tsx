"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import { ApiLoadingState } from "../../../_components/api-loading-state";
import { ExportCurrencyValue } from "../../../_components/export-currency-value";
import { formatAppUppercaseDate } from "../../../_lib/date";
import { ApiRequestError } from "../../../_lib/api-client";
import { decodeHtmlEntities } from "../../../_lib/html-entities";
import { exportFontFamily } from "../../../_lib/export-font";
import {
  downloadJspreadsheetXlsxFile,
  sanitizeExcelFileName,
  type JspreadsheetExportWorksheet,
} from "../../../_lib/jspreadsheet-xlsx-export";
import { printDocumentWhenFontsReady } from "../../../_lib/print";
import { formatPaymentTermLabel } from "../../../_lib/payment-term";
import { useI18n } from "../../../_i18n/provider";
import { fetchCustomerById, type CustomerItem } from "../../../customer/_lib/customer";
import {
  fetchInvoiceById,
  invoiceBarangNoPoLabel,
  sortInvoiceBarangByUrutan,
  type InvoiceItem,
} from "../../_lib/invoice";

const companyProfile = {
  name: "CV. PRIMA PUTRA PERKASA",
  addressLines: [
    "Lindeteves Trade Centre Lt. 2 Blok B20 No. 6, Jl. Hayam Wuruk No.127, Jakarta",
    "Tel. 021. 6246441, 62320362",
  ],
};

const meiloonCustomerName = "PT. MEILOON TECHNOLOGY INDONESIA";
const maxxisCustomerName = "PT. MAXXIS INTERNATIONAL INDONESIA";

const paymentProfile = {
  nama: "CV. PRIMA PUTRA PERKASA",
  rekening: "588-511-9945",
  bank: "BCA (CABANG LTC GLODOK)",
};

const meiloonInvoiceProfile = {
  name: "PT. MEILOON TECHNOLOGY INDONESIA",
  npwp: "93.743.796.0-036.000",
  addressLines: [
    "Jl. Raya Subang Pagaden, Kawasan Industri Taifa,",
    "Gunung Sembung, Pagaden, Kabupaten Subang,",
    "Jawa Barat 41252 - Indonesia",
  ],
  attnFallback: "Mr. Pangzi Wang / Bu. Marchia",
};

const invoiceExportFontFamily = exportFontFamily;

type DefaultInvoiceTemplateRow = {
  no: string;
  namaBarang: string;
  qty: string;
  unit: string;
  hargaSatuan: string;
  jumlah: string;
};

type MeiloonInvoiceTemplateRow = {
  no: string;
  namaBarang: string;
  spesifikasi: string;
  unit: string;
  qty: string;
  hargaSatuan: string;
  jumlah: string;
  noPo: string;
};

function normalizeCustomerName(value: string) {
  return toUpperText(value);
}

function toExportText(value: unknown) {
  return decodeHtmlEntities(value).trim();
}

function toUpperText(value: unknown) {
  return toExportText(value).toUpperCase();
}

function roundCurrency(value: number) {
  return Math.round(Number(value || 0));
}

function formatPlainNumber(value: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(roundCurrency(value));
}

function formatQuantity(value: number) {
  if (!Number.isFinite(value)) {
    return "";
  }

  if (Number.isInteger(value)) {
    return String(value);
  }

  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(value);
}

function formatTemplateDate(value: string, locale: "id" | "en") {
  return formatAppUppercaseDate(value, locale);
}

function splitInvoiceBarangColumns(value: string) {
  const text = toExportText(value);
  const match = text.match(/^(.*)\s+\(([^()]*)\)$/);

  if (!match) {
    return {
      namaBarang: text,
      spesifikasi: "",
    };
  }

  return {
    namaBarang: String(match[1] || "").trim(),
    spesifikasi: String(match[2] || "").trim(),
  };
}

function formatInvoiceBarangLabel(namaBarang: string, spesifikasi = "") {
  const normalizedNamaBarang = toExportText(namaBarang);
  const normalizedSpesifikasi = toExportText(spesifikasi);

  if (!normalizedNamaBarang) {
    return "";
  }

  if (!normalizedSpesifikasi) {
    return normalizedNamaBarang;
  }

  return `${normalizedNamaBarang} (${normalizedSpesifikasi})`;
}

function resolveInvoiceBarangColumns(
  namaBarangValue: string,
  spesifikasiValue = ""
) {
  const namaBarang = toExportText(namaBarangValue);
  const spesifikasi = toExportText(spesifikasiValue);

  if (spesifikasi) {
    return {
      namaBarang,
      spesifikasi,
    };
  }

  return splitInvoiceBarangColumns(namaBarang);
}

function buildDefaultTemplateRows(invoice: InvoiceItem | null) {
  return sortInvoiceBarangByUrutan(invoice?.barang || []).map((barang) => ({
    no: String(barang.urutan),
    namaBarang: formatInvoiceBarangLabel(barang.namaBarang, barang.spesifikasi),
    qty: formatQuantity(Number(barang.kuantitas || 0)),
    unit: toUpperText(barang.unit),
    hargaSatuan: formatPlainNumber(Number(barang.hargaSatuan || 0)),
    jumlah: formatPlainNumber(Number(barang.jumlah || 0)),
  }));
}

function buildMeiloonTemplateRows(invoice: InvoiceItem | null) {
  return sortInvoiceBarangByUrutan(invoice?.barang || []).map((barang) => {
    const { namaBarang, spesifikasi } = resolveInvoiceBarangColumns(
      barang.namaBarang,
      barang.spesifikasi
    );

    return {
      no: String(barang.urutan),
      namaBarang,
      spesifikasi,
      unit: toUpperText(barang.unit),
      qty: formatQuantity(Number(barang.kuantitas || 0)),
      hargaSatuan: formatPlainNumber(Number(barang.hargaSatuan || 0)),
      jumlah: formatPlainNumber(Number(barang.jumlah || 0)),
      noPo: invoiceBarangNoPoLabel(barang, invoice?.noPoList || []),
    };
  });
}

type CommonTemplateProps = {
  t: (key: string, params?: Record<string, string | number>) => string;
};

type DefaultInvoiceTableProps = CommonTemplateProps & {
  rows: DefaultInvoiceTemplateRow[];
  className?: string;
  fillRemainingHeight?: boolean;
};

type CurrencyTableValueProps = {
  value: string;
  className?: string;
};

function CurrencyTableValue({ value, className = "text-[13px] leading-none" }: CurrencyTableValueProps) {
  const normalizedValue = String(value || "").trim();

  if (!normalizedValue) {
    return null;
  }

  return (
    <ExportCurrencyValue value={normalizedValue} className={`whitespace-nowrap ${className}`.trim()} />
  );
}

function DefaultInvoiceTable({
  rows,
  t,
  className = "",
  fillRemainingHeight = false,
}: DefaultInvoiceTableProps) {
  return (
    <div className={`flex flex-col overflow-hidden border border-black ${className}`.trim()}>
      <table
        className={`${fillRemainingHeight ? "h-full" : ""} w-full table-fixed border-collapse`.trim()}
      >
        <colgroup>
          <col style={{ width: "5%" }} />
          <col style={{ width: "49%" }} />
          <col style={{ width: "6%" }} />
          <col style={{ width: "8%" }} />
          <col style={{ width: "16%" }} />
          <col style={{ width: "16%" }} />
        </colgroup>
        <thead>
          <tr className="border-b border-black">
            <th className="border-r border-black px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.no")}
            </th>
            <th className="border-r border-black px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.namaBarang")}
            </th>
            <th className="border-r border-black px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.qty")}
            </th>
            <th className="border-r border-black px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.unit")}
            </th>
            <th className="border-r border-black px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.hargaSatuan")}
            </th>
            <th className="px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.jumlah")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={`default-invoice-row-${index}`}
              data-invoice-export-row="default"
            >
              <td className="border-r border-black px-1 py-[3px] text-center align-top text-[13px] leading-none">{row.no}</td>
              <td className="whitespace-normal break-words border-r border-black px-1.5 py-[3px] align-top text-[13px] leading-none">
                {row.namaBarang}
              </td>
              <td className="border-r border-black px-1 py-[3px] text-center align-top text-[13px] leading-none">{row.qty}</td>
              <td className="border-r border-black px-1 py-[3px] text-center align-top text-[13px] leading-none">{row.unit}</td>
              <td className="border-r border-black px-1 py-[3px] text-right align-top text-[13px] leading-none">
                <CurrencyTableValue value={row.hargaSatuan} className="text-[13px] leading-none" />
              </td>
              <td className="px-1 py-[3px] text-right align-top text-[13px] leading-none">
                <CurrencyTableValue value={row.jumlah} className="text-[13px] leading-none" />
              </td>
            </tr>
          ))}
          {fillRemainingHeight ? (
            <tr className="h-full">
              <td className="border-r border-black p-0" />
              <td className="border-r border-black p-0" />
              <td className="border-r border-black p-0" />
              <td className="border-r border-black p-0" />
              <td className="border-r border-black p-0" />
              <td className="p-0" />
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

type MeiloonInvoiceTableProps = CommonTemplateProps & {
  rows: MeiloonInvoiceTemplateRow[];
  className?: string;
  fillRemainingHeight?: boolean;
};

function MeiloonInvoiceTable({
  rows,
  t,
  className = "",
  fillRemainingHeight = false,
}: MeiloonInvoiceTableProps) {
  return (
    <div className={`flex flex-col overflow-hidden border-2 border-black ${className}`.trim()}>
      <table
        className={`${fillRemainingHeight ? "h-full" : ""} w-full table-fixed border-collapse`.trim()}
      >
        <colgroup>
          <col style={{ width: "4.5%" }} />
          <col style={{ width: "18%" }} />
          <col style={{ width: "22%" }} />
          <col style={{ width: "7%" }} />
          <col style={{ width: "5%" }} />
          <col style={{ width: "14%" }} />
          <col style={{ width: "15%" }} />
          <col style={{ width: "14.5%" }} />
        </colgroup>
        <thead>
          <tr className="border-b-2 border-black">
            <th className="border-r border-black px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.no")}
            </th>
            <th className="border-r border-black px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.namaBarang")}
            </th>
            <th className="border-r border-black px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.spesifikasi")}
            </th>
            <th className="border-r border-black px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.unit")}
            </th>
            <th className="border-r border-black px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.qty")}
            </th>
            <th className="border-r border-black px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.hargaSatuan")}
            </th>
            <th className="border-r border-black px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.jumlah")}
            </th>
            <th className="px-1 py-[1px] text-center align-middle text-[13px] leading-none">
              {t("invoice.export.table.noPo")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={`meiloon-invoice-row-${index}`}
              data-invoice-export-row="meiloon"
            >
              <td className="border-r border-black px-1 py-[3px] text-center align-top text-[13px] leading-none">{row.no}</td>
              <td className="whitespace-normal break-words border-r border-black px-1.5 py-[3px] align-top text-[13px] leading-none">
                {row.namaBarang}
              </td>
              <td className="border-r border-black px-1.5 py-[3px] align-top text-[13px] leading-none whitespace-pre-line">{row.spesifikasi}</td>
              <td className="border-r border-black px-1 py-[3px] text-center align-top text-[13px] leading-none">{row.unit}</td>
              <td className="border-r border-black px-1 py-[3px] text-center align-top text-[13px] leading-none">{row.qty}</td>
              <td className="border-r border-black px-1 py-[3px] text-right align-top text-[13px] leading-none">
                <CurrencyTableValue value={row.hargaSatuan} className="text-[13px] leading-none" />
              </td>
              <td className="border-r border-black px-1 py-[3px] text-right align-top text-[13px] leading-none">
                <CurrencyTableValue value={row.jumlah} className="text-[13px] leading-none" />
              </td>
              <td className="px-1 py-[3px] text-center align-top text-[13px] leading-none">{row.noPo}</td>
            </tr>
          ))}
          {fillRemainingHeight ? (
            <tr className="h-full">
              <td className="border-r border-black p-0" />
              <td className="border-r border-black p-0" />
              <td className="border-r border-black p-0" />
              <td className="border-r border-black p-0" />
              <td className="border-r border-black p-0" />
              <td className="border-r border-black p-0" />
              <td className="border-r border-black p-0" />
              <td className="p-0" />
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

type SheetKind = "single" | "first" | "middle" | "last";
type InvoicePageRange = { kind: SheetKind; start: number; end: number };

function paginateInvoice(heights: number[], capacity: Record<SheetKind, number>): InvoicePageRange[] {
  let remainingHeight = heights.reduce((sum, height) => sum + height, 0);
  if (remainingHeight <= capacity.single || heights.length === 0) {
    return [{ kind: "single", start: 0, end: heights.length }];
  }

  const pages: InvoicePageRange[] = [];
  const lastRowFitsWithFooter = heights[heights.length - 1] <= capacity.last;
  const limit = heights.length - (lastRowFitsWithFooter ? 1 : 0);
  let start = 0;
  do {
    const kind = pages.length === 0 ? "first" : "middle";
    let end = start;
    let height = 0;
    while (end < limit && height + heights[end] <= capacity[kind]) {
      height += heights[end];
      end += 1;
    }
    // Even a row taller than a whole sheet must advance the cursor.
    if (kind === "middle" && end === start && end < limit) {
      height = heights[end];
      end += 1;
    }
    pages.push({ kind, start, end });
    remainingHeight -= height;
    start = end;
  } while (start < limit && remainingHeight > capacity.last);

  pages.push({ kind: "last", start, end: heights.length });
  return pages;
}

type InvoiceSheetProps = {
  kind: SheetKind;
  isMeiloon: boolean;
  header: ReactNode;
  footer: ReactNode;
  children?: ReactNode;
  measuring?: boolean;
};

function InvoiceSheet({ kind, isMeiloon, header, footer, children, measuring }: InvoiceSheetProps) {
  const hasHeader = kind === "single" || kind === "first";
  const padding = isMeiloon ? "px-[5mm]" : "px-[4mm]";
  return (
    <section className={`invoice-print-page flex h-[11in] flex-col bg-white text-[13px] leading-[1.18] shadow-xl print:shadow-none ${
      kind === "first" || kind === "middle" ? "print:break-after-page" : ""
    }`}>
      <div className={`flex min-h-0 flex-1 flex-col py-[1cm] ${padding}`}>
        {hasHeader && header}
        <div
          data-invoice-slot={kind}
          className={`${hasHeader ? "mt-1" : ""} ${kind !== "last" || measuring ? "min-h-0 flex-1" : ""}`}
        >
          {children}
        </div>
        {kind === "last" && footer}
      </div>
      {kind === "single" && (
        <div className={`shrink-0 pb-[1cm] ${padding}`}>{footer}</div>
      )}
    </section>
  );
}

export default function InvoiceExportPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const invoiceId = String(params?.id || "").trim();
  const [invoice, setInvoice] = useState<InvoiceItem | null>(null);
  const [customer, setCustomer] = useState<CustomerItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const measureRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<{
    invoice: InvoiceItem;
    customer: CustomerItem | null;
    locale: string;
    pages: InvoicePageRange[];
  } | null>(null);

  useEffect(() => {
    let mounted = true;

    async function loadExportData() {
      if (!invoiceId) {
        if (mounted) {
          setErrorMessage(t("invoice.export.invalidId"));
          setIsLoading(false);
        }
        return;
      }

      setIsLoading(true);
      setErrorMessage("");

      try {
        const invoiceData = await fetchInvoiceById(invoiceId);

        if (!invoiceData) {
          if (mounted) {
            setErrorMessage(t("invoice.export.notFound"));
            setIsLoading(false);
          }
          return;
        }

        let customerData: CustomerItem | null = null;

        if (invoiceData.idCustomer) {
          try {
            customerData = await fetchCustomerById(invoiceData.idCustomer);
          } catch {
            customerData = null;
          }
        }

        if (!mounted) {
          return;
        }

        setInvoice(invoiceData);
        setCustomer(customerData);
      } catch (error) {
        if (!mounted) {
          return;
        }

        if (error instanceof ApiRequestError) {
          setErrorMessage(error.message || t("invoice.export.loadError"));
        } else {
          setErrorMessage(t("invoice.export.loadError"));
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    void loadExportData();

    return () => {
      mounted = false;
    };
  }, [invoiceId, t]);

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }

    const previousTitle = document.title;
    const noInvoice = String(invoice?.noInvoice || "").trim();

    if (noInvoice) {
      document.title = noInvoice;
    }

    return () => {
      document.title = previousTitle;
    };
  }, [invoice?.noInvoice]);

  const isMeiloonCustomer = useMemo(
    () => normalizeCustomerName(customer?.nama || "") === meiloonCustomerName,
    [customer?.nama]
  );
  const isMaxxisCustomer = useMemo(
    () => normalizeCustomerName(customer?.nama || "") === maxxisCustomerName,
    [customer?.nama]
  );
  const templateDate = useMemo(() => formatTemplateDate(invoice?.tanggal || "", locale), [invoice?.tanggal, locale]);
  const customerName = useMemo(() => toUpperText(customer?.nama || ""), [customer?.nama]);
  const customerAddress = useMemo(() => toUpperText(customer?.alamat || ""), [customer?.alamat]);
  const noSuratJalanLabel = useMemo(
    () =>
      (invoice?.noSuratJalan || [])
        .map((item) => String(item || "").trim())
        .filter(Boolean)
        .join(", "),
    [invoice?.noSuratJalan]
  );
  const customerNpwp = useMemo(() => String(customer?.npwp || "").trim() || "-", [customer?.npwp]);
  const defaultBeforeTaxTotalLabel = isMaxxisCustomer
    ? t("invoice.export.summary.dpp")
    : t("invoice.export.default.summary.beforeTaxTotal");
  const defaultPpnLabel = isMaxxisCustomer
    ? t("invoice.export.summary.ppnNoRate")
    : t("invoice.export.summary.ppn", { rate: invoice?.ppnRate || 0 });
  const paymentTermNote = t("invoice.export.note.paymentTerm", {
    paymentTerm: formatPaymentTermLabel(invoice?.paymentTerm || { type: "net", netDays: 30, downPaymentPercent: 0, remainingPaymentPercent: 100 }, {
      cashBeforeDelivery: t("paymentTerm.cashBeforeDelivery"),
      cashOnDelivery: t("paymentTerm.cashOnDelivery"),
      days: t("common.days"),
    }),
  });

  const meiloonCustomerNameValue = useMemo(
    () => String(customer?.nama || meiloonInvoiceProfile.name).trim(),
    [customer?.nama]
  );
  const meiloonCustomerAddress = useMemo(() => {
    const address = String(customer?.alamat || "").trim();

    if (address) {
      return address;
    }

    return meiloonInvoiceProfile.addressLines.join("\n");
  }, [customer?.alamat]);
  const meiloonCustomerAttn = useMemo(
    () => String(customer?.atasNama || meiloonInvoiceProfile.attnFallback).trim(),
    [customer?.atasNama]
  );

  const defaultRows = useMemo(() => buildDefaultTemplateRows(invoice), [invoice]);
  const meiloonRows = useMemo(() => buildMeiloonTemplateRows(invoice), [invoice]);

  const dppValue = useMemo(() => {
    if (!invoice?.isPpn) {
      return roundCurrency(Number(invoice?.subtotal || 0));
    }

    const rate = Number(invoice?.ppnRate || 0);

    if (rate <= 0) {
      return roundCurrency(Number(invoice?.subtotal || 0));
    }

    return roundCurrency((Number(invoice?.subtotal || 0) * rate) / (rate + 1));
  }, [invoice?.isPpn, invoice?.ppnRate, invoice?.subtotal]);

  const dppRatio = useMemo(() => {
    const rate = Number(invoice?.ppnRate || 0);

    if (rate <= 0) {
      return "-";
    }

    return `${rate}/${rate + 1}`;
  }, [invoice?.ppnRate]);

  const meiloonPpnRate = useMemo(() => {
    if (!invoice?.isPpn) {
      return Number(invoice?.ppnRate || 0);
    }

    const rate = Number(invoice?.ppnRate || 0);

    if (rate <= 0) {
      return 0;
    }

    return rate + 1;
  }, [invoice?.isPpn, invoice?.ppnRate]);

  const meiloonPpnAmount = useMemo(() => {
    if (!invoice?.isPpn) {
      return 0;
    }

    const rate = Number(invoice?.ppnRate || 0);

    if (rate <= 0) {
      return roundCurrency(Number(invoice?.ppnAmount || 0));
    }

    return roundCurrency((dppValue * (rate + 1)) / 100);
  }, [dppValue, invoice?.isPpn, invoice?.ppnAmount, invoice?.ppnRate]);

  function handleExportExcel() {
    if (!invoice) {
      return;
    }

    const worksheets: JspreadsheetExportWorksheet[] = [
      {
        name: "Detail Barang",
        rows: [
          [
            t("invoice.excel.column.namaBarang"),
            t("invoice.excel.column.spek"),
            t("invoice.excel.column.qty"),
            t("invoice.excel.column.hargaSatuan"),
            t("invoice.excel.column.hargaTotal"),
          ],
          ...sortInvoiceBarangByUrutan(invoice.barang).map((barang) => [
            barang.namaBarang || "-",
            barang.spesifikasi || "-",
            barang.kuantitas,
            barang.hargaSatuan,
            barang.jumlah,
          ]),
        ],
      },
    ];

    downloadJspreadsheetXlsxFile(
      `invoice-${sanitizeExcelFileName(invoice.noInvoice || invoice.id || "detail")}.xlsx`,
      worksheets
    );
  }

  const header = invoice && (
    <>
      <div className={`flex items-start justify-between gap-8 ${isMeiloonCustomer ? "pt-4" : "pt-3"}`}>
        <div className="max-w-[58%]">
          <p className="text-[17px]">{companyProfile.name}</p>
          {companyProfile.addressLines.map((line) => (
            <p key={line} className="text-[13px] leading-[1.18]">
              {line}
            </p>
          ))}
        </div>

        <div className={`shrink-0 text-[13px] ${isMeiloonCustomer ? "pt-3" : "pt-2"}`}>
          <div className="grid grid-cols-[86px_12px_1fr] gap-x-1">
            <span>{t("invoice.export.tanggalLabel")}</span>
            <span>:</span>
            <span>{templateDate}</span>
            <span>{t("invoice.export.noInvoiceLabel")}</span>
            <span>:</span>
            <span>{invoice.noInvoice || "-"}</span>
          </div>
        </div>
      </div>

      <div className="mt-1 border-t-2 border-black pt-1">
        <div className="flex items-center justify-between">
          <p className="text-[13px] italic">{t("invoice.export.customerLabel")}</p>
          <p className="text-[17px] italic">{t("invoice.export.title")}</p>
        </div>

        {isMeiloonCustomer ? (
          <div className="mt-0.5 w-[50%] border-2 border-black px-1.5 py-0.5">
            <p className="text-[13px] leading-[1.1]">{meiloonCustomerNameValue || meiloonInvoiceProfile.name}</p>
            <p className="text-[13px] leading-[1.12]">
              {t("invoice.export.customerNpwpLabel")} : {String(customer?.npwp || "").trim() || meiloonInvoiceProfile.npwp}
            </p>
            <p className="whitespace-pre-line text-[13px] leading-[1.12]">{meiloonCustomerAddress}</p>
            <p className="text-[13px] leading-[1.12]">ATTN : {meiloonCustomerAttn || meiloonInvoiceProfile.attnFallback}</p>
          </div>
        ) : (
          <div className="mt-0.5 grid grid-cols-[50%_1fr] gap-3">
            <div className="border border-black px-1.5 py-0.5">
              <p className="text-[13px] leading-[1.1]">{customerName || "-"}</p>
              <p className="text-[13px] leading-[1.12]">
                {t("invoice.export.customerNpwpLabel")} : {customerNpwp}
              </p>
              <p className="whitespace-pre-line text-[13px] leading-[1.12]">{customerAddress || "-"}</p>
            </div>

            <div className="pl-[26%] pt-0.5 text-[13px]">
              <div className="grid grid-cols-[88px_8px_1fr] gap-x-0">
                <span>{t("invoice.export.noPoLabel")}</span>
                <span>:</span>
                <span>{invoice.noPo || "-"}</span>
                <span>{t("invoice.export.noSuratJalanLabel")}</span>
                <span>:</span>
                <span>{noSuratJalanLabel || "-"}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );

  const summary: [string, number | undefined][] = isMeiloonCustomer
    ? [
        [t("invoice.export.summary.subtotal"), invoice?.subtotal],
        [t("invoice.export.summary.dppNilaiLain", { ratio: dppRatio }), dppValue],
        [t("invoice.export.summary.ppn", { rate: meiloonPpnRate }), meiloonPpnAmount],
      ]
    : [
        [defaultBeforeTaxTotalLabel, invoice?.subtotal],
        [defaultPpnLabel, invoice?.ppnAmount],
      ];
  summary.push([t("invoice.export.summary.total"), invoice?.grandTotal]);
  const border = isMeiloonCustomer ? "border-2" : "border";
  const summaryPadding = isMeiloonCustomer ? "py-1" : "py-0.5";
  const footer = invoice && (
    <div className={`mt-2 grid gap-3 ${isMeiloonCustomer ? "grid-cols-[0.9fr_0.8fr]" : "grid-cols-[0.86fr_0.68fr]"}`}>
      <div className="space-y-2">
        <div className={`${border} border-black px-2 py-1`}>
          <p className="text-[13px]">{t("invoice.export.payment.title")}</p>
          <div className="mt-0.5 grid grid-cols-[52px_10px_1fr] gap-x-1 text-[13px]">
            <span>{t("invoice.export.payment.nameLabel")}</span>
            <span>:</span>
            <span>{paymentProfile.nama}</span>
            <span>{t("invoice.export.payment.accountLabel")}</span>
            <span>:</span>
            <span>{paymentProfile.rekening}</span>
            <span>{t("invoice.export.payment.bankLabel")}</span>
            <span>:</span>
            <span>{paymentProfile.bank}</span>
          </div>
        </div>

        <div>
          <p className="text-[13px]">{t("invoice.export.noteTitle")}</p>
          <ol className="mt-0.5 list-decimal pl-5 text-[13px] leading-[1.2]">
            <li>{t("invoice.export.note.1")}</li>
            <li>{t("invoice.export.note.2")}</li>
            <li>{paymentTermNote}</li>
          </ol>
        </div>
      </div>

      <div className="space-y-2">
        <div className={`${border} border-black`}>
          {summary.map(([label, amount]) => (
            <div key={label} className="grid grid-cols-[1fr_150px] border-b border-black text-[13px] last:border-b-0">
              <div className={`border-r border-black px-2 ${summaryPadding}`}>{label}</div>
              <div className={`px-2 ${summaryPadding}`}>
                <CurrencyTableValue value={formatPlainNumber(Number(amount || 0))} />
              </div>
            </div>
          ))}
        </div>
        <div className={`ml-auto w-[200px] text-center ${isMeiloonCustomer ? "pt-5" : "pt-4"}`}>
          <p className="text-[13px]">{t("invoice.export.signature.regards")}</p>
          <div className="h-[96px]" />
        </div>
      </div>
    </div>
  );

  function renderTable(start: number, end: number, fillRemainingHeight: boolean) {
    const props = { t, fillRemainingHeight, className: fillRemainingHeight ? "h-full" : "" };
    return isMeiloonCustomer
      ? <MeiloonInvoiceTable rows={meiloonRows.slice(start, end)} {...props} />
      : <DefaultInvoiceTable rows={defaultRows.slice(start, end)} {...props} />;
  }

  useEffect(() => {
    const root = measureRef.current;
    if (!root || !invoice || isLoading) return;
    let cancelled = false;

    async function measure() {
      await document.fonts.ready;
      if (cancelled || !root || !invoice) return;
      const table = root.querySelector<HTMLElement>("[data-invoice-natural-table]");
      if (!table) return;

      const heights = Array.from(table.querySelectorAll("tbody tr"), row => row.getBoundingClientRect().height);
      // Includes the actual column headings and both outer borders of this template.
      const tableOverhead = table.getBoundingClientRect().height - heights.reduce((sum, height) => sum + height, 0);
      function availableHeight(kind: SheetKind) {
        const slot = root?.querySelector(`[data-invoice-slot="${kind}"]`);
        return Math.floor((slot?.getBoundingClientRect().height ?? 0) - tableOverhead);
      }

      const pages = paginateInvoice(heights, {
        single: availableHeight("single"),
        first: availableHeight("first"),
        middle: availableHeight("middle"),
        last: availableHeight("last"),
      });
      setLayout({ invoice, customer, locale, pages });
    }

    const frame = requestAnimationFrame(() => { void measure(); });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [invoice, customer, locale, isLoading]);

  const pages = layout && layout.invoice === invoice && layout.customer === customer && layout.locale === locale
    ? layout.pages
    : null;
  const sheetProps = { isMeiloon: isMeiloonCustomer, header, footer };

  return (
    <>
      <style jsx global>{`
        @page {
          size: letter portrait;
          margin: 0;
        }

        @media print {
          html,
          body {
            background: #ffffff !important;
          }

          body {
            margin: 0;
            padding: 0;
          }

          .invoice-print-page {
            overflow: hidden !important;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }

          .invoice-print-page tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      <main className="export-normal-weight min-h-screen bg-slate-200/60 px-3 py-4 print:bg-white print:px-0 print:py-0">
        <div className="mx-auto flex w-full max-w-[8.5in] items-center justify-between gap-3 pb-4 print:hidden">
          <div>
            <h1 className="text-lg text-slate-900">{t("invoice.export.previewTitle")}</h1>
            <p className="text-sm text-slate-600">{t("invoice.export.previewDescription")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!invoice}
              className="rounded-lg border border-emerald-300 bg-emerald-700 px-4 py-2 text-sm text-white hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t("common.exportExcel")}
            </button>
            <button
              type="button"
              onClick={printDocumentWhenFontsReady}
              disabled={isLoading || !pages}
              className="rounded-lg border border-sky-300 bg-sky-700 px-4 py-2 text-sm text-white hover:bg-sky-600"
            >
              {t("common.print")}
            </button>
            <button
              type="button"
              onClick={() => {
                window.close();
                router.push("/invoice");
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
            >
              {t("common.close")}
            </button>
          </div>
        </div>

        {invoice && !isLoading && !errorMessage && (
          <div
            ref={measureRef}
            aria-hidden="true"
            className="invisible pointer-events-none fixed left-[-10000px] top-0 w-[8.5in] text-black tracking-[0.05em] print:hidden"
            style={{ fontFamily: invoiceExportFontFamily }}
          >
            <div className={`text-[13px] leading-[1.18] ${isMeiloonCustomer ? "px-[5mm]" : "px-[4mm]"}`}>
              <div data-invoice-natural-table>{renderTable(0, invoice.barang.length, false)}</div>
            </div>
            {(["single", "first", "middle", "last"] as const).map(kind => (
              <InvoiceSheet key={kind} kind={kind} {...sheetProps} measuring />
            ))}
          </div>
        )}

        {isLoading || (invoice && !pages && !errorMessage) ? (
          <div className="mx-auto max-w-[8.5in] print:hidden">
            <ApiLoadingState />
          </div>
        ) : errorMessage ? (
          <section className="mx-auto max-w-[8.5in] rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 print:hidden">
            <p>{errorMessage}</p>
          </section>

        ) : invoice && pages ? (
          <div className="overflow-x-auto print:overflow-visible">
            <div
              className="mx-auto w-[8.5in] space-y-4 text-black tracking-[0.05em] print:space-y-0"
              style={{ fontFamily: invoiceExportFontFamily }}
            >
              {pages.map(({ kind, start, end }) => (
                <InvoiceSheet key={`${kind}-${start}`} kind={kind} {...sheetProps}>
                  {(kind !== "last" || end > start) && renderTable(start, end, kind !== "last")}
                </InvoiceSheet>
              ))}
            </div>
          </div>
        ) : null}
      </main>
    </>
  );
}
