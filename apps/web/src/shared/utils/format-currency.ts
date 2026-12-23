import type { CurrencyCode } from "@cashtracker/shared";

export type { CurrencyCode };

export interface CurrencyConfig {
  locale: string;
  currency: string;
  symbol: string;
  /** Minor-unit digits accepted by PriceInput (0 disables decimals). Display names live in i18n `currencies.*`. */
  decimalDigits: number;
  /** Display precision for `formatCurrency` (e.g. 0 for COP while DB still stores `decimal(12, 2)`). */
  displayDecimalDigits: number;
}

export const CURRENCY_MAP: Record<CurrencyCode, CurrencyConfig> = {
  COP: {
    locale: "es-CO",
    currency: "COP",
    symbol: "$",
    decimalDigits: 0,
    displayDecimalDigits: 0,
  },
  USD: {
    locale: "en-US",
    currency: "USD",
    symbol: "$",
    decimalDigits: 2,
    displayDecimalDigits: 2,
  },
  EUR: {
    locale: "de-DE",
    currency: "EUR",
    symbol: "€",
    decimalDigits: 2,
    displayDecimalDigits: 2,
  },
};

export const DEFAULT_CURRENCY_CONFIG = CURRENCY_MAP.COP;

export const formatCurrency = (
  quantity: number,
  config: CurrencyConfig = DEFAULT_CURRENCY_CONFIG,
) => {
  // Round first to absorb float noise; `|| 0` normalizes -0 so Intl never renders "-$ 0".
  // Whole numbers omit decimals, while non-whole amounts keep all displayDecimalDigits (e.g. "$12.50").
  const rounded = Number(quantity.toFixed(config.displayDecimalDigits)) || 0;
  const minimumFractionDigits = Number.isInteger(rounded)
    ? 0
    : config.displayDecimalDigits;

  // Format `rounded`, not `quantity`, so -0 normalization applies to the rendered output.
  return new Intl.NumberFormat(config.locale, {
    style: "currency",
    currency: config.currency,
    minimumFractionDigits,
    maximumFractionDigits: config.displayDecimalDigits,
  }).format(rounded);
};

export const getCurrencySeparators = (
  locale: string,
): { group: string; decimal: string } => {
  const parts = new Intl.NumberFormat(locale).formatToParts(1000.5);
  return {
    group: parts.find((part) => part.type === "group")?.value ?? ",",
    decimal: parts.find((part) => part.type === "decimal")?.value ?? ".",
  };
};

/** String-based thousands grouping so 15+ digit inputs never lose precision or become scientific notation. */
export const groupIntegerDigits = (
  digits: string,
  groupSeparator: string,
): string => digits.replace(/\B(?=(\d{3})+(?!\d))/g, groupSeparator);

const CANONICAL_AMOUNT_RE = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
const ALL_ZEROS_RE = /^0+$/;
const LEADING_ZEROS_RE = /^0+(?=\d)/;

/**
 * Normalizes a canonical "."-decimal amount string/number for a given minor-unit precision:
 * strips trailing `.00` / `.0` / `.`, preserves real cents padded to `decimalDigits`,
 * and rounds non-zero fractions when `decimalDigits === 0` (e.g. legacy COP rows).
 */
export const normalizeAmountString = (
  value: string | number | undefined,
  decimalDigits: number,
): string => {
  if (value === undefined) return "";
  const trimmed = String(value).trim();
  if (!trimmed || !CANONICAL_AMOUNT_RE.test(trimmed)) return "";

  const [rawInt = "", rawFrac = ""] = trimmed.split(".");
  const integerPart = (rawInt || "0").replace(LEADING_ZEROS_RE, "");
  const hasFractionalValue = rawFrac.length > 0 && !ALL_ZEROS_RE.test(rawFrac);

  if (!hasFractionalValue) return integerPart;
  if (decimalDigits === 0) return String(Math.round(Number(trimmed)));
  if (rawFrac.length > decimalDigits) {
    return normalizeAmountString(
      Number(trimmed).toFixed(decimalDigits),
      decimalDigits,
    );
  }

  return `${integerPart}.${rawFrac.padEnd(decimalDigits, "0")}`;
};

/** Formats a canonical "."-decimal amount string with locale grouping and clean decimals for PriceInput display. */
export const formatEditableAmount = (
  value: string | undefined,
  config: CurrencyConfig = DEFAULT_CURRENCY_CONFIG,
): string => {
  const normalized = normalizeAmountString(value, config.decimalDigits);
  if (!normalized) return "";

  const [intPart = "", fracPart] = normalized.split(".");
  const { group, decimal } = getCurrencySeparators(config.locale);
  const groupedInt = groupIntegerDigits(intPart, group);

  return fracPart !== undefined
    ? `${groupedInt}${decimal}${fracPart}`
    : groupedInt;
};

/** Parses canonical "."-decimal strings (form state or backend decimals), not raw locale-formatted keystrokes. */
export const parseNumericValue = (
  value: string | number | undefined,
): number => {
  if (value === undefined || value === "") return 0;
  if (typeof value === "number") return value;

  return Number(value) || 0;
};
