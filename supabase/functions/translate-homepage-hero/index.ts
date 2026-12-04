import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const locales = ["en", "fa", "ar"] as const;
type Locale = (typeof locales)[number];

const fields = [
  "headline",
  "description",
  "primaryCtaLabel",
  "primaryCtaLink",
  "secondaryCtaLabel",
  "secondaryCtaLink",
  "location",
  "experienceYears",
  "scrollLabel",
  "fullName",
  "position",
  "ability",
] as const;

type LocalizedContent = Record<(typeof fields)[number], string>;

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateLocalized(value: unknown): LocalizedContent {
  if (!isRecord(value) || Object.keys(value).length !== fields.length) {
    throw new Error("INVALID_CONTENT");
  }
  if (fields.some((field) => typeof value[field] !== "string")) {
    throw new Error("INVALID_CONTENT");
  }
  return Object.fromEntries(fields.map((field) => [field, value[field]])) as LocalizedContent;
}

function validateTranslation(source: LocalizedContent, translated: unknown): LocalizedContent {
  const result = validateLocalized(translated);

  for (const field of fields) {
    if (source[field] === "" && result[field] !== "") {
      throw new Error("INCOMPLETE_TRANSLATION");
    }
  }

  for (const field of ["primaryCtaLink", "secondaryCtaLink"] as const) {
    if (source[field] !== result[field]) {
      throw new Error("CTA_LINK_CHANGED");
    }
  }

  return result;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return response({ error: "METHOD_NOT_ALLOWED" }, 405);

  try {
    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return response({ error: "UNAUTHORIZED" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY");
    if (!supabaseUrl || !anonKey || !geminiApiKey) {
      return response({ error: "SERVER_CONFIGURATION_ERROR" }, 500);
    }

    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return response({ error: "UNAUTHORIZED" }, 401);

    const { data: admin, error: adminError } = await supabase
      .from("admin_profiles")
      .select("user_id")
      .eq("user_id", userData.user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (adminError || !admin) return response({ error: "ACCESS_DENIED" }, 403);

    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 100_000) {
      return response({ error: "REQUEST_TOO_LARGE" }, 413);
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return response({ error: "INVALID_JSON" }, 400);
    }

    if (!isRecord(body) || !locales.includes(body.sourceLocale as Locale)) {
      return response({ error: "INVALID_REQUEST" }, 400);
    }

    const sourceLocale = body.sourceLocale as Locale;
    const source = validateLocalized(body.localized);
    if (Object.values(source).every((value) => value.trim() === "")) {
      return response({ error: "EMPTY_SOURCE_CONTENT" }, 400);
    }

    const targets = locales.filter((locale) => locale !== sourceLocale);
    const prompt = [
      "You are an expert multilingual website localization translator.",
      `Translate the supplied JSON from ${sourceLocale} into ${targets.join(" and ")}.`,
      "Return only a JSON object with exactly two top-level keys, the target locale codes.",
      "Each translation must contain exactly the same fields as the source, all as strings.",
      "Translate all human-readable text naturally and professionally. Preserve meaning, tone, names and intended context.",
      "Do not translate primaryCtaLink or secondaryCtaLink. Copy both links character-for-character.",
      "Keep empty strings empty. Do not add, remove, summarize or invent content.",
      JSON.stringify({ sourceLocale, targets, source }),
    ].join("\n\n");

    const aiResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": geminiApiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
          systemInstruction: {
            parts: [{ text: "Return only valid JSON. Do not include markdown fences or commentary." }],
          },
        }),
      },
    );

    if (!aiResponse.ok) {
      const providerError = (await aiResponse.text()).replaceAll(geminiApiKey, "[REDACTED]");
      console.error("Gemini translation provider failed", {
        status: aiResponse.status,
        body: providerError.slice(0, 2000),
      });
      return response({ error: "TRANSLATION_PROVIDER_FAILED" }, 502);
    }

    const aiData = await aiResponse.json();
    const content = aiData?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("");

    if (typeof content !== "string" || !content) {
      return response({ error: "INVALID_TRANSLATION_RESPONSE" }, 502);
    }

    const parsed: unknown = JSON.parse(content);
    if (!isRecord(parsed) || Object.keys(parsed).length !== 2) {
      return response({ error: "INVALID_TRANSLATION_RESPONSE" }, 502);
    }

    const translations: Partial<Record<Locale, LocalizedContent>> = {};
    for (const target of targets) {
      translations[target] = validateTranslation(source, parsed[target]);
    }

    return response({ translations });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = [
      "INVALID_CONTENT",
      "INCOMPLETE_TRANSLATION",
      "CTA_LINK_CHANGED",
    ].includes(message) ? 400 : 500;

    return response({ error: status === 400 ? message : "TRANSLATION_FAILED" }, status);
  }
});
