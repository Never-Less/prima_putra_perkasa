const { ensure } = require("./rules");

function allocationNet(allocation, to = "9999-12-31") {
  let amount = !allocation.allocationDate || allocation.allocationDate <= to ? BigInt(allocation.amountMinor) : 0n;
  for (const adjustment of allocation.adjustments || [])
    if (adjustment.effectiveDate <= to) amount += BigInt(adjustment.amountMinor);
  return amount;
}
function latestAllocationDate(allocation) {
  return (allocation.adjustments || []).reduce(
    (at, change) => change.effectiveDate > at ? change.effectiveDate : at,
    allocation.allocationDate,
  );
}
function adjustAllocation(allocation, nextAmount, effectiveDate, actorId, reason) {
  ensure(effectiveDate >= latestAllocationDate(allocation), "allocation.date");
  const previous = allocationNet(allocation);
  ensure(nextAmount >= 0n, "allocation.excess");
  if (nextAmount === previous) return false;
  if (!allocation.adjustments) allocation.adjustments = [];
  allocation.adjustments.push({
    effectiveDate, amountMinor: String(nextAmount - previous), actorId, reason,
  });
  return true;
}
function maxAllocationBalance(allocations, from) {
  let balance = allocations.reduce((sum, row) => sum + allocationNet(row, from), 0n);
  let maximum = balance;
  const changes = new Map();
  for (const row of allocations) {
    const events = [{ effectiveDate: row.allocationDate || "0000-01-01", amountMinor: row.amountMinor }, ...(row.adjustments || [])];
    for (const event of events)
      if (event.effectiveDate > from)
        changes.set(event.effectiveDate, (changes.get(event.effectiveDate) || 0n) + BigInt(event.amountMinor));
  }
  for (const at of [...changes.keys()].sort()) {
    balance += changes.get(at);
    if (balance > maximum) maximum = balance;
  }
  return maximum;
}
module.exports = { allocationNet, latestAllocationDate, adjustAllocation, maxAllocationBalance };
