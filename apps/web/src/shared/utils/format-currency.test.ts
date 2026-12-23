import { describe, expect, it } from "vitest";

import {
  CURRENCY_MAP,
  formatCurrency,
  formatEditableAmount,
  getCurrencySeparators,
  groupIntegerDigits,
  normalizeAmountString,
  parseNumericValue,
} from "./format-currency";

const COP = CURRENCY_MAP.COP;
const USD = CURRENCY_MAP.USD;
const EUR = CURRENCY_MAP.EUR;

// Intl inserts a non-breaking (or narrow no-break) space between the
// symbol and the digits, which varies by locale/ICU build. Comparing on
// normalized spaces keeps these assertions about the formatting rules
// rather than about which flavour of space the runtime picked.
const normalize = (value: string) => value.replace(/ | /g, " ");

describe("formatCurrency", () => {
  it("drops the decimals entirely for a whole amount", () => {
    expect(normalize(formatCurrency(440500, COP))).toBe("$ 440.500");
  });

  it("keeps every cent digit once there are cents, trailing zero included", () => {
    // The bug this locks in: minimumFractionDigits pinned to 0 let Intl
    // render 12.50 as "$12.5", which reads as a different amount.
    expect(normalize(formatCurrency(12.5, USD))).toBe("$12.50");
  });

  it("still shows both cent digits for a value with two", () => {
    expect(normalize(formatCurrency(12.34, USD))).toBe("$12.34");
  });

  it("absorbs float noise from upstream arithmetic", () => {
    // e.g. totalAssigned - totalSpent landing on 100.00000000000001
    expect(normalize(formatCurrency(0.1 + 0.2, USD))).toBe("$0.30");
  });

  it("never renders a negative zero", () => {
    // 300 - 199.99 - 100.01 is about -2.8e-14 in float, which rounds to
    // -0, and Intl renders -0 as "-$0". Found by this test.
    expect(normalize(formatCurrency(300 - 199.99 - 100.01, USD))).toBe("$0");
    expect(normalize(formatCurrency(-0, USD))).toBe("$0");
    expect(normalize(formatCurrency(-0.001, USD))).toBe("$0");
  });

  it("still renders a real negative that rounds to a non-zero amount", () => {
    expect(normalize(formatCurrency(-0.01, USD))).toBe("-$0.01");
  });

  it("formats each currency in its own locale", () => {
    expect(normalize(formatCurrency(1234.5, EUR))).toBe("1.234,50 €");
    expect(normalize(formatCurrency(1234.5, USD))).toBe("$1,234.50");
  });

  it("renders negatives (an exceeded envelope's remaining)", () => {
    expect(normalize(formatCurrency(-40000, COP))).toBe("-$ 40.000");
  });

  it("defaults to COP when given no config", () => {
    expect(normalize(formatCurrency(1000))).toBe("$ 1.000");
  });

  it("rounds COP cents away instead of showing them - nobody reads/writes COP with cents day to day", () => {
    expect(normalize(formatCurrency(440500.5, COP))).toBe("$ 440.501");
    expect(normalize(formatCurrency(440500.49, COP))).toBe("$ 440.500");
  });

  it("still shows USD/EUR cents unaffected by COP's display rounding", () => {
    expect(normalize(formatCurrency(12.5, USD))).toBe("$12.50");
    expect(normalize(formatCurrency(12.5, EUR))).toBe("12,50 €");
  });
});

describe("getCurrencySeparators", () => {
  it("extracts locale-specific group and decimal separators", () => {
    expect(getCurrencySeparators(COP.locale)).toEqual({
      group: ".",
      decimal: ",",
    });
    expect(getCurrencySeparators(USD.locale)).toEqual({
      group: ",",
      decimal: ".",
    });
    expect(getCurrencySeparators(EUR.locale)).toEqual({
      group: ".",
      decimal: ",",
    });
  });
});

describe("groupIntegerDigits", () => {
  it("groups digits from the right without converting to Number", () => {
    expect(groupIntegerDigits("1000000", ".")).toBe("1.000.000");
    expect(groupIntegerDigits("999999999999999", ",")).toBe(
      "999,999,999,999,999",
    );
    expect(groupIntegerDigits("42", ".")).toBe("42");
  });
});

describe("normalizeAmountString", () => {
  it("strips trailing .00, .0 and bare decimal marks", () => {
    expect(normalizeAmountString("120000.00", 2)).toBe("120000");
    expect(normalizeAmountString("120000.0", 2)).toBe("120000");
    expect(normalizeAmountString("120000.", 2)).toBe("120000");
    expect(normalizeAmountString("120000.00", 0)).toBe("120000");
  });

  it("preserves and pads real cents for two-decimal currencies", () => {
    expect(normalizeAmountString("12.50", 2)).toBe("12.50");
    expect(normalizeAmountString("12.5", 2)).toBe("12.50");
    expect(normalizeAmountString(".5", 2)).toBe("0.50");
    expect(normalizeAmountString("12.004", 2)).toBe("12");
    expect(normalizeAmountString("12.999", 2)).toBe("13");
  });

  it("rounds non-zero fractions for zero-decimal currencies", () => {
    expect(normalizeAmountString("120000.50", 0)).toBe("120001");
    expect(normalizeAmountString("120000.49", 0)).toBe("120000");
  });

  it("handles zero, empty, invalid and very large amounts", () => {
    expect(normalizeAmountString("0", 0)).toBe("0");
    expect(normalizeAmountString("0.00", 2)).toBe("0");
    expect(normalizeAmountString("", 2)).toBe("");
    expect(normalizeAmountString(undefined, 2)).toBe("");
    expect(normalizeAmountString("-5", 2)).toBe("");
    expect(normalizeAmountString("abc", 2)).toBe("");
    expect(normalizeAmountString("999999999999999", 0)).toBe("999999999999999");
    expect(normalizeAmountString("9999999999.99", 2)).toBe("9999999999.99");
  });
});

describe("formatEditableAmount", () => {
  it("formats canonical amounts cleanly per currency", () => {
    expect(formatEditableAmount("120000.00", COP)).toBe("120.000");
    expect(formatEditableAmount("120000.00", USD)).toBe("120,000");
    expect(formatEditableAmount("120000.00", EUR)).toBe("120.000");
    expect(formatEditableAmount("1234.5", USD)).toBe("1,234.50");
    expect(formatEditableAmount("1234.5", EUR)).toBe("1.234,50");
    expect(formatEditableAmount("", COP)).toBe("");
  });
});

describe("parseNumericValue", () => {
  it("parses this app's canonical amount string", () => {
    expect(parseNumericValue("1000000.03")).toBe(1000000.03);
  });

  it("treats empty and undefined as zero", () => {
    expect(parseNumericValue("")).toBe(0);
    expect(parseNumericValue(undefined)).toBe(0);
  });

  it("passes a number straight through", () => {
    expect(parseNumericValue(42.5)).toBe(42.5);
  });

  it("falls back to zero rather than NaN on garbage", () => {
    expect(parseNumericValue("not a number")).toBe(0);
  });
});
