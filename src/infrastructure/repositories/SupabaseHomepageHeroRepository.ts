import type { SupabaseClient } from "@supabase/supabase-js";
import type { HomepageHeroRepository } from "../../application/repositories/HomepageHeroRepository";
import { ProjectDraftError } from "../../application/errors/ProjectDraftError";
import type {
  CreateHomepageHeroDraftInput,
  HomepageHeroDraft,
  HomepageHeroLocalizedData,
  HomepageHeroSharedData,
  SaveHomepageHeroDraftInput,
} from "../../domain/content/entities/HomepageHero";
import type { Lang } from "../../domain/localization/LocalizedText";
import { mapProjectDraftPersistenceError } from "./supabase-project-draft-errors";

type UnitRow = {
  id: string;
  entity_id: string;
  locale_code: Lang | "und";
  draft_revision_id: string | null;
  published_revision_id: string | null;
};

type RevisionRow = {
  id: string;
  publication_unit_id: string;
  revision_number: number;
  payload: unknown;
};

type EntityRow = {
  id: string;
  archived_at: string | null;
};

type LoadedState = {
  entity: EntityRow;
  units: UnitRow[];
  revisions: RevisionRow[];
};

const LOCALES: Lang[] = ["en", "fa", "ar"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}


function parseShared(value: unknown): HomepageHeroSharedData {
  if (!isRecord(value)) return {};
  return typeof value.imageUrl === "string" ? { imageUrl: value.imageUrl } : {};
}

function parseLocalized(value: unknown): HomepageHeroLocalizedData {
  if (!isRecord(value)) return {};

  const fields = [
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
  ] as const;

  const result: HomepageHeroLocalizedData = {};
  for (const field of fields) {
    if (typeof value[field] === "string") {
      result[field] = value[field];
    }
  }
  return result;
}

function selectedRevision(
  unit: UnitRow | undefined,
  revisions: RevisionRow[],
  publishedOnly: boolean,
): RevisionRow | undefined {
  if (!unit) return undefined;

  const id = publishedOnly
    ? unit.published_revision_id
    : unit.draft_revision_id ?? unit.published_revision_id;

  return id ? revisions.find((revision) => revision.id === id) : undefined;
}

