import {
  getCurrencySeparators,
  groupIntegerDigits,
  type CurrencyConfig,
} from "@/shared/utils/format-currency";

const LEADING_ZEROS_RE = /^0+(?=\d)/;
const NON_DIGIT_RE = /[^0-9]/g;
const ALL_ZEROS_RE = /^0+$/;

interface PriceInputEditResult {
  display: string;
  canonical: string;
  caret: number;
}

interface DecimalResolution {
  raw: string;
  caretPos: number;
  decimalIndex: number;
}

function stripNonDigits(value: string): string {
  return value.replace(NON_DIGIT_RE, "");
}

function findCaretForDigitsAfter(
  text: string,
  digitsAfter: number,
  group: string,
): number {
  if (digitsAfter <= 0) return text.length;

  let remaining = digitsAfter;
  let idx = text.length;
  while (idx > 0 && remaining > 0) {
    idx -= 1;
    const ch = text[idx];
    if (ch !== undefined && ch >= "0" && ch <= "9") {
      remaining -= 1;
    }
  }

  // Sit immediately after the preceding digit rather than right after a group separator.
  if (idx > 0 && text[idx - 1] === group) {
    idx -= 1;
  }
  return idx;
}

function findPastedDecimalIndex(raw: string, maxDecimals: number): number {
  const lastSep = Math.max(raw.lastIndexOf("."), raw.lastIndexOf(","));
  if (lastSep === -1) return -1;

  const tailDigits = stripNonDigits(raw.slice(lastSep + 1));
  return tailDigits.length <= maxDecimals ? lastSep : -1;
}

function stripDuplicateDecimal(
  raw: string,
  caretPos: number,
  prevDisplay: string,
  decimal: string,
): DecimalResolution {
  const hasDuplicate =
    prevDisplay.includes(decimal) &&
    raw.indexOf(decimal) !== raw.lastIndexOf(decimal);

  if (hasDuplicate && caretPos > 0 && raw[caretPos - 1] === decimal) {
    const cleaned = raw.slice(0, caretPos - 1) + raw.slice(caretPos);
    return {
      raw: cleaned,
      caretPos: caretPos - 1,
      decimalIndex: cleaned.indexOf(decimal),
    };
  }

  return { raw, caretPos, decimalIndex: raw.indexOf(decimal) };
}

function isSingleTypedSeparator(
  raw: string,
  caretPos: number,
  prevDisplay: string,
  decimal: string,
): boolean {
  if (prevDisplay.includes(decimal)) return false;
  if (raw.length !== prevDisplay.length + 1 || caretPos <= 0) return false;
  const typed = raw[caretPos - 1];
  return typed === "." || typed === ",";
}

