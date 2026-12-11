const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { User } = require("../../models/User");
const {
  FinanceAccess,
  FinanceAccount,
  FinanceJournal,
} = require("../../models/Finance");
const { signAccessToken } = require("../../utils/jwt");
const { createCsrfProtection } = require("../../middlewares/csrf");
const mongoose = require("mongoose");
const { DocumentWorkflowLock } = require("../../utils/document-mutation");
test("finance HTTP authorization: Bearer, grants, viewer/staff/admin boundaries and hostile Origin", async (t) => {
  t.mock.method(DocumentWorkflowLock, "updateOne", async () => ({}));
  t.mock.method(mongoose.connection, "transaction", async (handler) =>
    handler(),
  );
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "finance-test-only-secret-no-production-credentials";
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  const users = {
    admin: {
      _id: "507f1f77bcf86cd799439001",
      username: "admin",
      role: "admin",
    },
    staff: {
      _id: "507f1f77bcf86cd799439002",
      username: "staff",
      role: "staff",
    },
    viewer: {
      _id: "507f1f77bcf86cd799439003",
      username: "viewer",
      role: "staff",
    },
    unassigned: {
      _id: "507f1f77bcf86cd799439004",
      username: "unassigned",
      role: "staff",
    },
  };
  t.mock.method(User, "findById", async (id) =>
    Object.values(users).find((u) => u._id === id),
  );
  t.mock.method(FinanceAccess, "findOne", ({ userId }) => ({
    lean: async () =>
      userId === users.staff._id
        ? { financeRole: "staff" }
        : userId === users.viewer._id
          ? { financeRole: "viewer" }
          : null,
  }));
  t.mock.method(FinanceAccount, "find", () => ({
    sort() {
      return this;
    },
    lean: async () => [],
  }));
  let journalFilter;
  t.mock.method(FinanceJournal, "find", (filter) => {
    journalFilter = filter;
    return {
      sort() {
        return this;
      },
      skip() {
        return this;
      },
      limit() {
        return this;
      },
      lean: async () => [],
    };
  });
  t.mock.method(FinanceJournal, "countDocuments", async () => 0);
  const app = express();
  app.use(express.json());
  app.use(createCsrfProtection(["http://localhost:3000"]));
  app.use("/api/finance", require("../../routes/finance"));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  async function request(
    path,
    role,
    method = "GET",
    origin = "http://localhost:3000",
    body,
  ) {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/finance${path}`,
      {
        method,
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          ...(role
            ? { Authorization: `Bearer ${signAccessToken(users[role])}` }
            : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      },
    );
    return { status: response.status, body: await response.json() };
  }
  assert.equal((await request("/access", null)).status, 401);
  assert.equal((await request("/access", "unassigned")).status, 403);
  assert.deepEqual((await request("/access", "viewer")).body, {
    canWrite: false,
    canAdmin: false,
    entity: "PPP",
    currency: "IDR",
    timeZone: "Asia/Jakarta",
  });
  assert.equal((await request("/accounts", "viewer")).status, 200);
  assert.equal((await request("/journals", "admin")).status, 200);
  assert.equal(journalFilter.deletedAt, null);
  assert.equal(
    (await request("/journals?visibility=deleted", "admin")).status,
    200,
  );
  assert.deepEqual(journalFilter.deletedAt, { $ne: null });
  assert.equal(
    (await request("/journals?visibility=unknown", "admin")).status,
    400,
  );
  for (const path of [
    "/journals",
    "/payments",
    "/transfers",
    "/statements",
    "/register-entries",
    "/transactions",
  ])
    assert.equal((await request(path, "viewer", "POST")).status, 403);
  for (const path of [
    "/journals/507f1f77bcf86cd799439010/post",
    "/journals/507f1f77bcf86cd799439010/reverse",
    "/accounts/seed",
    "/credit-notes",
  ])
    assert.equal((await request(path, "staff", "POST")).status, 403);
  assert.equal((await request("/audit", "staff")).status, 403);
  for (const role of ["staff", "viewer"]) {
    assert.equal(
      (await request("/accounts/507f1f77bcf86cd799439010", role, "PATCH", "http://localhost:3000", { name: "Changed" })).status,
      403,
    );
    assert.equal(
      (await request("/journals/507f1f77bcf86cd799439010", role, "DELETE"))
        .status,
      403,
    );
    assert.equal(
      (await request("/journals/507f1f77bcf86cd799439010", role, "PUT")).status,
      403,
    );
    assert.equal(
      (
        await request(
          "/journals/507f1f77bcf86cd799439010/restore",
          role,
          "POST",
        )
      ).status,
      403,
    );
  }
  assert.equal(
    (
      await request(
        "/register-entries",
        "staff",
        "POST",
        "http://localhost:3000",
        { post: true },
      )
    ).status,
    400, // Staff may record directly; this request is missing the required accounts and amount.
  );
  assert.equal(
    (await request("/accounts/507f1f77bcf86cd799439010", "staff", "DELETE"))
      .status,
    403,
  );
  assert.equal(
    (
      await request(
        "/accounts/seed",
        "admin",
        "POST",
        "https://hostile.example",
      )
    ).status,
    403,
  );
  assert.equal((await request("/access", "admin")).body.canAdmin, true);
  t.mock.method(FinanceAccount, "create", async () => {
    const error = new Error("duplicate account code");
    error.code = 11000;
    error.keyPattern = { code: 1 };
    throw error;
  });
  const duplicate = await request("/accounts", "admin", "POST", "http://localhost:3000", {
    code: "1110", name: "Bank", accountType: "bank",
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.code, "account.codeUsed");
});


test("staff records a manual transaction immediately via HTTP; viewer, stale edit and non-owner are rejected", async (t) => {
  const { fixture } = require("./flow-fixture");
  const f = fixture(t);
  const secret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "finance-workflow-http-fixture";
  t.after(() => { if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret; });
  const owner = { _id: "507f1f77bcf86cd799439002", role: "staff", username: "owner" };
  const other = { _id: "507f1f77bcf86cd799439003", role: "staff", username: "other" };
  const viewer = { _id: "507f1f77bcf86cd799439004", role: "staff", username: "viewer" };
  t.mock.method(User, "findById", async (id) => [owner, other, viewer].find((user) => user._id === id));
  t.mock.method(FinanceAccess, "findOne", ({ userId }) => ({ lean: async () => ({ financeRole: userId === viewer._id ? "viewer" : "staff" }) }));
  t.mock.method(DocumentWorkflowLock, "updateOne", async () => ({}));
  t.mock.method(mongoose.connection, "transaction", async (handler) => handler());
  const app = express(); app.use(express.json()); app.use(createCsrfProtection(["http://localhost:3000"])); app.use("/api/finance", require("../../routes/finance"));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  async function send(path, user, body, method = "POST", origin = "http://localhost:3000") {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/finance${path}`, { method, headers: { Authorization: `Bearer ${signAccessToken(user)}`, Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  const body = { postingDate: "2026-12-01", reference: "", description: "", idempotencyKey: "http-fixture", lines: [{ accountId: "bank", debit: "100", credit: "0" }, { accountId: "capital", debit: "0", credit: "100" }] };
  assert.equal((await send("/transactions", viewer, body)).status, 403);
  assert.equal((await send("/transactions", owner, body, "POST", "https://hostile.example")).status, 403);
  const saved = await send("/transactions", owner, body);
  assert.equal(saved.status, 201); assert.equal(saved.body.journal.state, "posted");
  const journal = f.data.FinanceJournal[0]; journal._id = "507f1f77bcf86cd799439099";
  assert.equal((await send(`/transactions/${journal._id}`, other, { ...body, revision: 0 }, "PUT")).status, 403);
  assert.equal((await send(`/transactions/${journal._id}`, owner, { ...body, revision: 9 }, "PUT")).status, 409);
  assert.equal((await send(`/transactions/${journal._id}`, owner, { ...body, revision: 0, description: "Revised" }, "PUT")).status, 200);
  assert.equal(journal.revision, 1);
  assert.equal((await send(`/transactions/${journal._id}`, owner, { revision: 1, reason: "Duplicate" }, "DELETE")).status, 200);
  assert.ok(journal.deletedAt);
  const invalidOpening = await send("/statements", owner, { mode: "imported", accountId: "bank", from: "2026-12-01", to: "2026-12-31", reference: "S-1", opening: "100", closing: "110", csv: "date,reference,description,amount\n2026-12-02,R,Deposit,10" });
  assert.equal(invalidOpening.status, 400); assert.equal(invalidOpening.body.code, "bank.total");
  assert.equal(f.data.FinanceStatement.length, 0);
  assert.equal((await send(`/journals/${journal._id}/reverse`, owner, { postingDate: "2026-12-02", reason: "Reverse" })).status, 403);
});
