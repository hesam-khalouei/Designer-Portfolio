import type { SupabaseClient } from "@supabase/supabase-js";
import type { Lang } from "../../domain/localization/LocalizedText";
import type { ProjectDraftLocalizedData } from "../../domain/content/entities/ProjectDraft";
import type { ProjectContentTranslator } from "../../application/services/ProjectContentTranslator";
import { ProjectDraftError } from "../../application/errors/ProjectDraftError";

const locales: Lang[] = ["en", "fa", "ar"];
const localizedKeys = new Set([
  "category",
  "sector",
  "imageAlt",
  "caseContent",
  "caseMediaAlt",
]);

function isLocalizedData(value: unknown): value is ProjectDraftLocalizedData {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;

  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !localizedKeys.has(key))) return false;

  for (const key of ["category", "sector", "imageAlt"]) {
    if (key in record && typeof record[key] !== "string") return false;
  }

  for (const key of ["caseContent", "caseMediaAlt"]) {
    if (!(key in record)) continue;
    const entries = record[key];
    if (!entries || typeof entries !== "object" || Array.isArray(entries)) return false;

    for (const [index, content] of Object.entries(entries)) {
      if (!/^(?:[0-9])$/.test(index) || typeof content !== "string") return false;
    }
  }

  return true;
}

export class SupabaseProjectContentTranslator implements ProjectContentTranslator {
  constructor(private readonly client: SupabaseClient | null) {}

  async translate(
    sourceLocale: Lang,
    localized: ProjectDraftLocalizedData,
  ): Promise<Partial<Record<Lang, ProjectDraftLocalizedData>>> {
    if (!this.client) {
      throw new ProjectDraftError(
        "PERSISTENCE_UNAVAILABLE",
        "The project content service is unavailable.",
      );
    }

    if (!locales.includes(sourceLocale) || !isLocalizedData(localized)) {
      throw new ProjectDraftError("INVALID_INPUT", "Invalid translation input.");
    }

    const { data, error } = await this.client.functions.invoke(
      "translate-project-content",
      { body: { sourceLocale, localized } },
    );

    if (error) {
      let failureCode = "FUNCTION_INVOCATION_FAILED";
      const context = (error as { context?: unknown }).context;

      if (context instanceof Response) {
        const payload = await context.clone().json().catch(() => null);
        const candidate = payload && typeof payload === "object"
          ? (payload as Record<string, unknown>).error
          : null;

        if (
          typeof candidate === "string" &&
          /^[A-Z][A-Z0-9_]{2,60}$/.test(candidate)
        ) {
          failureCode = candidate;
        }
      }

      throw new ProjectDraftError(
        "PERSISTENCE_FAILED",
        `Translation service failed (${failureCode}).`,
        error,
      );
    }

    const translations = (data as { translations?: unknown } | null)?.translations;
    if (!translations || typeof translations !== "object" || Array.isArray(translations)) {
      throw new ProjectDraftError(
        "INVALID_RESPONSE",
        "The translation service returned an invalid response.",
      );
    }

    const result = translations as Record<string, unknown>;
    const targets = locales.filter((locale) => locale !== sourceLocale);

    if (
      Object.keys(result).length !== targets.length ||
      targets.some((locale) => !isLocalizedData(result[locale]))
    ) {
      throw new ProjectDraftError(
        "INVALID_RESPONSE",
        "The translation service did not return both valid target languages.",
      );
    }

    return {
      [targets[0]]: result[targets[0]] as ProjectDraftLocalizedData,
      [targets[1]]: result[targets[1]] as ProjectDraftLocalizedData,
    };
  }
}
