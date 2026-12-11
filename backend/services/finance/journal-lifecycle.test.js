const test = require("node:test");
const assert = require("node:assert/strict");
const models = require("../../models/Finance");
const {
  deleteDraftJournal,
  restoreDraftJournal,
  postJournal,
  updateDraftJournal,
} = require("./ledger");
function setup(t) {
  const lines = [
    { accountId: "bank", debitMinor: "10000", creditMinor: "0" },
    { accountId: "equity", debitMinor: "0", creditMinor: "10000" },
  ];
  const doc = {
    _id: "draft",
    state: "draft",
    sourceType: "manual",
    postingDate: "2026-11-27",
    lines,
    deletedAt: null,
    async save() {
      return this;
    },
    toObject() {
      return {
        _id: this._id,
        state: this.state,
        lines: structuredClone(this.lines),
        deletedAt: this.deletedAt,
      };
    },
  };
  let linked = "",
    locked = false;
  const events = [];
  t.mock.method(models.FinanceJournal, "findById", async () => doc);
  t.mock.method(models.FinancePeriod, "exists", async () => locked);
  for (const name of [
    "FinanceJournal",
    "FinanceOpenItem",
    "FinancePayment",
    "FinanceStatementLine",
    "FinanceSchedule",
  ])
    t.mock.method(models[name], "exists", async () => name === linked);
  t.mock.method(models.FinanceAccount, "find", () => ({
    lean: async () =>
      ["bank", "equity"].map((_id) => ({
        _id,
        isActive: true,
        currency: "IDR",
      })),
  }));
  t.mock.method(models.FinanceAudit, "create", async (event) =>
    events.push(event),
  );
  return {
    doc,
    events,
    linked(value) {
      linked = value;
    },
    locked(value) {
      locked = value;
    },
  };
}
test("draft delete/restore retain all splits, source state and traceable audit history", async (t) => {
  const f = setup(t);
  const original = structuredClone(f.doc.lines);
  await deleteDraftJournal("draft", { reason: "duplicate draft" }, "admin");
  assert.ok(f.doc.deletedAt);
  assert.equal(f.doc.state, "draft");
  assert.deepEqual(f.doc.lines, original);
  assert.equal(f.events[0].action, "journal.delete");
  await assert.rejects(postJournal("draft", "admin"), /journal.immutable/);
  await assert.rejects(
    deleteDraftJournal("draft", { reason: "again" }, "admin"),
    /journal.deleteBlocked/,
  );
  await restoreDraftJournal("draft", { reason: "restore" }, "admin");
  assert.equal(f.doc.deletedAt, null);
  assert.equal(f.events[1].action, "journal.restore");
  assert.deepEqual(f.doc.lines, original);
});
test("posted/reversed/business journals cannot be deleted; locked and linked drafts are protected", async (t) => {
  const f = setup(t);
  for (const state of ["posted", "reversed"]) {
    f.doc.state = state;
    await assert.rejects(
      deleteDraftJournal("draft", { reason: "test" }, "admin"),
      /journal.deleteBlocked/,
    );
  }
  f.doc.state = "draft";
  f.doc.sourceType = "invoice";
  await assert.rejects(
    deleteDraftJournal("draft", { reason: "test" }, "admin"),
    /journal.deleteBlocked/,
  );
  f.doc.sourceType = "manual";
  f.locked(true);
  await assert.rejects(
    deleteDraftJournal("draft", { reason: "test" }, "admin"),
    /period.locked/,
  );
  f.locked(false);
  for (const name of [
    "FinanceJournal",
    "FinanceOpenItem",
    "FinancePayment",
    "FinanceStatementLine",
    "FinanceSchedule",
  ]) {
    f.linked(name);
    await assert.rejects(
      deleteDraftJournal("draft", { reason: "test" }, "admin"),
      /journal.linked/,
    );
  }
  assert.equal(f.doc.deletedAt, null);
  assert.equal(f.events.length, 0);
});
test("draft edit validates splits and revision; stale editors, posted and deleted records cannot overwrite history", async (t) => {
  const f = setup(t);
  const input = {
    revision: 0,
    postingDate: "2026-11-27",
    documentDate: "2026-11-27",
    reference: "EDIT",
    description: "Corrected draft",
    lines: [
      { accountId: "bank", debit: "125.50", credit: "0" },
      { accountId: "equity", debit: "0", credit: "125.50" },
    ],
  };
  await updateDraftJournal("draft", input, "admin");
  assert.equal(f.doc.revision, 1);
  assert.equal(f.doc.lines[0].debitMinor, "12550");
  assert.equal(f.events[0].action, "journal.update");
  await assert.rejects(
    updateDraftJournal("draft", input, "admin"),
    /journal.stale/,
  );
  await assert.rejects(
    updateDraftJournal(
      "draft",
      {
        ...input,
        revision: 1,
        lines: [input.lines[0], { ...input.lines[1], credit: "1" }],
      },
      "admin",
    ),
    /journal.unbalanced/,
  );
  f.locked(true);
  await assert.rejects(
    updateDraftJournal("draft", { ...input, revision: 1 }, "admin"),
    /period.locked/,
  );
  f.locked(false);
  await deleteDraftJournal("draft", { reason: "remove" }, "admin");
  await assert.rejects(
    updateDraftJournal("draft", { ...input, revision: 2 }, "admin"),
    /journal.immutable/,
  );
  await restoreDraftJournal("draft", { reason: "restore" }, "admin");
  await assert.rejects(
    updateDraftJournal("draft", { ...input, revision: 1 }, "admin"),
    /journal.stale/,
  );
  f.doc.state = "posted";
  await assert.rejects(
    updateDraftJournal(
      "draft",
      { ...input, revision: f.doc.revision },
      "admin",
    ),
    /journal.immutable/,
  );
});
