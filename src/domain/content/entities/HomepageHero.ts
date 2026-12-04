import type { Lang } from "../../localization/LocalizedText";

export interface HomepageHeroSharedData {
  imageUrl?: string;
}

export interface HomepageHeroLocalizedData {
  headline?: string;
  description?: string;
  primaryCtaLabel?: string;
  primaryCtaLink?: string;
  secondaryCtaLabel?: string;
  secondaryCtaLink?: string;
  location?: string;
  experienceYears?: string;
  scrollLabel?: string;
  fullName?: string;
  position?: string;
  ability?: string;
}

export interface HomepageHeroDraft {
  sectionKey: "hero";
  locale: Lang | "und";
  shared: HomepageHeroSharedData;
  localized: HomepageHeroLocalizedData;
  sharedRevision: number | null;
  revision: number | null;
  isPublished: boolean;
  publishedLocales: Lang[];
}

export interface CreateHomepageHeroDraftInput {
  initialLocale: Lang;
  shared: HomepageHeroSharedData;
  localized: HomepageHeroLocalizedData;
}

export interface SaveHomepageHeroDraftInput {
  locale: Lang | "und";
  expectedRevision: number | null;
  shared?: HomepageHeroSharedData;
  localized?: HomepageHeroLocalizedData;
}
