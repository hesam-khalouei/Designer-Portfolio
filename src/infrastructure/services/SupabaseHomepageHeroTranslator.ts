import type { SupabaseClient } from "@supabase/supabase-js";
import type { Lang } from "../../domain/localization/LocalizedText";
import type { HomepageHeroLocalizedData } from "../../domain/content/entities/HomepageHero";
import { ProjectDraftError } from "../../application/errors/ProjectDraftError";

const locales: Lang[] = ["en", "fa", "ar"];
const fields: (keyof HomepageHeroLocalizedData)[] = [
  "headline",
  "description",
  "primaryCtaLabel",
  "primaryCtaLink",
  "secondaryCtaLabel",
  "secondaryCtaLink",
  "location",
  "experienceYears",
  "scrollLabel",
  "fullName",
  "position",
  "ability",
];

function isLocalized(value: unknown): value is HomepageHeroLocalizedData {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return Object.keys(record).every((key) => fields.includes(key as keyof HomepageHeroLocalizedData))
    && fields.every((key) => typeof record[key] === "string");
}

export class SupabaseHomepageHeroTranslator {
  constructor(private readonly client: SupabaseClient | null) {}

  async translate(
    sourceLocale: Lang,
    localized: HomepageHeroLocalizedData,
  ): Promise<Partial<Record<Lang, HomepageHeroLocalizedData>>> {
    if (!this.client) {
      throw new ProjectDraftError("PERSISTENCE_UNAVAILABLE", "Translation service is unavailable.");
    }

    if (!locales.includes(sourceLocale) || !isLocalized(localized)) {
      throw new ProjectDraftError("INVALID_INPUT", "Invalid Hero translation input.");
    }

    const { data, error } = await this.client.functions.invoke(
      "translate-homepage-hero",
      { body: { sourceLocale, localized } },
    );

    if (error) {
      let code = "FUNCTION_INVOCATION_FAILED";
      const context = (error as { context?: unknown }).context;
      if (context instanceof Response) {
        const payload = await context.clone().json().catch(() => null);
        const candidate = payload && typeof payload === "object"
          ? (payload as Record<string, unknown>).error
          : null;
        if (typeof candidate === "string" && /^[A-Z][A-Z0-9_]{2,60}$/.test(candidate)) {
          code = candidate;
        }
      }
      throw new ProjectDraftError("PERSISTENCE_FAILED", `Hero translation failed (${code}).`, error);
    }

    const translations = (data as { translations?: unknown } | null)?.translations;
    if (!translations || typeof translations !== "object" || Array.isArray(translations)) {
      throw new ProjectDraftError("INVALID_RESPONSE", "Invalid Hero translation response.");
    }

    const result = translations as Record<string, unknown>;
    const targets = locales.filter((locale) => locale !== sourceLocale);
    if (
      Object.keys(result).length !== 2 ||
      targets.some((locale) => !isLocalized(result[locale]))
    ) {
      throw new ProjectDraftError("INVALID_RESPONSE", "Gemini did not return both valid translations.");
    }

    for (const target of targets) {
      const translated = result[target] as HomepageHeroLocalizedData;
      if (
        translated.primaryCtaLink !== localized.primaryCtaLink ||
        translated.secondaryCtaLink !== localized.secondaryCtaLink
      ) {
        throw new ProjectDraftError("INVALID_RESPONSE", "CTA links must remain unchanged during translation.");
      }
    }

    return {
      [targets[0]]: result[targets[0]] as HomepageHeroLocalizedData,
      [targets[1]]: result[targets[1]] as HomepageHeroLocalizedData,
    };
  }
}
