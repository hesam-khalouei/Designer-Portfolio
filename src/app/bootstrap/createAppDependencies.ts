import { GetHomepageHeroDraft } from "../../application/use-cases/homepage/GetHomepageHeroDraft";
import { CreateHomepageHeroDraft } from "../../application/use-cases/homepage/CreateHomepageHeroDraft";
import { SaveHomepageHeroDraft } from "../../application/use-cases/homepage/SaveHomepageHeroDraft";
import { SetHomepageHeroPublication } from "../../application/use-cases/homepage/SetHomepageHeroPublication";
import { GetPublishedHomepageHero } from "../../application/use-cases/homepage/GetPublishedHomepageHero";
import { SupabaseHomepageHeroRepository } from "../../infrastructure/repositories/SupabaseHomepageHeroRepository";
import { SupabaseHomepageHeroTranslator } from "../../infrastructure/services/SupabaseHomepageHeroTranslator";
import { GetPortfolioContent } from "../../application/use-cases/GetPortfolioContent";
import { ListProjectDrafts } from "../../application/use-cases/projects/ListProjectDrafts";
import { GetProjectDraft } from "../../application/use-cases/projects/GetProjectDraft";
import { CreateProject } from "../../application/use-cases/projects/CreateProject";
import { SaveProjectDraft } from "../../application/use-cases/projects/SaveProjectDraft";
import { SaveTranslatedProjectDrafts } from "../../application/use-cases/projects/SaveTranslatedProjectDrafts";
import { ArchiveProject } from "../../application/use-cases/projects/ArchiveProject";
import { PublishProject } from "../../application/use-cases/projects/PublishProject";
import { SupabaseProjectPublicationRepository } from "../../infrastructure/repositories/SupabaseProjectPublicationRepository";
import { SupabaseProjectDraftRepository } from "../../infrastructure/repositories/SupabaseProjectDraftRepository";
import { SupabaseProjectContentTranslator } from "../../infrastructure/services/SupabaseProjectContentTranslator";
import { StaticPortfolioRepository } from "../../infrastructure/repositories/StaticPortfolioRepository";
import { SupabasePortfolioRepository } from "../../infrastructure/repositories/SupabasePortfolioRepository";
import { HybridPortfolioRepository } from "../../infrastructure/repositories/HybridPortfolioRepository";
import { SupabaseAdminAuthRepository } from "../../infrastructure/repositories/SupabaseAdminAuthRepository";
import { SupabaseAdminAuthorizationRepository } from "../../infrastructure/repositories/SupabaseAdminAuthorizationRepository";
import { supabase } from "../../infrastructure/supabase/client";

const portfolioContentSource =
  import.meta.env.VITE_PORTFOLIO_CONTENT_SOURCE?.trim() || "hybrid";

if (!["static", "supabase", "hybrid"].includes(portfolioContentSource)) {
  throw new Error(
    `Unsupported portfolio content source: ${portfolioContentSource}`,
  );
}

export function createAppDependencies() {
  const portfolioRepository =
    portfolioContentSource === "supabase"
      ? new SupabasePortfolioRepository(supabase)
      : portfolioContentSource === "hybrid"
        ? new HybridPortfolioRepository(supabase)
        : new StaticPortfolioRepository();

  const projectDraftRepository = new SupabaseProjectDraftRepository(supabase);
  const projectContentTranslator = new SupabaseProjectContentTranslator(supabase);
  const homepageHeroRepository = new SupabaseHomepageHeroRepository(supabase);
  const homepageHeroTranslator = new SupabaseHomepageHeroTranslator(supabase);


  return {
    projectDrafts: {
      list: new ListProjectDrafts(projectDraftRepository),
      get: new GetProjectDraft(projectDraftRepository),
      create: new CreateProject(projectDraftRepository),
      save: new SaveProjectDraft(projectDraftRepository),
      saveTranslations: new SaveTranslatedProjectDrafts(projectDraftRepository),
      translate: projectContentTranslator,
      archive: new ArchiveProject(projectDraftRepository),
      publish: new PublishProject(new SupabaseProjectPublicationRepository(supabase)),
    },
    homepageHero: {
      get: new GetHomepageHeroDraft(homepageHeroRepository),
      create: new CreateHomepageHeroDraft(homepageHeroRepository),
      save: new SaveHomepageHeroDraft(homepageHeroRepository),
      publish: new SetHomepageHeroPublication(homepageHeroRepository),
      getPublished: new GetPublishedHomepageHero(homepageHeroRepository),
      translate: homepageHeroTranslator,
    },
    getPortfolioContent: new GetPortfolioContent(portfolioRepository),
    adminAuthRepository: new SupabaseAdminAuthRepository(supabase),
    adminAuthorizationRepository: new SupabaseAdminAuthorizationRepository(supabase),
  };
}

export type AppDependencies = ReturnType<typeof createAppDependencies>;
