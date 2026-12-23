import {
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type Ref,
} from "react";
import type { ControllerRenderProps, FieldValues } from "react-hook-form";

import { Input } from "@/shared/components/ui/input";
import {
  DEFAULT_CURRENCY_CONFIG,
  formatEditableAmount,
  getCurrencySeparators,
  normalizeAmountString,
  type CurrencyConfig,
} from "@/shared/utils/format-currency";
import {
  parsePriceInputEdit,
  resolveSeparatorKeyEdit,
} from "@/shared/utils/price-input-parser";

export interface PriceInputProps<T extends FieldValues> extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "disabled" | "type"
> {
  value: string | undefined;
  onChange: ControllerRenderProps<T>["onChange"];
  disabled?: boolean;
  currencyConfig?: CurrencyConfig;
  ref?: Ref<HTMLInputElement>;
}

function getInputType(event: Event): string | undefined {
  return "inputType" in event && typeof event.inputType === "string"
    ? event.inputType
    : undefined;
}

/** Currency-aware amount input with live thousands grouping, caret preservation, and clean decimals. */
export function PriceInput<T extends FieldValues>({
  value,
  onChange,
  disabled,
  currencyConfig = DEFAULT_CURRENCY_CONFIG,
  onFocus: fieldOnFocus,
  onBlur: fieldOnBlur,
  onKeyDown: fieldOnKeyDown,
  ref: forwardedRef,
  ...field
}: PriceInputProps<T>) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState<{ text: string; caret: number | null }>({
    text: "",
    caret: null,
  });

  const { group } = getCurrencySeparators(currencyConfig.locale);
  const formattedDisplay = formatEditableAmount(value, currencyConfig);
  const displayValue = isFocused ? draft.text : formattedDisplay;
  const inputMode = currencyConfig.decimalDigits > 0 ? "decimal" : "numeric";

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (draft.caret === null || !input || document.activeElement !== input) {
      return;
    }
    input.setSelectionRange(draft.caret, draft.caret);
  }, [draft]);

  const setRefs = (node: HTMLInputElement | null) => {
    inputRef.current = node;
    if (typeof forwardedRef === "function") {
      forwardedRef(node);
    } else if (forwardedRef) {
      forwardedRef.current = node;
    }
  };

  const applyEdit = (
    raw: string,
    caretPos: number,
    prevDisplay: string,
    inputType?: string,
  ) => {
    const result = parsePriceInputEdit({
      raw,
      caretPos,
      prevDisplay,
      config: currencyConfig,
      inputType,
    });
    setIsFocused(true);
    setDraft({ text: result.display, caret: result.caret });
    onChange(result.canonical);
  };

  const handleFocus = (e: FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    setDraft({ text: formattedDisplay, caret: null });
    fieldOnFocus?.(e);
  };

  const handleBlur = (e: FocusEvent<HTMLInputElement>) => {
    setIsFocused(false);
    const cleaned = normalizeAmountString(value, currencyConfig.decimalDigits);
    if (cleaned !== (value ?? "")) {
      onChange(cleaned);
    }
    fieldOnBlur?.(e);
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const caretPos = e.target.selectionStart ?? raw.length;
    applyEdit(raw, caretPos, displayValue, getInputType(e.nativeEvent));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    fieldOnKeyDown?.(e);
    if (e.defaultPrevented) return;

    const { selectionStart, selectionEnd } = e.currentTarget;
    if (selectionStart === null || selectionStart !== selectionEnd) return;

    const edit = resolveSeparatorKeyEdit(
      e.key,
      displayValue,
      selectionStart,
      group,
    );
    if (!edit) return;

    e.preventDefault();
    applyEdit(edit.raw, edit.caretPos, displayValue);
  };

  return (
    <div className="relative">
      <span className="absolute top-1/2 left-3 -translate-y-1/2 font-medium text-muted-foreground">
        {currencyConfig.symbol}
      </span>
      <Input
        {...field}
        ref={setRefs}
        type="text"
        inputMode={inputMode}
        className="pl-8"
        value={displayValue}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder="0"
        autoComplete="off"
        disabled={disabled}
      />
    </div>
  );
}
