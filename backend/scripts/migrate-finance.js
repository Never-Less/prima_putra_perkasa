require("dotenv").config();
const { connectDatabase, mongoose } = require("../config/database");
const models = require("../models/Finance");
const { DocumentWorkflowLock } = require("../utils/document-mutation");
async function migrate() {
  await connectDatabase();
  for (const Model of Object.values(models)) {
    await Model.createCollection();
    await Model.createIndexes();
  }
  await DocumentWorkflowLock.updateOne(
    { _id: "documents" },
    { $setOnInsert: { revision: 0 } },
    { upsert: true },
  );
  // Probe transaction support without changing business data. No standalone fallback.
  await mongoose.connection.transaction(async () => {
    await DocumentWorkflowLock.updateOne(
      { _id: "documents" },
      { $inc: { revision: 1 } },
    );
  });
  console.log(
    "Finance collections/indexes ready. Seed the COA as an authenticated admin from /finance.",
  );
}
migrate()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
