import type { HomepageHeroRepository } from "../../repositories/HomepageHeroRepository";
import type { CreateHomepageHeroDraftInput } from "../../../domain/content/entities/HomepageHero";

export class CreateHomepageHeroDraft {
  constructor(private readonly repository: HomepageHeroRepository) {}

  execute(input: CreateHomepageHeroDraftInput) {
    return this.repository.createDraft(input);
  }
}
