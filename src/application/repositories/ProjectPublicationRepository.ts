export interface ProjectPublicationRepository {
  setProjectPublication(projectId: string, isPublished: boolean): Promise<void>;
}
