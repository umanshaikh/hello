import type { CurrencyCode } from "./constants";

/**
 * Zero-decimal currencies are excluded here because our supported initial
 * currencies (USD, EUR, GBP, INR, CAD, AUD) all use 2 minor-unit decimals.
 */
export function minorToMajor(amountMinor: number): number {
  return amountMinor / 100;
}

export function majorToMinor(amountMajor: number): number {
  return Math.round(amountMajor * 100);
}

export function formatMoney(
  amountMinor: number,
  currencyCode: CurrencyCode | string = "USD",
  options?: { compact?: boolean; maximumFractionDigits?: number },
): string {
  const value = minorToMajor(amountMinor);
  const compact = options?.compact ?? false;

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currencyCode,
      notation: compact ? "compact" : "standard",
      maximumFractionDigits:
        options?.maximumFractionDigits ?? (compact ? 1 : 0),
    }).format(value);
  } catch {
    return `${currencyCode} ${value.toFixed(0)}`;
  }
}

export function formatMultiple(
  askingPriceMinor: number,
  monthlyProfitMinor: number | null | undefined,
): string | null {
  if (!monthlyProfitMinor || monthlyProfitMinor <= 0) return null;
  const annualProfitMinor = monthlyProfitMinor * 12;
  const multiple = askingPriceMinor / annualProfitMinor;
  if (!Number.isFinite(multiple) || multiple <= 0 || multiple > 999) {
    return null;
  }
  return `${multiple.toFixed(1)}x`;
}
