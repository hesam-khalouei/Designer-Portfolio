import type {
  CreateHomepageHeroDraftInput,
  HomepageHeroDraft,
  SaveHomepageHeroDraftInput,
} from "../../domain/content/entities/HomepageHero";
import type { Lang } from "../../domain/localization/LocalizedText";

export interface HomepageHeroRepository {
  getDraft(locale: Lang | "und"): Promise<HomepageHeroDraft | null>;
  createDraft(input: CreateHomepageHeroDraftInput): Promise<void>;
  saveDraft(input: SaveHomepageHeroDraftInput): Promise<void>;
  setPublication(isPublished: boolean): Promise<void>;
  getPublished(locale: Lang): Promise<HomepageHeroDraft | null>;
}
