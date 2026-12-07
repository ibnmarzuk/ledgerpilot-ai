/**
 * Currencies a workspace can use.
 *
 * Every amount in LedgerPilot is stored as an integer number of minor units, with
 * 100 minor units to one major unit. That is exact for currencies with two decimal
 * places, so only those are listed. Zero- and three-decimal currencies (JPY, KRW,
 * KWD, BHD …) are deliberately left out until the money code carries a per-currency
 * exponent, because they would be shown wrong rather than approximately right.
 */
export interface CurrencyOption {
  code: string;
  name: string;
  /** Locale used for number and symbol formatting. */
  locale: string;
}

export const CURRENCIES: readonly CurrencyOption[] = [
  { code: "USD", name: "US dollar", locale: "en-US" },
  { code: "EUR", name: "Euro", locale: "en-IE" },
  { code: "GBP", name: "British pound", locale: "en-GB" },
  { code: "NGN", name: "Nigerian naira", locale: "en-NG" },
  { code: "CAD", name: "Canadian dollar", locale: "en-CA" },
  { code: "AUD", name: "Australian dollar", locale: "en-AU" },
  { code: "CHF", name: "Swiss franc", locale: "de-CH" },
  { code: "CNY", name: "Chinese yuan", locale: "zh-CN" },
  { code: "INR", name: "Indian rupee", locale: "en-IN" },
  { code: "BRL", name: "Brazilian real", locale: "pt-BR" },
  { code: "MXN", name: "Mexican peso", locale: "es-MX" },
  { code: "ZAR", name: "South African rand", locale: "en-ZA" },
  { code: "KES", name: "Kenyan shilling", locale: "en-KE" },
  { code: "GHS", name: "Ghanaian cedi", locale: "en-GH" },
  { code: "EGP", name: "Egyptian pound", locale: "en-EG" },
  { code: "AED", name: "UAE dirham", locale: "en-AE" },
  { code: "SAR", name: "Saudi riyal", locale: "en-SA" },
  { code: "SGD", name: "Singapore dollar", locale: "en-SG" },
] as const;

export const CURRENCY_CODES = CURRENCIES.map((c) => c.code) as [string, ...string[]];

export function currencyLocale(code: string): string {
  return CURRENCIES.find((c) => c.code === code)?.locale ?? "en-US";
}
