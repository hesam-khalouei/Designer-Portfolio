import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProjectDraftRepository } from "../../application/repositories/ProjectDraftRepository";
import { ProjectDraftError } from "../../application/errors/ProjectDraftError";
import type {
  CreateProjectDraftInput,
  ProjectDraft,
  ProjectDraftListItem,
  ProjectDraftLocale,
  ProjectDraftSharedData,
  ProjectDraftLocalizedData,
  SaveProjectDraftInput,
  SaveTranslatedProjectDraftsInput,
} from "../../domain/content/entities/ProjectDraft";
import type { DeviceType } from "../../domain/content/entities/PortfolioContent";
import { mapProjectDraftPersistenceError } from "./supabase-project-draft-errors";

type EntityRow = {
  id: string;
  entity_key: string;
  sort_order: number;
  archived_at: string | null;
};

type UnitRow = {
  id: string;
  entity_id: string;
  locale_code: ProjectDraftLocale;
  draft_revision_id: string | null;
  published_revision_id: string | null;
};

type RevisionRow = {
  id: string;
  publication_unit_id: string;
  revision_number: number;
  payload: unknown;
  created_at: string;
};

type ProjectState = {
  entity: EntityRow;
  units: UnitRow[];
  revisions: RevisionRow[];
};

const QUERY_BATCH_SIZE = 100;

function chunkValues<T>(values: T[], size = QUERY_BATCH_SIZE): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size));
  }
  return chunks;
}
const PAGE_SIZE = 500;

