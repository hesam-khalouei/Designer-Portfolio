import type { HomepageHeroRepository } from "../../repositories/HomepageHeroRepository";

export class SetHomepageHeroPublication {
  constructor(private readonly repository: HomepageHeroRepository) {}

  execute(isPublished: boolean) {
    return this.repository.setPublication(isPublished);
  }
}
