const models = require("../../models/Finance");
const { Customer } = require("../../models/Customer");
const { Supplier } = require("../../models/Supplier");
function fixture(t) {
  let sequence = 1;
  const data = Object.fromEntries(Object.keys(models).map((key) => [key, []]));
  function values(row, path) {
    if (!path.length) return [row];
    if (Array.isArray(row)) return row.flatMap((entry) => values(entry, path));
    return values(row?.[path[0]], path.slice(1));
  }
  const equal = (a, b) => b === null ? a == null : String(a) === String(b);
  function matches(row, filter = {}) {
    return Object.entries(filter).every(([key, expected]) => {
      if (key === "$or") return expected.some((entry) => matches(row, entry));
      const actual = values(row, key.split("."));
      if (expected && typeof expected === "object" && !Array.isArray(expected))
        return Object.entries(expected).every(([operator, operand]) =>
          operator === "$in" ? actual.some((entry) => operand.some((value) => equal(entry, value))) :
          operator === "$ne" ? actual.every((entry) => !equal(entry, operand)) :
          operator === "$gte" ? actual.some((entry) => entry >= operand) :
          operator === "$lte" ? actual.some((entry) => entry <= operand) :
          operator === "$gt" ? actual.some((entry) => entry > operand) :
          operator === "$lt" ? actual.some((entry) => entry < operand) : false);
      return actual.some((entry) => equal(entry, expected));
    });
  }
  const query = (value) => ({
    lean: async () => value, then: (yes, no) => Promise.resolve(value).then(yes, no),
    sort() { return this; }, select() { return this; },
  });
  function add(name, input) {
    const record = {
      ...(name === "FinanceJournal" ? { state: "draft", revision: 0, deletedAt: null } : {}),
      ...(name === "FinancePayment" ? { revision: 0 } : {}),
      ...input, _id: input._id || String(sequence++),
      async save() { return this; },
      toObject() { return JSON.parse(JSON.stringify(this)); },
    };
    data[name].push(record);
    return record;
  }
  for (const [name, Model] of Object.entries(models)) {
    t.mock.method(Model, "find", (filter) => query(data[name].filter((row) => matches(row, filter))));
    t.mock.method(Model, "findOne", (filter) => query(data[name].find((row) => matches(row, filter)) || null));
    t.mock.method(Model, "findById", (id) => query(data[name].find((row) => equal(row._id, id)) || null));
    t.mock.method(Model, "exists", async (filter) => data[name].some((row) => matches(row, filter)));
    t.mock.method(Model, "create", async (input) => Array.isArray(input) ? input.map((row) => add(name, row)) : add(name, input));
    t.mock.method(Model, "deleteMany", async (filter) => { data[name] = data[name].filter((row) => !matches(row, filter)); });
    t.mock.method(Model, "deleteOne", async (filter) => { const index = data[name].findIndex((row) => matches(row, filter)); if (index >= 0) data[name].splice(index, 1); });
  }
  for (const [_id, accountType] of [["bank", "bank"], ["cash", "cash"], ["ar", "receivable"], ["ap", "payable"], ["sales", "income"], ["cost", "expense"], ["capital", "equity"]])
    add("FinanceAccount", { _id, code: _id, name: _id, accountType, isActive: true, isPlaceholder: false, currency: "IDR" });
  t.mock.method(Customer, "findById", (id) => query({ _id: id, nama: "Customer" }));
  t.mock.method(Supplier, "findById", (id) => query({ _id: id, namaSupplier: "Supplier" }));
  return { data, add };
}
module.exports = { fixture };
