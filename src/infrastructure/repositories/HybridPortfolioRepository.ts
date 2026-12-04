import type { SupabaseClient } from "@supabase/supabase-js";
import type { PortfolioRepository } from "../../application/repositories/PortfolioRepository";
import type { Project } from "../../domain/content/entities/PortfolioContent";
import { staticPortfolioContent } from "../content/static/portfolio-content";
import { decodePortfolioProjects } from "../content/supabase/portfolio-content-decoder";
import { PortfolioContentDecodeError } from "../content/supabase/portfolio-content-errors";
import { SupabasePortfolioRepositoryError } from "./supabase-portfolio-repository-errors";

const PUBLISHED_PROJECT_COLUMNS =
  "entity_id,entity_type,entity_key,sort_order,locale_code,schema_version,payload";

export class HybridPortfolioRepository implements PortfolioRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  async getPortfolioContent() {
    if (!this.client) {
      return staticPortfolioContent;
    }

    let result: { data: unknown; error: unknown | null };

    try {
      result = await this.client
        .from("published_portfolio_content")
        .select(PUBLISHED_PROJECT_COLUMNS)
        .eq("entity_type", "project");
    } catch (cause) {
      throw new SupabasePortfolioRepositoryError(
        "SUPABASE_READ_FAILED",
        "Failed to read published portfolio projects.",
        cause,
      );
    }

    if (result.error) {
      throw new SupabasePortfolioRepositoryError(
        "SUPABASE_READ_FAILED",
        "Failed to read published portfolio projects.",
        result.error,
      );
    }

    if (!Array.isArray(result.data)) {
      throw new SupabasePortfolioRepositoryError(
        "SUPABASE_INVALID_RESPONSE",
        "Supabase returned an invalid published projects response.",
      );
    }

    const rowsByProject = new Map<string, unknown[]>();
    const entityIds = new Map<string, string>();

    for (const row of result.data) {
      if (
        !row ||
        typeof row !== "object" ||
        Array.isArray(row) ||
        typeof (row as Record<string, unknown>).entity_key !== "string" ||
        typeof (row as Record<string, unknown>).entity_id !== "string"
      ) {
        throw new SupabasePortfolioRepositoryError(
          "SUPABASE_INVALID_RESPONSE",
          "Supabase returned an invalid published project row.",
        );
      }

      const record = row as Record<string, unknown>;
      const key = record.entity_key as string;
      const entityId = record.entity_id as string;
      const previousKey = entityIds.get(entityId);

      if (previousKey !== undefined && previousKey !== key) {
        throw new SupabasePortfolioRepositoryError(
          "SUPABASE_INVALID_RESPONSE",
          "A published project entity ID is assigned to multiple projects.",
        );
      }

      entityIds.set(entityId, key);
      const projectRows = rowsByProject.get(key) ?? [];
      projectRows.push(row);
      rowsByProject.set(key, projectRows);
    }

    const publishedProjects: Project[] = [];

    for (const [key, projectRows] of rowsByProject) {
      try {
        publishedProjects.push(...decodePortfolioProjects(projectRows));
      } catch (error) {
        if (
          error instanceof PortfolioContentDecodeError &&
          error.entityKey === key &&
          error.code === "INVALID_PAYLOAD"
        ) {
          console.warn(
            `[Portfolio] Published project "${key}" was skipped because its content is invalid.`,
            error,
          );
          continue;
        }

        throw error;
      }
    }

    if (publishedProjects.length === 0) {
      return staticPortfolioContent;
    }

    const publishedById = new Map(
      publishedProjects.map((project) => [project.id, project]),
    );
    const staticIds = new Set(staticPortfolioContent.projects.map((p) => p.id));

    const projects: Project[] = [
      ...staticPortfolioContent.projects.map(
        (project) => publishedById.get(project.id) ?? project,
      ),
      ...publishedProjects.filter((project) => !staticIds.has(project.id)),
    ];

    return {
      ...staticPortfolioContent,
      projects,
    };
  }
}
