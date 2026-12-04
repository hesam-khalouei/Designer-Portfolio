import type { ProjectDraftRepository } from "../../repositories/ProjectDraftRepository";
import type {
  SaveTranslatedProjectDraftsInput,
} from "../../../domain/content/entities/ProjectDraft";

export class SaveTranslatedProjectDrafts {
  constructor(private readonly repository: ProjectDraftRepository) {}

  execute(input: SaveTranslatedProjectDraftsInput) {
    return this.repository.saveTranslatedProjectDrafts(input);
  }
}
