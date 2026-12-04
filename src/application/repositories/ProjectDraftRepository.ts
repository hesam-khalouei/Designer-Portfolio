import type {
  CreateProjectDraftInput,
  ProjectDraft,
  ProjectDraftListItem,
  ProjectDraftLocale,
  SaveProjectDraftInput,
  SaveTranslatedProjectDraftsInput,
} from "../../domain/content/entities/ProjectDraft";

export interface ProjectDraftRepository {
  listProjectDrafts(locale: ProjectDraftLocale): Promise<ProjectDraftListItem[]>;

  getProjectDraft(
    projectId: string,
    locale: ProjectDraftLocale,
  ): Promise<ProjectDraft | null>;

  createProject(input: CreateProjectDraftInput): Promise<ProjectDraft>;

  saveProjectDraft(input: SaveProjectDraftInput): Promise<ProjectDraft>;

  saveTranslatedProjectDrafts(input: SaveTranslatedProjectDraftsInput): Promise<{
    first: ProjectDraft;
    second: ProjectDraft;
  }>;

  archiveProject(projectId: string): Promise<void>;
}
