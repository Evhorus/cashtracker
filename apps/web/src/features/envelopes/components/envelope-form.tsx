"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";

import { CategoryPicker } from "@/features/categories/components/category-picker";
import { CurrencySelector } from "@/features/envelopes/components/currency-selector";
import type { EnvelopeFormValues } from "@/features/envelopes/schemas/envelope.schema";
import { buildEnvelopeFormSchema } from "@/features/envelopes/schemas/envelope.schema";
import { FormInput } from "@/shared/components/common/form-input";
import { PriceInput } from "@/shared/components/common/price-input";
import { SubmitButton } from "@/shared/components/common/submit-button";
import { Button } from "@/shared/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from "@/shared/components/ui/field";
import { Switch } from "@/shared/components/ui/switch";
import { useIsDesktop } from "@/shared/hooks/use-media-query";
import {
  CURRENCY_MAP,
  DEFAULT_CURRENCY_CONFIG,
  normalizeAmountString,
  type CurrencyCode,
} from "@/shared/utils/format-currency";

interface EnvelopeFormProps {
  defaultValues?: Partial<EnvelopeFormValues>;
  isLoading: boolean;
  onSubmit: (envelopeFormValues: EnvelopeFormValues) => Promise<void>;
  onCloseDialog: () => void;
  /** The envelope already has expenses, so its currency is fixed: `spent`
   * is a sum in that currency, and the API rejects the change (409). */
  isCurrencyLocked?: boolean;
}

export const EnvelopeForm = ({
  defaultValues,
  isLoading,
  onSubmit,
  onCloseDialog,
  isCurrencyLocked = false,
}: EnvelopeFormProps) => {
  const tValidation = useTranslations("validation");
  const t = useTranslations("envelopes.form");
  const isDesktop = useIsDesktop();
  const tCommon = useTranslations("common");
  const { handleSubmit, control, getValues, setValue } =
    useForm<EnvelopeFormValues>({
      resolver: zodResolver(buildEnvelopeFormSchema(tValidation)),
      defaultValues: {
        name: "",
        hasLimit: false,
        amount: "",
        currency: "COP",
        categoryId: "",
        ...defaultValues,
      },
    });

  const selectedCurrency = useWatch({
    control,
    name: "currency",
  });

  const hasLimit = useWatch({
    control,
    name: "hasLimit",
  });

  const selectedCurrencyConfig = selectedCurrency
    ? CURRENCY_MAP[selectedCurrency]
    : DEFAULT_CURRENCY_CONFIG;

  const handleCurrencyChange = (
    nextCurrency: CurrencyCode,
    onFieldChange: (value: CurrencyCode) => void,
  ) => {
    onFieldChange(nextCurrency);
    const currentAmount = getValues("amount");
    if (!currentAmount) return;

    const normalized = normalizeAmountString(
      currentAmount,
      CURRENCY_MAP[nextCurrency].decimalDigits,
    );
    if (normalized !== currentAmount) {
      setValue("amount", normalized, { shouldValidate: true });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <FieldGroup>
        <FieldSet>
          <div className="flex flex-col gap-6">
            <FormInput
              control={control}
              name="name"
              label={t("name")}
              placeholder={t("namePlaceholder")}
              autoComplete="off"
              // Desktop only: on a phone it opens the keyboard the moment the
              // drawer appears, covering the form before anything is touched.
              autoFocus={isDesktop}
              disabled={isLoading}
            />

            <div className="flex flex-col gap-4 sm:flex-row">
              <Controller
                control={control}
                name="currency"
                render={({ field, fieldState }) => (
                  <Field>
                    <FieldLabel htmlFor="currency">{t("currency")}</FieldLabel>
                    <CurrencySelector
                      {...field}
                      onChange={(nextCurrency) =>
                        handleCurrencyChange(nextCurrency, field.onChange)
                      }
                      id="currency"
                      aria-invalid={fieldState.invalid}
                      aria-describedby={
                        isCurrencyLocked ? "currency-locked" : undefined
                      }
                      disabled={isLoading || isCurrencyLocked}
                    />
                    {isCurrencyLocked && (
                      <FieldDescription id="currency-locked">
                        {t("currencyLocked")}
                      </FieldDescription>
                    )}
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            </div>

            <Controller
              control={control}
              name="hasLimit"
              render={({ field }) => (
                <Field orientation="horizontal">
                  <div className="flex items-center gap-3">
                    <Switch
                      id="hasLimit"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      disabled={isLoading}
                    />
                    <FieldLabel htmlFor="hasLimit" className="font-normal">
                      {t("hasLimit")}
                    </FieldLabel>
                  </div>
                </Field>
              )}
            />

            {hasLimit && (
              <Controller
                control={control}
                name="amount"
                render={({ field, fieldState }) => (
                  <Field>
                    <FieldLabel htmlFor="amount">{t("amount")}</FieldLabel>
                    <PriceInput
                      id="amount"
                      {...field}
                      aria-invalid={fieldState.invalid}
                      disabled={isLoading}
                      currencyConfig={selectedCurrencyConfig}
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            )}
          </div>
          <Controller
            control={control}
            name="categoryId"
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="categoryId">{t("category")}</FieldLabel>
                <CategoryPicker
                  {...field}
                  id="categoryId"
                  aria-invalid={fieldState.invalid}
                  disabled={isLoading}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        </FieldSet>

        <Field orientation="responsive">
          <SubmitButton isLoading={isLoading} type="submit">
            {tCommon("save")}
          </SubmitButton>
          <Button
            type="button"
            variant="outline"
            onClick={onCloseDialog}
            disabled={isLoading}
          >
            {tCommon("cancel")}
          </Button>
        </Field>
      </FieldGroup>
    </form>
  );
};