export class SupabaseHomepageHeroRepository implements HomepageHeroRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  private requireClient(): SupabaseClient {
    if (!this.client) {
      throw new ProjectDraftError(
        "PERSISTENCE_UNAVAILABLE",
        "Supabase is not configured.",
      );
    }
    return this.client;
  }

  private async loadState(): Promise<LoadedState | null> {
    const client = this.requireClient();

    try {
      const entityResult = await client
        .from("content_entities")
        .select("id,archived_at")
        .eq("entity_type", "home_section")
        .eq("entity_key", "hero")
        .maybeSingle();

      if (entityResult.error) throw entityResult.error;
      if (!entityResult.data) return null;

      const entity = entityResult.data as EntityRow;
      if (entity.archived_at !== null) return null;

      const unitsResult = await client
        .from("publication_units")
        .select("id,entity_id,locale_code,draft_revision_id,published_revision_id")
        .eq("entity_id", entity.id)
        .in("locale_code", ["und", ...LOCALES]);

      if (unitsResult.error) throw unitsResult.error;

      const units = (unitsResult.data ?? []) as UnitRow[];
      const revisionIds = [...new Set(units.flatMap((unit) => [
        unit.draft_revision_id,
        unit.published_revision_id,
      ]).filter((id): id is string => typeof id === "string"))];

      let revisions: RevisionRow[] = [];
      if (revisionIds.length) {
        const revisionsResult = await client
          .from("content_revisions")
          .select("id,publication_unit_id,revision_number,payload")
          .in("id", revisionIds);

        if (revisionsResult.error) throw revisionsResult.error;
        revisions = (revisionsResult.data ?? []) as RevisionRow[];
      }

      return { entity, units, revisions };
    } catch (cause) {
      throw mapProjectDraftPersistenceError(cause, "read");
    }
  }

  private toDraft(
    state: LoadedState,
    locale: Lang | "und",
    publishedOnly: boolean,
  ): HomepageHeroDraft | null {
    const sharedUnit = state.units.find((unit) => unit.locale_code === "und");
    const localeUnit = state.units.find((unit) => unit.locale_code === locale);
    const sharedRevision = selectedRevision(sharedUnit, state.revisions, publishedOnly);
    const localeRevision = selectedRevision(localeUnit, state.revisions, publishedOnly);

    if (!sharedRevision || (locale !== "und" && !localeRevision)) return null;

    const publishedLocales = LOCALES.filter((item) =>
      state.units.some((unit) =>
        unit.locale_code === item && unit.published_revision_id !== null,
      ),
    );

    return {
      sectionKey: "hero",
      locale,
      shared: parseShared(sharedRevision.payload),
      localized: locale === "und" ? {} : parseLocalized(localeRevision?.payload),
      sharedRevision: sharedRevision.revision_number,
      revision: localeRevision?.revision_number ?? null,
      isPublished: publishedLocales.length === LOCALES.length
        && Boolean(sharedUnit?.published_revision_id),
      publishedLocales,
    };
  }

  async getDraft(locale: Lang | "und"): Promise<HomepageHeroDraft | null> {
    const state = await this.loadState();
    return state ? this.toDraft(state, locale, false) : null;
  }

  async getPublished(locale: Lang): Promise<HomepageHeroDraft | null> {
    const client = this.requireClient();

    try {
      const { data, error } = await client
        .from("published_portfolio_content")
        .select("entity_id, entity_type, entity_key, sort_order, locale_code, schema_version, payload")
        .eq("entity_type", "home_section")
        .eq("entity_key", "hero")
        .in("locale_code", ["und", ...LOCALES]);

      if (error) throw error;

      const rows = (data ?? []) as Array<{
        entity_id: string;
        locale_code: string;
        payload: unknown;
      }>;

      const sharedRow = rows.find((row) => row.locale_code === "und");
      const localeRow = rows.find((row) => row.locale_code === locale);

      if (!sharedRow || !localeRow) return null;

      const publishedLocales = LOCALES.filter((item) =>
        rows.some((row) => row.locale_code === item),
      );

      return {
        sectionKey: "hero",
        locale,
        shared: parseShared(sharedRow.payload),
        localized: parseLocalized(localeRow.payload),
        sharedRevision: null,
        revision: null,
        isPublished: publishedLocales.length === LOCALES.length,
        publishedLocales,
      };
    } catch (cause) {
      if (cause instanceof ProjectDraftError) throw cause;
      throw mapProjectDraftPersistenceError(cause, "read");
    }
  }

  async createDraft(input: CreateHomepageHeroDraftInput): Promise<void> {
    const client = this.requireClient();

    try {
      const { error } = await client.rpc("create_home_section_draft", {
        p_initial_locale: input.initialLocale,
        p_shared_payload: input.shared,
        p_localized_payload: input.localized,
      });
      if (error) throw error;
    } catch (cause) {
      if (cause instanceof ProjectDraftError) throw cause;
      throw mapProjectDraftPersistenceError(cause, "create");
    }
  }

  async saveDraft(input: SaveHomepageHeroDraftInput): Promise<void> {
    const client = this.requireClient();

    if (input.locale === "und" && !input.shared) {
      throw new ProjectDraftError("INVALID_INPUT", "Shared Hero data is required.");
    }
    if (input.locale !== "und" && !input.localized) {
      throw new ProjectDraftError("INVALID_INPUT", "Localized Hero data is required.");
    }

    try {
      const { error } = await client.rpc("save_home_section_draft", {
        p_section_key: "hero",
        p_locale: input.locale,
        p_expected_revision: input.expectedRevision,
        p_payload: input.locale === "und" ? input.shared : input.localized,
      });
      if (error) throw error;
    } catch (cause) {
      if (cause instanceof ProjectDraftError) throw cause;
      throw mapProjectDraftPersistenceError(cause, "save");
    }
  }

  async setPublication(isPublished: boolean): Promise<void> {
    const client = this.requireClient();

    try {
      const { error } = await client.rpc("set_home_section_publication", {
        p_section_key: "hero",
        p_is_published: isPublished,
      });
      if (error) throw error;
    } catch (cause) {
      if (cause instanceof ProjectDraftError) throw cause;
      throw mapProjectDraftPersistenceError(cause, "publish");
    }
  }
}
