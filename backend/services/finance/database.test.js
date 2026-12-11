const test = require("node:test");
const assert = require("node:assert/strict");
// Never re-use MONGODB_URI or target a production database for tests.
const uri = process.env.FINANCE_TEST_MONGODB_URI;
test(
  "MongoDB: rollback and concurrent unique posting (dedicated replica-set test database)",
  { skip: !uri },
  async () => {
    const mongoose = require("mongoose");
    const { DocumentWorkflowLock } = require("../../utils/document-mutation");
    const {
      FinanceJournal: Journal,
      FinanceAccount: Account,
    } = require("../../models/Finance");
    const { createJournal } = require("./ledger");
    const dbName = new URL(uri).pathname.slice(1);
    assert.match(
      dbName,
      /_finance_test$/,
      "Test database name must end in _finance_test",
    );
    await mongoose.connect(uri);
    try {
      const models = Object.values(require("../../models/Finance"));
      for (const model of models) {
        await model.createCollection();
        await model.createIndexes();
      }
      const token = `test-${Date.now()}`;
      const a = await Account.create({
        code: `${token}-a`,
        name: "bank",
        accountType: "bank",
      });
      const b = await Account.create({
        code: `${token}-b`,
        name: "capital",
        accountType: "equity",
      });
      const actor = new mongoose.Types.ObjectId();
      const input = {
        reference: token,
        description: token,
        postingDate: "2026-11-01",
        lines: [
          { accountId: a._id, debit: "100", credit: "0" },
          { accountId: b._id, debit: "0", credit: "100" },
        ],
      };
      await assert.rejects(
        mongoose.connection.transaction(async () => {
          await createJournal(input, actor, {
            sourceKey: `${token}-rollback`,
            post: true,
          });
          throw new Error("force rollback");
        }),
        /force rollback/,
      );
      assert.equal(
        await Journal.countDocuments({ sourceKey: `${token}-rollback` }),
        0,
      );
      await DocumentWorkflowLock.updateOne(
        { _id: "documents" },
        { $setOnInsert: { revision: 0 } },
        { upsert: true },
      );
      const post = () =>
        mongoose.connection.transaction(async () => {
          await DocumentWorkflowLock.updateOne(
            { _id: "documents" },
            { $inc: { revision: 1 } },
          );
          return createJournal(input, actor, {
            sourceKey: `${token}-concurrent`,
            post: true,
          });
        });
      const results = await Promise.allSettled([post(), post()]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal(
        await Journal.countDocuments({ sourceKey: `${token}-concurrent` }),
        1,
      );
      // Only delete records carrying this test token, retain other test runs.
      await Journal.deleteMany({ reference: token });
      await Account.deleteMany({ _id: { $in: [a._id, b._id] } });
    } finally {
      await mongoose.disconnect();
    }
  },
);
