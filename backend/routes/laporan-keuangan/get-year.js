const express = require("express");
const { LaporanKeuangan } = require("../../models/LaporanKeuangan");
const { Invoice } = require("../../models/Invoice");
const { sanitizeLaporanKeuangan } = require("./sanitize-laporan-keuangan");

const router = express.Router();

router.get("/year", async (req, res) => {
  const year = String(req.query.year || "");
  if (!/^\d{4}$/.test(year)) return res.status(400).json({ message: "Tahun laporan tidak valid." });

  // Use the same date boundaries as the monthly invoice list.
  const periods = Array.from({ length: 12 }, (_, index) => {
    const month = year + "-" + String(index + 1).padStart(2, "0");
    const lastDay = new Date(Number(year), index + 1, 0).getDate();
    const end = new Date(month + "-" + lastDay);
    end.setHours(23, 59, 59, 999);
    return { month, start: new Date(month + "-01"), end };
  });

  try {
    const [reports, invoices] = await Promise.all([
      LaporanKeuangan.find({ bulan: { $in: periods.map(period => period.month) } }).lean(),
      Invoice.find({ tanggal: { $gte: periods[0].start, $lte: periods[11].end } }, "tanggal grandTotal").lean(),
    ]);
    const months = periods.map(({ month, start, end }) => {
      const report = reports.find(row => row.bulan === month);
      return {
        bulan: month,
        laporanKeuangan: report ? sanitizeLaporanKeuangan(report) : null,
        invoices: invoices.filter(row => row.tanggal >= start && row.tanggal <= end)
          .map(row => ({ id: row._id, grandTotal: row.grandTotal })),
      };
    });
    return res.json({ months });
  } catch {
    return res.status(500).json({ message: "Laporan tahunan gagal dimuat." });
  }
});

module.exports = router;
