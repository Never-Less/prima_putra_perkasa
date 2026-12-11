const { FinanceOpenItem } = require("../../models/Finance");
const { documentMutation } = require("../../utils/document-mutation");
const express = require("express");

const { Invoice } = require("../../models/Invoice");
const { syncPurchaseOrderByNoPo } = require("../../utils/sync-purchase-order-from-invoice");
const { getInvoiceNoPoList } = require("./sanitize-invoice");
const { isValidId } = require("./validators");

const router = express.Router();

router.delete("/:id", documentMutation(async (req, res) => {
  const id = String(req.params.id || "");

  if (!isValidId(id)) {
    return res.status(400).json({ message: "invalid invoice id" });
  }

  try {
    if (await FinanceOpenItem.exists({ kind: "receivable", sourceId: id })) {
      return res.status(409).json({ message: "Dokumen memiliki riwayat Finance. Gunakan koreksi atau nota kredit agar hubungan jurnal tetap utuh." });
    }

    const invoice = await Invoice.findByIdAndDelete(id);

    if (!invoice) {
      return res.status(404).json({ message: "invoice not found" });
    }

    for (const noPoValue of getInvoiceNoPoList(invoice)) {
      await syncPurchaseOrderByNoPo(noPoValue);
    }

    return res.json({
      message: "invoice deleted",
    });
  } catch (_error) {
    if (_error?.hasErrorLabel?.("TransientTransactionError")) throw _error;
    return res.status(500).json({ message: "failed to delete invoice" });
  }
}));

module.exports = router;