function commonEdges(
  prev: string,
  next: string,
): { prefix: number; suffix: number } {
  const minLen = Math.min(prev.length, next.length);
  let prefix = 0;
  while (prefix < minLen && prev[prefix] === next[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    prev[prev.length - 1 - suffix] === next[next.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  return { prefix, suffix };
}

function isBulkPasteOrReplace(
  prev: string,
  next: string,
  inputType?: string,
): boolean {
  if (inputType === "insertFromPaste") return true;
  if (inputType?.startsWith("delete")) return false;

  const { prefix, suffix } = commonEdges(prev, next);
  if (next.length < prev.length && prefix + suffix === next.length) {
    return false;
  }

  const maxLen = Math.max(prev.length, next.length);
  return !(
    Math.abs(prev.length - next.length) <= 1 && prefix + suffix >= maxLen - 1
  );
}

function formatZeroDecimalPaste(
  raw: string,
  group: string,
): PriceInputEditResult {
  const decimalIndex = findPastedDecimalIndex(raw, 2);
  if (decimalIndex === -1) return formatIntegerEdit(raw, raw.length, group);

  const intDigits = stripNonDigits(raw.slice(0, decimalIndex)).replace(
    LEADING_ZEROS_RE,
    "",
  );
  const fracDigits = stripNonDigits(raw.slice(decimalIndex + 1));
  const hasCents = fracDigits.length > 0 && !ALL_ZEROS_RE.test(fracDigits);
  const canonical = hasCents
    ? String(Math.round(Number(`${intDigits || "0"}.${fracDigits}`)))
    : intDigits;

  if (canonical === "") return { display: "", canonical: "", caret: 0 };
  const display = groupIntegerDigits(canonical, group);
  return { display, canonical, caret: display.length };
}

function resolveDecimalEdit(
  raw: string,
  caretPos: number,
  prevDisplay: string,
  decimal: string,
  maxDecimals: number,
  isPaste: boolean,
): DecimalResolution {
  if (maxDecimals <= 0) return { raw, caretPos, decimalIndex: -1 };

  if (isPaste) {
    return {
      raw,
      caretPos,
      decimalIndex: findPastedDecimalIndex(raw, maxDecimals),
    };
  }

  if (raw.includes(decimal)) {
    return stripDuplicateDecimal(raw, caretPos, prevDisplay, decimal);
  }

  // Only accept a newly typed single "." or "," so deleting a digit from
  // "1.200" (EUR) or "1,200" (USD) never turns the group separator into a decimal.
  if (isSingleTypedSeparator(raw, caretPos, prevDisplay, decimal)) {
    return { raw, caretPos, decimalIndex: caretPos - 1 };
  }

  return { raw, caretPos, decimalIndex: -1 };
}

function formatIntegerEdit(
  raw: string,
  caretPos: number,
  group: string,
): PriceInputEditResult {
  const integerDigits = stripNonDigits(raw).replace(LEADING_ZEROS_RE, "");
  if (integerDigits === "") {
    return { display: "", canonical: "", caret: 0 };
  }

  const display = groupIntegerDigits(integerDigits, group);
  const digitsAfter = stripNonDigits(raw.slice(caretPos)).length;
  return {
    display,
    canonical: integerDigits,
    caret: findCaretForDigitsAfter(display, digitsAfter, group),
  };
}

function formatDecimalEdit(
  raw: string,
  caretPos: number,
  decimalIndex: number,
  maxDecimals: number,
  group: string,
  decimal: string,
): PriceInputEditResult {
  const integerDigits = stripNonDigits(raw.slice(0, decimalIndex)).replace(
    LEADING_ZEROS_RE,
    "",
  );
  const fractionalDigits = stripNonDigits(raw.slice(decimalIndex + 1)).slice(
    0,
    maxDecimals,
  );

  const displayInt =
    integerDigits === "" ? "0" : groupIntegerDigits(integerDigits, group);
  const display = `${displayInt}${decimal}${fractionalDigits}`;
  const canonical =
    fractionalDigits === ""
      ? integerDigits
      : `${integerDigits || "0"}.${fractionalDigits}`;

  const nextDecimalIdx = displayInt.length;
  const caret =
    caretPos <= decimalIndex
      ? findCaretForDigitsAfter(
          displayInt,
          stripNonDigits(raw.slice(caretPos, decimalIndex)).length,
          group,
        )
      : nextDecimalIdx +
        1 +
        Math.min(
          stripNonDigits(raw.slice(decimalIndex + 1, caretPos)).length,
          fractionalDigits.length,
        );

  return { display, canonical, caret };
}

export function parsePriceInputEdit({
  raw,
  caretPos,
  prevDisplay,
  config,
  inputType,
}: {
  raw: string;
  caretPos: number;
  prevDisplay: string;
  config: CurrencyConfig;
  inputType?: string;
}): PriceInputEditResult {
  const { group, decimal } = getCurrencySeparators(config.locale);
  const isPaste = isBulkPasteOrReplace(prevDisplay, raw, inputType);

  if (config.decimalDigits === 0 && isPaste) {
    return formatZeroDecimalPaste(raw, group);
  }

  const resolved = resolveDecimalEdit(
    raw,
    caretPos,
    prevDisplay,
    decimal,
    config.decimalDigits,
    isPaste,
  );

  if (resolved.decimalIndex === -1) {
    return formatIntegerEdit(resolved.raw, resolved.caretPos, group);
  }

  return formatDecimalEdit(
    resolved.raw,
    resolved.caretPos,
    resolved.decimalIndex,
    config.decimalDigits,
    group,
    decimal,
  );
}

/** Skips over a group separator when Backspace/Delete is pressed adjacent to it. */
export function resolveSeparatorKeyEdit(
  key: string,
  text: string,
  pos: number,
  group: string,
): { raw: string; caretPos: number } | null {
  if (key === "Backspace" && pos > 1 && text[pos - 1] === group) {
    return {
      raw: text.slice(0, pos - 2) + text.slice(pos),
      caretPos: pos - 2,
    };
  }

  if (key === "Delete" && pos < text.length - 1 && text[pos] === group) {
    return {
      raw: text.slice(0, pos) + text.slice(pos + 2),
      caretPos: pos,
    };
  }

  return null;
}
