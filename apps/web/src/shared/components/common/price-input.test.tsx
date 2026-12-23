/**
 * @vitest-environment jsdom
 */
import { useState } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { PriceInput } from "@/shared/components/common/price-input";
import {
  CURRENCY_MAP,
  type CurrencyConfig,
} from "@/shared/utils/format-currency";

afterEach(cleanup);

/** Mirrors how react-hook-form drives this: the parent owns the value. */
function Harness({
  config,
  initialValue = "",
}: {
  config: CurrencyConfig;
  initialValue?: string;
}) {
  const [value, setValue] = useState<string>(initialValue);

  return (
    <>
      <PriceInput
        id="amount"
        value={value}
        onChange={(next: unknown) => setValue(next as string)}
        currencyConfig={config}
      />
      {/* The canonical value the form would submit - always "." as the
          decimal point, never locale-grouped. */}
      <output data-testid="canonical">{value}</output>
    </>
  );
}

const canonical = () => screen.getByTestId("canonical").textContent;
const field = () => screen.getByRole("textbox") as HTMLInputElement;

describe("live thousands grouping", () => {
  it("groups COP thousands while typing without changing canonical value", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.COP} />);

    await user.click(field());
    await user.type(field(), "1000000");

    expect(field().value).toBe("1.000.000");
    expect(canonical()).toBe("1000000");
  });

  it("groups USD thousands and keeps decimal point while typing", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.USD} />);

    await user.click(field());
    await user.type(field(), "1234.56");

    expect(field().value).toBe("1,234.56");
    expect(canonical()).toBe("1234.56");
  });

  it("groups EUR thousands and uses comma decimal while typing", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.EUR} />);

    await user.click(field());
    await user.type(field(), "1234.56");

    expect(field().value).toBe("1.234,56");
    expect(canonical()).toBe("1234.56");
  });

  it("preserves large 15-digit integers without float rounding", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.COP} />);

    await user.click(field());
    await user.type(field(), "999999999999999");

    expect(field().value).toBe("999.999.999.999.999");
    expect(canonical()).toBe("999999999999999");
  });
});

describe("COP zero-decimal behaviour", () => {
  it("uses numeric inputMode for COP", () => {
    render(<Harness config={CURRENCY_MAP.COP} />);

    expect(field()).toHaveProperty("inputMode", "numeric");
  });

  it("treats dots as grouping/ignored characters in COP", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.COP} />);

    await user.click(field());
    await user.type(field(), "12.000");

    expect(field().value).toBe("12.000");
    expect(canonical()).toBe("12000");
  });

  it("discards decimal marks so cents cannot be entered in COP", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.COP} />);

    await user.click(field());
    await user.type(field(), "12.50");

    expect(field().value).toBe("1.250");
    expect(canonical()).toBe("1250");
  });
});

describe("EUR and USD decimals", () => {
  it("offers decimal inputMode for two-decimal currencies", () => {
    render(<Harness config={CURRENCY_MAP.USD} />);

    expect(field()).toHaveProperty("inputMode", "decimal");
  });

  it("accepts numpad dot as EUR comma decimal mark", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.EUR} />);

    await user.click(field());
    await user.type(field(), "9.5");

    expect(field().value).toBe("9,5");
    expect(canonical()).toBe("9.5");
  });

  it("accepts comma decimal mark in EUR", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.EUR} />);

    await user.click(field());
    await user.type(field(), "9,5");

    expect(field().value).toBe("9,5");
    expect(canonical()).toBe("9.5");
  });

  it("caps decimal digits at two", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.USD} />);

    await user.click(field());
    await user.type(field(), "9.509");

    expect(field().value).toBe("9.50");
    expect(canonical()).toBe("9.50");
  });
});

describe("separator and caret edge cases", () => {
  it('never turns EUR "1.200" into "1,20" on Backspace', async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.EUR} initialValue="1200" />);

    await user.click(field());
    field().setSelectionRange(5, 5);
    await user.keyboard("{Backspace}");

    expect(field().value).toBe("120");
    expect(canonical()).toBe("120");
  });

  it('never turns USD "1,200" into "1.20" on Backspace', async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.USD} initialValue="1200" />);

    await user.click(field());
    field().setSelectionRange(5, 5);
    await user.keyboard("{Backspace}");

    expect(field().value).toBe("120");
    expect(canonical()).toBe("120");
  });

  it("deletes the preceding digit when pressing Backspace right after a group separator", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.COP} initialValue="120000" />);

    await user.click(field());
    // "120.|000" -> index 4
    field().setSelectionRange(4, 4);
    await user.keyboard("{Backspace}");

    expect(field().value).toBe("12.000");
    expect(canonical()).toBe("12000");
    expect(field().selectionStart).toBe(2);
  });

  it("deletes the following digit when pressing Delete right before a group separator", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.COP} initialValue="120000" />);

    await user.click(field());
    // "120|.000" -> index 3
    field().setSelectionRange(3, 3);
    await user.keyboard("{Delete}");

    expect(field().value).toBe("12.000");
    expect(canonical()).toBe("12000");
    expect(field().selectionStart).toBe(4);
  });

  it("inserts in the middle and keeps the caret right after the typed digit", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.COP} initialValue="120000" />);

    await user.click(field());
    // "1|20.000" -> index 1
    field().setSelectionRange(1, 1);
    await user.keyboard("5");

    expect(field().value).toBe("1.520.000");
    expect(canonical()).toBe("1520000");
    // "1.5|20.000" -> index 3
    expect(field().selectionStart).toBe(3);
  });
});

