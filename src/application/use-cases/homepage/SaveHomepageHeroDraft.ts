import type { HomepageHeroRepository } from "../../repositories/HomepageHeroRepository";
import type { SaveHomepageHeroDraftInput } from "../../../domain/content/entities/HomepageHero";

export class SaveHomepageHeroDraft {
  constructor(private readonly repository: HomepageHeroRepository) {}

  execute(input: SaveHomepageHeroDraftInput) {
    return this.repository.saveDraft(input);
  }
}
