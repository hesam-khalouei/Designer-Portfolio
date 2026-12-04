import type { ProjectPublicationRepository } from "../../repositories/ProjectPublicationRepository";

export class PublishProject {
  constructor(private readonly repository: ProjectPublicationRepository) {}

  execute(projectId: string, isPublished: boolean): Promise<void> {
    return this.repository.setProjectPublication(projectId, isPublished);
  }
}
