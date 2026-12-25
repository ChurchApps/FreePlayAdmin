import i18n from "i18next";
import en from "./locales/en.json";
import { pickLanguage } from "./languages";

type Labels = Record<string, unknown>;

// Bundled (not fetched from /locales) so a deploy never pairs new code with a cached older file.
const files = import.meta.glob<Labels>(["./locales/*.json", "!./locales/en.json"], { import: "default" });
const supported = ["en", ...Object.keys(files).map((path) => path.slice("./locales/".length, -".json".length))];

let current = { language: "en", tag: "en-US" };

/** Labels for the shared apphelper pages (sign-in, header, church picker). English has fallbacks inside apphelper. */
const loadShared = async (language: string): Promise<Labels> => {
  try {
    const response = await fetch(`/apphelper/locales/${language}.json`);
    return response.ok ? await response.json() : {};
  } catch {
    return {};
  }
};

/** Fills the i18next instance that apphelper's Locale.label reads. Locale.init isn't used because it only allows some of our languages. */
export const initLocale = async () => {
  current = pickLanguage(navigator.languages?.length ? navigator.languages : [navigator.language], supported);
  const { language } = current;
  await i18n.init({ lng: language, fallbackLng: "en", resources: {}, interpolation: { escapeValue: false } });

  const add = (code: string, labels: Labels) => i18n.addResourceBundle(code, "translation", labels, true, true);
  const load = async (code: string, own: () => Promise<Labels>) => {
    const [shared, labels] = await Promise.all([loadShared(code), own().catch(() => ({}))]);
    add(code, shared);
    add(code, labels);
  };
  await Promise.all([load("en", async () => en), ...(language === "en" ? [] : [load(language, files[`./locales/${language}.json`])])]);
  document.documentElement.lang = language;
  document.documentElement.dir = isRtl() ? "rtl" : "ltr";
};

export const isEnglish = () => current.language === "en";

export const isRtl = () => current.language === "ar";

/** The browser's own tag for the language in use (en-GB, pt-BR), so dates and times match the labels. Arabic uses the same digits as the counts around it. */
export const dateLocale = () => (isRtl() ? `${current.tag}-u-nu-latn` : current.tag);

/** Points a left/right arrow icon the other way in right-to-left languages. */
export const mirrorIcon = () => (isRtl() ? { transform: "scaleX(-1)" } : {});

/** Puts values into a label's {name} placeholders: fill(Locale.label("…"), { name }). */
export const fill = (label: string, values: Record<string, string | number | undefined>) => label.replace(/\{(\w+)\}/g, (match, key) => (key in values ? String(values[key] ?? "") : match));

/** One label for exactly 1, the other for every other count. Translations word the second one so it reads right with any number. */
export const plural = (count: number, one: string, other: string, values: Record<string, string | number> = {}) => fill(count === 1 ? one : other, { count, ...values });
