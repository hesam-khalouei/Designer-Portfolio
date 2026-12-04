import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProjectPublicationRepository } from "../../application/repositories/ProjectPublicationRepository";
import { ProjectDraftError } from "../../application/errors/ProjectDraftError";
import { mapProjectDraftPersistenceError } from "./supabase-project-draft-errors";

export class SupabaseProjectPublicationRepository implements ProjectPublicationRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  async setProjectPublication(projectId: string, isPublished: boolean): Promise<void> {
    if (!this.client) {
      throw new ProjectDraftError(
        "PERSISTENCE_UNAVAILABLE",
        "Supabase is not configured.",
      );
    }

    try {
      const { error } = await this.client.rpc("set_project_publication", {
        p_project_key: projectId,
        p_is_published: isPublished,
      });

      if (error) throw error;
    } catch (cause) {
      if (cause instanceof ProjectDraftError) throw cause;
      throw mapProjectDraftPersistenceError(cause, "publish");
    }
  }
}
