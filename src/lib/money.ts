/**
 * Exact integer-paise arithmetic utilities.
 *
 * Invariant: All billing totals, ceiling calculations, GST amounts, and
 * deltas MUST be computed in integer paise (100 paise = ₹1). Never use
 * floating-point addition/subtraction on rupee values.
 */

const INR_FORMATTER_WHOLE = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const INR_FORMATTER_PAISE = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Parse a rupee string or number into exact integer paise without float drift.
 * Handles ₹ symbols, "Rs.", "INR", commas (Indian or Western grouping), and spaces.
 */
export function rupeesToPaise(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;

  const raw =
    typeof input === "number"
      ? Number.isFinite(input)
        ? input.toFixed(2)
        : ""
      : input;

  const cleaned = raw
    .replaceAll("₹", "")
    .replace(/\b(?:INR|Rs\.?|Re\.?)(?=\s|\d|$)/gi, "")
    .replace(/,/g, "")
    .replace(/\s+/g, "")
    .trim();

  if (!cleaned) return null;

  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return null;

  const sign = match[1] === "-" ? -1 : 1;
  const wholePart = match[2] ?? "0";
  const fracRaw = match[3] ?? "";

  // Round half-up to 2 decimal places purely via digits
  const fracPadded = (fracRaw + "000").slice(0, 3);
  const paiseDigits = Number(fracPadded.slice(0, 2));
  const thirdDigit = Number(fracPadded.slice(2, 3));
  const roundedPaise = paiseDigits + (thirdDigit >= 5 ? 1 : 0);

  const wholePaise = Number(wholePart) * 100;
  const total = sign * (wholePaise + roundedPaise);

  if (!Number.isSafeInteger(total)) return null;
  return total;
}

/**
 * Format integer paise into Indian-grouped INR currency string.
 * Drops `.00` when `showPaiseIfZero` is false.
 */
export function formatINR(paise: number, showPaiseIfZero = false): string {
  const safePaise = Math.trunc(paise);
  const rupees = safePaise / 100;
  if (!showPaiseIfZero && safePaise % 100 === 0) {
    return INR_FORMATTER_WHOLE.format(rupees);
  }
  return INR_FORMATTER_PAISE.format(rupees);
}

/** Exact integer sum of paise values. */
export function sumPaise(values: readonly number[]): number {
  let total = 0;
  for (const v of values) {
    total += Math.trunc(v);
  }
  return total;
}

/**
 * Multiply quantity (supports decimals like 1.5 strips) by unitPricePaise
 * using fixed-point integer scaling (1/1000 unit precision).
 */
export function multiplyQtyByUnitPaise(
  quantity: number,
  unitPricePaise: number,
): number {
  const qtyMilli = Math.round(quantity * 1000);
  const product = BigInt(qtyMilli) * BigInt(Math.trunc(unitPricePaise));
  // Round half-up when dividing by 1000
  const quotient = (product + BigInt(500)) / BigInt(1000);
  return Number(quotient);
}

/**
 * Apply GST in basis points (e.g. 5% = 500 bps, 18% = 1800 bps, 23.6% = 2360 bps).
 * Returns GST amount in integer paise (rounded half-up).
 */
export function computeRatePaise(basePaise: number, rateBps: number): number {
  const num = BigInt(Math.trunc(basePaise)) * BigInt(Math.trunc(rateBps));
  const rounded = (num + BigInt(5000)) / BigInt(10000);
  return Number(rounded);
}

/** Returns basePaise + GST in integer paise. */
export function addGstPaise(basePaise: number, gstRateBps: number): number {
  return Math.trunc(basePaise) + computeRatePaise(basePaise, gstRateBps);
}

/**
 * Safe percentage string with 1 decimal place from integer paise ratio.
 */
export function formatRatioPercent(partPaise: number, totalPaise: number): string {
  if (totalPaise <= 0) return "0.0%";
  const permille = Math.round((partPaise * 1000) / totalPaise);
  return `${(permille / 10).toFixed(1)}%`;
}
