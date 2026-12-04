import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({
  configFile: "./vite.config.ts",
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true },
});

try {
  const { HybridPortfolioRepository } = await server.ssrLoadModule(
    "/src/infrastructure/repositories/HybridPortfolioRepository.ts",
  );
  const { PortfolioContentDecodeError } = await server.ssrLoadModule(
    "/src/infrastructure/content/supabase/portfolio-content-errors.ts",
  );
  const { staticPortfolioContent } = await server.ssrLoadModule(
    "/src/infrastructure/content/static/portfolio-content.ts",
  );

  const locales = ["en", "fa", "ar", "und"];

  function projectRows(key, options = {}) {
    const rows = locales.map((locale) => ({
      entity_id: `${key}-id`,
      entity_type: "project",
      entity_key: key,
      sort_order: 1,
      locale_code: locale,
      schema_version: 1,
      payload: locale === "und"
        ? { name: key, device: "phone" }
        : {
            category: `Category ${locale}`,
            sector: `Sector ${locale}`,
            ...(options.incomplete && locale === "fa"
              ? { caseContent: { 0: "Overview FA" } }
              : {}),
          },
    }));

    if (options.duplicateLocale) rows.push({ ...rows[0] });
    return rows;
  }

  function fakeClient(data) {
    return {
      from(table) {
        assert.equal(table, "published_portfolio_content");
        return {
          select(columns) {
            assert.equal(
              columns,
              "entity_id,entity_type,entity_key,sort_order,locale_code,schema_version,payload",
            );
            return {
              eq(column, value) {
                assert.equal(column, "entity_type");
                assert.equal(value, "project");
                return Promise.resolve({ data, error: null });
              },
            };
          },
        };
      },
    };
  }

  const healthyRows = projectRows("healthy-new");
  const incompleteRows = projectRows("incomplete-new", { incomplete: true });
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);

  try {
    const repository = new HybridPortfolioRepository(
      fakeClient([...healthyRows, ...incompleteRows]),
    );
    const content = await repository.getPortfolioContent();

    assert(content.projects.some((project) => project.id === "healthy-new"));
    assert(!content.projects.some((project) => project.id === "incomplete-new"));
    assert(
      content.projects.some((project) => project.id === "ewano"),
      "Static project fallback should remain available.",
    );
    assert.equal(warnings.length, 1);
    assert.match(warnings[0][0], /incomplete-new/);
  } finally {
    console.warn = originalWarn;
  }

  console.log("PASS skips one invalid published project");
  console.log("PASS keeps other valid published projects");
  console.log("PASS preserves static fallback projects");

  await assert.rejects(
    () => new HybridPortfolioRepository(
      fakeClient(projectRows("duplicate-new", { duplicateLocale: true })),
    ).getPortfolioContent(),
    (error) =>
      error instanceof PortfolioContentDecodeError &&
      error.code === "DUPLICATE_LOCALE",
  );

  console.log("PASS does not suppress structural decoder errors");

  const fallback = await new HybridPortfolioRepository(null).getPortfolioContent();
  assert.equal(fallback, staticPortfolioContent);

  console.log("PASS returns static content without Supabase");
  console.log("\nAll Hybrid portfolio repository tests passed.");
} finally {
  await server.close();
}
