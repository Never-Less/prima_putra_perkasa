// Money crosses the API as decimal strings, and storage as integer minor-unit strings.
function minor(value) {
  if (typeof value !== "string" || !/^\d{1,24}(\.\d{1,2})?$/.test(value)) {
    throw new Error("money.invalid");
  }
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}
function decimal(value) {
  const amount = BigInt(value);
  const absolute = amount < 0n ? -amount : amount;
  return `${amount < 0n ? "-" : ""}${absolute / 100n}.${String(absolute % 100n).padStart(2, "0")}`;
}
function divide(value, divisor, rounding = "halfUp") {
  if (
    divisor <= 0n ||
    value < 0n ||
    !["halfUp", "down", "up"].includes(rounding)
  )
    throw new Error("tax.invalid");
  const remainder = value % divisor;
  return (
    value / divisor +
    ((rounding === "up" && remainder > 0n) ||
    (rounding === "halfUp" && remainder * 2n >= divisor)
      ? 1n
      : 0n)
  );
}
function taxAmount(amount, config) {
  const rate = minor(config.rate); // percent with two decimal places
  const numerator = minor(config.baseNumerator);
  const denominator = minor(config.baseDenominator);
  if (rate > 10000n || !denominator) throw new Error("tax.invalid");
  const factor = rate * numerator;
  const base = 10000n * denominator;
  return divide(
    minor(amount) * factor,
    config.inclusive ? base + factor : base,
    config.rounding,
  );
}
module.exports = { minor, decimal, divide, taxAmount };
