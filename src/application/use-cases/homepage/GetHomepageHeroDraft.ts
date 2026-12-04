import type { HomepageHeroRepository } from "../../repositories/HomepageHeroRepository";
import type { Lang } from "../../../domain/localization/LocalizedText";

export class GetHomepageHeroDraft {
  constructor(private readonly repository: HomepageHeroRepository) {}

  execute(locale: Lang | "und") {
    return this.repository.getDraft(locale);
  }
}
