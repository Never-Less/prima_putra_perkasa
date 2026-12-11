const mongoose = require("mongoose");
const {
  accountTypes,
  assertBalancedSplits,
} = require("../services/finance/rules");
const { Schema } = mongoose;
const id = (ref, required = true) => ({
  type: Schema.Types.ObjectId,
  ref,
  required,
});
const integer = { type: String, required: true, match: /^\d+$/ };
const opts = { timestamps: true, strict: "throw" };
const accountSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, maxlength: 30 },
    name: { type: String, required: true, maxlength: 150 },
    description: { type: String, default: "", maxlength: 500 },
    accountType: { type: String, enum: accountTypes, required: true },
    parentId: id("FinanceAccount", false),
    currency: { type: String, enum: ["IDR"], default: "IDR" },
    isActive: { type: Boolean, default: true },
    isHidden: {type:Boolean,default:false},
    isPlaceholder: { type: Boolean, default: false },
  },
  opts,
);
const lineSchema = new Schema(
  {
    accountId: id("FinanceAccount"),
    debitMinor: integer,
    creditMinor: integer,
    memo: { type: String, default: "", maxlength: 500 },
    reconcileState: { type: String, enum: ["n", "c", "y", "v"], default: "n" },
    reconcileDate: String,
  },
  { _id: false },
);
const journalSchema = new Schema(
  {
    postingDate: { type: String, required: true, index: true },
    documentDate: { type: String, required: true },
    reference: { type: String, default: "", maxlength: 100 },
    description: { type: String, default: "", maxlength: 500 },
    currency: { type: String, enum: ["IDR"], default: "IDR" },
    state: {
      type: String,
      enum: ["draft", "posted", "reversed"],
      default: "draft",
      index: true,
    },
    cashFlowCategory: {
      type: String,
      enum: ["operating", "investing", "financing", "unclassified"],
      default: "unclassified",
    },
    lines: {
      type: [lineSchema],
      required: true,
      validate: {
        validator(lines) {
          if (this.isVoided) {
            assertBalancedSplits(this.voidedLines);
            if (lines.length !== this.voidedLines.length || lines.some((l,i) => l.debitMinor !== "0" || l.creditMinor !== "0" || l.reconcileState !== "v" || String(l.accountId) !== String(this.voidedLines[i].accountId))) throw new Error("journal.immutable");
          } else assertBalancedSplits(lines);
          return true;
        },
      },
    },
    isVoided: {type:Boolean, default:false},
    voidReason: {type:String, default:"", maxlength:500},
    voidedLines: {type:[lineSchema], default:undefined},
    sourceKey: { type: String, required: true, unique: true },
    sourceType: {
      type: String,
      enum: [
        "manual",
        "invoice",
        "bill",
        "payment",
        "transfer",
        "reversal",
        "creditNote", "creditRefund",
      ],
      required: true,
    },
    sourceId: String,
    sourceSnapshot: Schema.Types.Mixed,
    taxInvoiceReference: { type: String, default: "", maxlength: 100 },
    reversalOf: id("FinanceJournal", false),
    reversedBy: id("FinanceJournal", false),
    createdBy: id("User"),
    postedBy: id("User", false),
    deletedAt: { type: Date, default: null },
    deletedBy: id("User", false),
    deletionReason: { type: String, default: "", maxlength: 500 },
    revision: { type: Number, default: 0, min: 0 },
  },
  opts,
);
journalSchema.index({ "lines.accountId": 1, postingDate: 1 });
const periodSchema = new Schema(
  {
    month: {
      type: String,
      required: true,
      unique: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
    },
    isLocked: { type: Boolean, required: true },
    reason: { type: String, required: true },
    changedBy: id("User"),
  },
  opts,
);
const accessSchema = new Schema(
  {
    userId: { ...id("User"), unique: true },
    financeRole: { type: String, enum: ["staff", "viewer"], required: true },
  },
  opts,
);
const auditSchema = new Schema(
  {
    actorId: id("User"),
    action: { type: String, required: true },
    recordId: { type: String, required: true },
    details: Schema.Types.Mixed,
  },
  opts,
);
const openItemSchema = new Schema(
  {
    state: { type: String, enum: ["active", "unposted"], default: "active" },
    kind: { type: String, enum: ["receivable", "payable"], required: true },
    sourceId: { type: String, required: true },
    journalId: id("FinanceJournal"),
    partyId: { type: Schema.Types.ObjectId, required: true },
    partyName: { type: String, required: true },
    reference: { type: String, required: true },
    documentDate: { type: String, required: true },
    postingDate: { type: String, required: true },
    dueDate: { type: String, required: true },
    controlAccountId: id("FinanceAccount"),
    amountMinor: integer,
  },
  opts,
);
openItemSchema.index({ kind: 1, sourceId: 1 }, { unique: true });
const paymentSchema = new Schema(
  {
    kind: { type: String, enum: ["receivable", "payable"], required: true },
    partyId: { type: Schema.Types.ObjectId, required: true },
    partyName: { type: String, required: true },
    journalId: id("FinanceJournal"),
    reference: { type: String, required: true },
    postingDate: { type: String, required: true },
    controlAccountId: id("FinanceAccount"),
    amountMinor: integer,
    canceledOn: String,
    cancellationReason: String,
    creditAmountMinor: {type:String,match:/^\d+$/},
    refundAmountMinor: {type:String,match:/^\d+$/},
    refundJournalId: id("FinanceJournal", false),
    reversalJournalId: id("FinanceJournal", false),
    revision: { type: Number, default: 0 },
  },
  opts,
);
const allocationSchema = new Schema(
  {
    paymentId: id("FinancePayment"),
    openItemId: id("FinanceOpenItem"),
    amountMinor: integer,
    allocatedBy: id("User"),
    allocationDate: { type: String, required: true },
    adjustments: [{
      _id: false,
      effectiveDate: { type: String, required: true },
      amountMinor: { type: String, required: true, match: /^-?\d+$/ },
      actorId: id("User"),
      reason: { type: String, required: true, maxlength: 500 },
    }],
  },
  opts,
);
allocationSchema.index({ paymentId: 1, openItemId: 1 }, { unique: true });
const taxSchema = new Schema(
  {
    name: { type: String, required: true },
    rate: { type: String, required: true },
    baseNumerator: { type: String, required: true },
    baseDenominator: { type: String, required: true },
    inclusive: { type: Boolean, required: true },
    rounding: { type: String, enum: ["halfUp", "down", "up"], required: true },
    effectiveFrom: { type: String, required: true },
    effectiveTo: { type: String, required: true },
    accountId: id("FinanceAccount"),
  },
  opts,
);
const models = {
  FinanceAccount: accountSchema,
  FinanceJournal: journalSchema,
  FinancePeriod: periodSchema,
  FinanceAccess: accessSchema,
  FinanceAudit: auditSchema,
  FinanceOpenItem: openItemSchema,
  FinancePayment: paymentSchema,
  FinanceAllocation: allocationSchema,
  FinanceTax: taxSchema,
};
const statementSchema = new Schema(
  {
    accountId: id("FinanceAccount"),
    reference: { type: String, required: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
    openingMinor: { type: String, required: true },
    closingMinor: { type: String, required: true },
    state: { type: String, enum: ["draft", "reconciled"], default: "draft" },
    mode: { type: String, enum: ["imported", "manual"], default: "imported" },
    createdBy: id("User"),
    reconciledBy: id("User", false),
  },
  opts,
);
statementSchema.index({ accountId: 1, reference: 1 }, { unique: true });
const statementLineSchema = new Schema(
  {
    statementId: id("FinanceStatement"),
    accountId: id("FinanceAccount"),
    date: { type: String, required: true },
    reference: { type: String, required: true },
    description: { type: String, default: "" },
    signedMinor: { type: String, required: true },
    fingerprint: { type: String, unique: true, required: true },
    journalId: id("FinanceJournal", false),
    lineIndex: Number,
    matchKey: String,
  },
  opts,
);
statementLineSchema.index(
  { matchKey: 1 },
  { unique: true, partialFilterExpression: { matchKey: { $type: "string" } } },
);
models.FinanceStatement = statementSchema;
models.FinanceStatementLine = statementLineSchema;
const budgetSchema = new Schema(
  {
    month: { type: String, required: true },
    accountId: id("FinanceAccount"),
    amountMinor: integer,
    changedBy: id("User"),
  },
  opts,
);
budgetSchema.index({ month: 1, accountId: 1 }, { unique: true });
models.FinanceBudget = budgetSchema;
models.FinanceSchedule = new Schema(
  {
    name: { type: String, required: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    templateJournalId: id("FinanceJournal"),
      frequency: { type: String, enum: ["daily", "weekly", "monthly", "yearly"], default: "monthly" },
      interval: { type: Number, default: 1, min: 1, max: 365 },
      revision: { type: Number, default: 0 },
    lines: [lineSchema],
    isActive: { type: Boolean, default: true },
    createdBy: id("User"),
  },
  opts,
);
module.exports = Object.fromEntries(
  Object.entries(models).map(([name, schema]) => [
    name,
    mongoose.model(name, schema),
  ]),
);
