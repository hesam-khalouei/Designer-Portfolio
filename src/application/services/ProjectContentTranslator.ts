import type { Lang } from "../../domain/localization/LocalizedText";
import type { ProjectDraftLocalizedData } from "../../domain/content/entities/ProjectDraft";

export interface ProjectContentTranslator {
  translate(
    sourceLocale: Lang,
    localized: ProjectDraftLocalizedData,
  ): Promise<Partial<Record<Lang, ProjectDraftLocalizedData>>>;
}
