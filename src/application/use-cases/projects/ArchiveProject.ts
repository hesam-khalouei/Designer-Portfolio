import type { ProjectDraftRepository } from "../../repositories/ProjectDraftRepository";

export class ArchiveProject {
  constructor(private readonly repository: ProjectDraftRepository) {}

  execute(projectId: string): Promise<void> {
    return this.repository.archiveProject(projectId);
  }
}