describe("hydration and blur cleanup", () => {
  it("hides trailing .00 from server values before and after focus", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <Harness config={CURRENCY_MAP.COP} initialValue="120000.00" />,
    );

    expect(field().value).toBe("120.000");
    await user.click(field());
    expect(field().value).toBe("120.000");
    unmount();

    render(<Harness config={CURRENCY_MAP.USD} initialValue="120000.00" />);
    expect(field().value).toBe("120,000");
    await user.click(field());
    expect(field().value).toBe("120,000");
  });

  it("preserves real cents when hydrating USD amounts", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.USD} initialValue="12.50" />);

    expect(field().value).toBe("12.50");
    await user.click(field());
    expect(field().value).toBe("12.50");
  });

  it("emits a valid integer for a trailing decimal mark and strips it on blur", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.USD} />);

    await user.click(field());
    await user.type(field(), "12.");

    expect(canonical()).toBe("12");
    await user.tab();
    expect(field().value).toBe("12");
    expect(canonical()).toBe("12");
  });

  it("strips .00 on blur when the user types zero cents", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.USD} />);

    await user.click(field());
    await user.type(field(), "12.00");
    await user.tab();

    expect(field().value).toBe("12");
    expect(canonical()).toBe("12");
  });

  it("pads a single typed cent digit on blur", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.USD} />);

    await user.click(field());
    await user.type(field(), "9.5");
    await user.tab();

    expect(field().value).toBe("9.50");
    expect(canonical()).toBe("9.50");
  });

  it("keeps typed zero visible and leaves an empty field empty", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.COP} />);

    await user.click(field());
    await user.tab();
    expect(field().value).toBe("");
    expect(canonical()).toBe("");

    await user.click(field());
    await user.type(field(), "0");
    await user.tab();
    expect(field().value).toBe("0");
    expect(canonical()).toBe("0");
  });
});

describe("fintech paste and range-delete edge cases", () => {
  it("parses pasted COP bank-statement strings without multiplying by 100", async () => {
    const cases: Array<[string, string, string]> = [
      ["$ 120.000,00", "120.000", "120000"],
      ["120,000.00", "120.000", "120000"],
      ["120.000,50", "120.001", "120001"],
      ["120.000", "120.000", "120000"],
    ];

    for (const [pasted, expectedDisplay, expectedCanonical] of cases) {
      const user = userEvent.setup();
      const { unmount } = render(<Harness config={CURRENCY_MAP.COP} />);

      await user.click(field());
      await user.paste(pasted);

      expect(field().value).toBe(expectedDisplay);
      expect(canonical()).toBe(expectedCanonical);
      unmount();
    }
  });

  it("replaces a longer EUR amount when pasting a shorter decimal amount", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.EUR} initialValue="1200000" />);

    await user.click(field());
    field().setSelectionRange(0, field().value.length);
    await user.paste("12.50");

    expect(field().value).toBe("12,50");
    expect(canonical()).toBe("12.50");
  });

  it("replaces a USD amount when pasting a European-formatted decimal amount", async () => {
    const user = userEvent.setup();
    render(<Harness config={CURRENCY_MAP.USD} initialValue="100000" />);

    await user.click(field());
    field().setSelectionRange(0, field().value.length);
    await user.paste("1.234,56");

    expect(field().value).toBe("1,234.56");
    expect(canonical()).toBe("1234.56");
  });

  it("never turns a group separator into a decimal on range delete", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <Harness config={CURRENCY_MAP.USD} initialValue="1200" />,
    );

    await user.click(field());
    // Select "00" in "1,200" -> leaves "1,2" which must read as 12, not 1.2.
    field().setSelectionRange(3, 5);
    await user.keyboard("{Backspace}");

    expect(field().value).toBe("12");
    expect(canonical()).toBe("12");
    unmount();

    render(<Harness config={CURRENCY_MAP.EUR} initialValue="1200" />);
    await user.click(field());
    field().setSelectionRange(3, 5);
    await user.keyboard("{Backspace}");

    expect(field().value).toBe("12");
    expect(canonical()).toBe("12");
  });
});
