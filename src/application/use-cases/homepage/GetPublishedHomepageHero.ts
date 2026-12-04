import type { HomepageHeroRepository } from "../../repositories/HomepageHeroRepository";
import type { Lang } from "../../../domain/localization/LocalizedText";

export class GetPublishedHomepageHero {
  constructor(private readonly repository: HomepageHeroRepository) {}

  execute(locale: Lang) {
    return this.repository.getPublished(locale);
  }
}
