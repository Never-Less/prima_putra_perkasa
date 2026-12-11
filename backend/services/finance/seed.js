// Original example COA; no balances or private GnuCash book content.
const rows = [
  ["1000", "Aset", "asset", null, true],
  ["1100", "Aset lancar", "asset", "1000", true],
  ["1110", "Kas", "cash", "1100"],
  ["1120", "Bank", "bank", "1100"],
  ["1130", "Kas kecil", "cash", "1100"],
  ["1140", "Piutang usaha", "receivable", "1100"],
  ["1150", "PPN masukan", "asset", "1100"],
  ["1160", "Uang muka pemasok", "asset", "1100"],
  ["1200", "Aset tetap", "asset", "1000"],
  ["2000", "Liabilitas", "liability", null, true],
  ["2110", "Utang usaha", "payable", "2000"],
  ["2120", "PPN keluaran", "liability", "2000"],
  ["2130", "Uang muka pelanggan", "liability", "2000"],
  ["3000", "Ekuitas", "equity", null, true],
  ["3110", "Modal", "equity", "3000"],
  ["3120", "Saldo awal", "equity", "3000"],
  ["3130", "Laba ditahan", "equity", "3000"],
  ["4000", "Pendapatan", "income", null, true],
  ["4110", "Penjualan", "income", "4000"],
  ["4120", "Pendapatan lain", "income", "4000"],
  ["5000", "Beban", "expense", null, true],
  ["5110", "Beban pembelian", "expense", "5000"],
  ["5120", "Beban operasional", "expense", "5000"],
  ["5130", "Administrasi bank", "expense", "5000"],
  ["5140", "Penyusutan", "expense", "5000"],
];
async function seedAccounts(Account) {
  const ids = new Map();
  for (const [code, name, accountType, parent, isPlaceholder = false] of rows) {
    const account = await Account.findOneAndUpdate(
      { code },
      {
        $setOnInsert: {
          code,
          name,
          accountType,
          parentId: parent ? ids.get(parent) : null,
          isPlaceholder,
          isActive: true,
          currency: "IDR",
        },
      },
      { upsert: true, new: true, runValidators: true },
    );
    ids.set(code, account._id);
  }
  return ids.size;
}
module.exports = { seedAccounts };