async function fetchAllRows<T>(
  query: {
    range: (from: number, to: number) => PromiseLike<{
      data: unknown;
      error: unknown | null;
    }>;
  },
): Promise<T[]> {
  const rows: T[] = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const result = await query.range(offset, offset + PAGE_SIZE - 1);
    if (result.error) throw result.error;
    if (!Array.isArray(result.data)) {
      throw new ProjectDraftError(
        "INVALID_RESPONSE",
        "Supabase returned an invalid paginated response.",
      );
    }

    rows.push(...(result.data as T[]));
    if (result.data.length < PAGE_SIZE) return rows;
  }
}
const DEVICES: DeviceType[] = [
  "phone",
  "laptop",
  "tablet",
  "browser",
  "monitor",
  "multi",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSharedPayload(
  value: unknown,
  fallbackName: string,
): ProjectDraftSharedData {
  if (!isRecord(value)) {
    return { name: fallbackName, device: "multi" };
  }

  const name = typeof value.name === "string" ? value.name : fallbackName;
  const device = DEVICES.includes(value.device as DeviceType)
    ? value.device as DeviceType
    : "multi";

  return {
    name,
    device,
    ...(typeof value.image === "string" ? { image: value.image } : {}),
    ...(typeof value.secondaryImage === "string"
      ? { secondaryImage: value.secondaryImage }
      : {}),
    ...(isRecord(value.caseMedia)
      ? { caseMedia: value.caseMedia as ProjectDraftSharedData["caseMedia"] }
      : {}),
  };
}

function parseLocalizedPayload(value: unknown): ProjectDraftLocalizedData {
  if (!isRecord(value)) return {};

  return {
    ...(typeof value.category === "string" ? { category: value.category } : {}),
    ...(typeof value.sector === "string" ? { sector: value.sector } : {}),
    ...(typeof value.imageAlt === "string" ? { imageAlt: value.imageAlt } : {}),
    ...(isRecord(value.caseContent)
      ? { caseContent: value.caseContent as ProjectDraftLocalizedData["caseContent"] }
      : {}),
    ...(isRecord(value.caseMediaAlt)
      ? { caseMediaAlt: value.caseMediaAlt as ProjectDraftLocalizedData["caseMediaAlt"] }
      : {}),
  };
}

function revisionForUnit(
  unit: UnitRow | undefined,
  revisions: RevisionRow[],
): RevisionRow | undefined {
  if (!unit) return undefined;

  const draftRevision = unit.draft_revision_id
    ? revisions.find((revision) => revision.id === unit.draft_revision_id)
    : undefined;

  if (draftRevision) return draftRevision;

  return unit.published_revision_id
    ? revisions.find((revision) => revision.id === unit.published_revision_id)
    : undefined;
}

export class SupabaseProjectDraftRepository implements ProjectDraftRepository {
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

  private async loadState(
    projectId: string,
    locale: ProjectDraftLocale,
  ): Promise<ProjectState | null> {
    const client = this.requireClient();

    try {
      const entityResult = await client
        .from("content_entities")
        .select("id,entity_key,sort_order,archived_at")
        .eq("entity_type", "project")
        .eq("entity_key", projectId)
        .maybeSingle();

      if (entityResult.error) throw entityResult.error;
      if (!entityResult.data) return null;

      const entity = entityResult.data as EntityRow;

      const unitsResult = await client
        .from("publication_units")
        .select("id,entity_id,locale_code,draft_revision_id,published_revision_id")
        .eq("entity_id", entity.id)
        .in("locale_code", locale === "und" ? ["und"] : ["und", locale]);

      if (unitsResult.error) throw unitsResult.error;

      const units = (unitsResult.data ?? []) as UnitRow[];
      const revisionIds = [...new Set(units.flatMap((unit) => [
        unit.draft_revision_id,
        unit.published_revision_id,
      ]).filter((id): id is string => typeof id === "string"))];

      const revisions: RevisionRow[] = [];

      for (const ids of chunkValues(revisionIds)) {
        const batchRevisions = await fetchAllRows<RevisionRow>(
          client
            .from("content_revisions")
            .select("id,publication_unit_id,revision_number,payload,created_at")
            .in("id", ids),
        );
        revisions.push(...batchRevisions);
      }

      return { entity, units, revisions };
    } catch (cause) {
      throw mapProjectDraftPersistenceError(cause, "read");
    }
  }

  private toDraft(
    state: ProjectState,
    locale: ProjectDraftLocale,
  ): ProjectDraft {
    const sharedUnit = state.units.find((unit) => unit.locale_code === "und");
    const localeUnit = locale === "und"
      ? sharedUnit
      : state.units.find((unit) => unit.locale_code === locale);

    const sharedRevision = revisionForUnit(sharedUnit, state.revisions);
    const localeRevision = revisionForUnit(localeUnit, state.revisions);
    const sharedDraftRevision = sharedUnit?.draft_revision_id
      ? state.revisions.find((revision) => revision.id === sharedUnit.draft_revision_id)
      : undefined;
    const localeDraftRevision = localeUnit?.draft_revision_id
      ? state.revisions.find((revision) => revision.id === localeUnit.draft_revision_id)
      : undefined;
    const shared = parseSharedPayload(
      sharedRevision?.payload,
      state.entity.entity_key,
    );

    return {
      projectId: state.entity.entity_key,
      locale,
      revision: localeDraftRevision?.revision_number ?? null,
      sharedRevision: sharedDraftRevision?.revision_number ?? null,
      sortOrder: state.entity.sort_order,
      shared,
      localized: locale === "und"
        ? {}
        : parseLocalizedPayload(localeRevision?.payload),
    };
  }

  async listProjectDrafts(
    locale: ProjectDraftLocale,
  ): Promise<ProjectDraftListItem[]> {
    const client = this.requireClient();

    try {
      const entities = await fetchAllRows<EntityRow>(
        client
          .from("content_entities")
          .select("id,entity_key,sort_order,archived_at")
          .eq("entity_type", "project")
          .order("sort_order", { ascending: true })
          .order("entity_key", { ascending: true }),
      );
      if (entities.length === 0) return [];

      const projectUnits: UnitRow[] = [];

      for (const entityIds of chunkValues(entities.map((entity) => entity.id))) {
        const batchUnits = await fetchAllRows<UnitRow>(
          client
            .from("publication_units")
            .select("id,entity_id,locale_code,draft_revision_id,published_revision_id")
            .in("entity_id", entityIds)
            .in("locale_code", ["und", "en", "fa", "ar"]),
        );
        projectUnits.push(...batchUnits);
      }
      const revisionIds = [...new Set(projectUnits.flatMap((unit) => [
        unit.draft_revision_id,
        unit.published_revision_id,
      ]).filter((id): id is string => typeof id === "string"))];

      const revisions: RevisionRow[] = [];

      for (const ids of chunkValues(revisionIds)) {
        const batchRevisions = await fetchAllRows<RevisionRow>(
          client
            .from("content_revisions")
            .select("id,publication_unit_id,revision_number,payload,created_at")
            .in("id", ids),
        );
        revisions.push(...batchRevisions);
      }

      return entities
        .filter((entity) => entity.archived_at === null)
        .map((entity) => {
          const entityUnits = projectUnits.filter((unit) => unit.entity_id === entity.id);
          const sharedUnit = entityUnits.find((unit) => unit.locale_code === "und");
          const localeUnit = locale === "und"
            ? sharedUnit
            : entityUnits.find((unit) => unit.locale_code === locale);

          const sharedRevision = revisionForUnit(sharedUnit, revisions);
          const localeRevision = revisionForUnit(localeUnit, revisions);
          const sharedDraftRevision = sharedUnit?.draft_revision_id
            ? revisions.find((revision) => revision.id === sharedUnit.draft_revision_id)
            : undefined;
          const localeDraftRevision = localeUnit?.draft_revision_id
            ? revisions.find((revision) => revision.id === localeUnit.draft_revision_id)
            : undefined;
          const shared = parseSharedPayload(
            sharedRevision?.payload,
            entity.entity_key,
          );
          const localized = parseLocalizedPayload(localeRevision?.payload);
          const publishedLocales = entityUnits
            .filter((unit) =>
              unit.locale_code !== "und" && unit.published_revision_id !== null,
            )
            .map((unit) => unit.locale_code as "en" | "fa" | "ar");
          const draftRevisionIds = entityUnits
            .map((unit) => unit.draft_revision_id)
            .filter((id): id is string => typeof id === "string");
          const latestEdit = revisions
            .filter((revision) => draftRevisionIds.includes(revision.id))
            .map((revision) => revision.created_at)
            .filter((value) => typeof value === "string")
            .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;

          const completedFields = [
            shared.name.trim().length > 0,
            Boolean(shared.image?.trim()),
            Boolean(localized.category?.trim()),
            Boolean(localized.sector?.trim()),
            Boolean(localized.imageAlt?.trim()),
            ...Array.from({ length: 8 }, (_, index) =>
              Boolean(localized.caseContent?.[index]?.trim()),
            ),
          ];
          const completionPercentage = Math.round(
            completedFields.filter(Boolean).length / completedFields.length * 100,
          );

          return {
            projectId: entity.entity_key,
            name: shared.name,
            device: shared.device,
            sortOrder: entity.sort_order,
            revision: localeDraftRevision?.revision_number ?? null,
            sharedRevision: sharedDraftRevision?.revision_number ?? null,
            hasDraft: Boolean(localeUnit?.draft_revision_id),
            category: localized.category?.trim() || null,
            isPublished: publishedLocales.length > 0,
            publishedLocales,
            lastEditedAt: latestEdit,
            completionPercentage,
          };
        });
    } catch (cause) {
      throw mapProjectDraftPersistenceError(cause, "read");
    }
  }

  async getProjectDraft(
    projectId: string,
    locale: ProjectDraftLocale,
  ): Promise<ProjectDraft | null> {
    const state = await this.loadState(projectId, locale);
    return state ? this.toDraft(state, locale) : null;
  }

  async createProject(input: CreateProjectDraftInput): Promise<ProjectDraft> {
    const client = this.requireClient();

    try {
      const { error } = await client.rpc("create_project_draft", {
        p_project_key: input.projectId,
        p_initial_locale: input.initialLocale,
        p_sort_order: input.sortOrder ?? 0,
        p_shared_payload: input.shared,
        p_localized_payload: input.localized ?? {},
      });

      if (error) throw error;

      const created = await this.getProjectDraft(input.projectId, input.initialLocale);
      if (!created) {
        throw new ProjectDraftError(
          "INVALID_RESPONSE",
          "The project was created but could not be read back.",
        );
      }

      return created;
    } catch (cause) {
      if (cause instanceof ProjectDraftError) throw cause;
      throw mapProjectDraftPersistenceError(cause, "create");
    }
  }

  async saveProjectDraft(input: SaveProjectDraftInput): Promise<ProjectDraft> {
    const client = this.requireClient();

    try {
      const isShared = input.locale === "und";
      const { error } = await client.rpc("save_project_draft", {
        p_project_key: input.projectId,
        p_locale: input.locale,
        p_expected_revision: input.expectedRevision,
        p_payload: isShared ? input.shared : input.localized,
        p_sort_order: isShared ? input.sortOrder ?? null : null,
      });

      if (error) throw error;

      const saved = await this.getProjectDraft(input.projectId, input.locale);
      if (!saved) {
        throw new ProjectDraftError(
          "INVALID_RESPONSE",
          "The project draft was saved but could not be read back.",
        );
      }

      return saved;
    } catch (cause) {
      if (cause instanceof ProjectDraftError) throw cause;
      throw mapProjectDraftPersistenceError(cause, "save");
    }
  }

  async saveTranslatedProjectDrafts(
    input: SaveTranslatedProjectDraftsInput,
  ): Promise<{ first: ProjectDraft; second: ProjectDraft }> {
    const client = this.requireClient();

    try {
      const { error } = await client.rpc("save_translated_project_drafts", {
        p_project_key: input.projectId,
        p_source_locale: input.sourceLocale,
        p_first_target_locale: input.firstTarget.locale,
        p_first_expected_revision: input.firstTarget.expectedRevision,
        p_first_payload: input.firstTarget.localized,
        p_second_target_locale: input.secondTarget.locale,
        p_second_expected_revision: input.secondTarget.expectedRevision,
        p_second_payload: input.secondTarget.localized,
      });

      if (error) throw error;

      const [first, second] = await Promise.all([
        this.getProjectDraft(input.projectId, input.firstTarget.locale),
        this.getProjectDraft(input.projectId, input.secondTarget.locale),
      ]);

      if (!first || !second) {
        throw new ProjectDraftError(
          "INVALID_RESPONSE",
          "Translated drafts were saved but could not be read back.",
        );
      }

      return { first, second };
    } catch (cause) {
      if (cause instanceof ProjectDraftError) throw cause;
      throw mapProjectDraftPersistenceError(cause, "save");
    }
  }

  async archiveProject(projectId: string): Promise<void> {
    const client = this.requireClient();

    try {
      const { error } = await client.rpc("archive_project", {
        p_project_key: projectId,
      });

      if (error) throw error;
    } catch (cause) {
      if (cause instanceof ProjectDraftError) throw cause;
      throw mapProjectDraftPersistenceError(cause, "archive");
    }
  }
}
