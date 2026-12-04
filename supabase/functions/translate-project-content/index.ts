import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const locales = ["en", "fa", "ar"] as const;
type Locale = (typeof locales)[number];

type LocalizedContent = {
  category?: string;
  sector?: string;
  imageAlt?: string;
  caseContent?: Record<string, string>;
  caseMediaAlt?: Record<string, string>;
};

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
  if (!isRecord(value)) throw new Error("INVALID_CONTENT");

  const allowed = new Set([
    "category", "sector", "imageAlt", "caseContent", "caseMediaAlt",
  ]);

  if (Object.keys(value).some((key) => !allowed.has(key))) {
    throw new Error("UNSUPPORTED_CONTENT_FIELD");
  }

  const result: LocalizedContent = {};

  for (const key of ["category", "sector", "imageAlt"] as const) {
    if (value[key] !== undefined) {
      if (typeof value[key] !== "string") throw new Error("INVALID_CONTENT");
      result[key] = value[key];
    }
  }

  for (const key of ["caseContent", "caseMediaAlt"] as const) {
    const field = value[key];
    if (field === undefined) continue;
    if (!isRecord(field)) throw new Error("INVALID_CONTENT");

    const entries = Object.entries(field);
    if (entries.length > 10 || entries.some(([index, text]) =>
      !/^\d+$/.test(index) || Number(index) > 9 || typeof text !== "string"
    )) {
      throw new Error("INVALID_CONTENT");
    }

    result[key] = Object.fromEntries(entries) as Record<string, string>;
  }

  return result;
}

function markupSignature(value: string): string[] {
  return value.match(/<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>/g) ?? [];
}

function validateTranslation(
  source: LocalizedContent,
  translated: unknown,
): LocalizedContent {
  const result = validateLocalized(translated);

  for (const key of ["category", "sector", "imageAlt"] as const) {
    if ((source[key] === undefined) !== (result[key] === undefined)) {
      throw new Error("INCOMPLETE_TRANSLATION");
    }
    if (source[key] === "" && result[key] !== "") {
      throw new Error("INCOMPLETE_TRANSLATION");
    }
  }

  for (const key of ["caseContent", "caseMediaAlt"] as const) {
    const original = source[key] ?? {};
    const output = result[key] ?? {};

    if (
      Object.keys(original).length !== Object.keys(output).length ||
      Object.keys(original).some((index) => !(index in output))
    ) {
      throw new Error("INCOMPLETE_TRANSLATION");
    }

    for (const [index, originalText] of Object.entries(original)) {
      if (originalText === "" && output[index] !== "") {
        throw new Error("INCOMPLETE_TRANSLATION");
      }
    }

    if (key === "caseContent") {
      for (const [index, originalHtml] of Object.entries(original)) {
        if (JSON.stringify(markupSignature(originalHtml)) !==
            JSON.stringify(markupSignature(output[index]))) {
          throw new Error("HTML_STRUCTURE_CHANGED");
        }
      }
    }
  }

  return result;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return response({ error: "METHOD_NOT_ALLOWED" }, 405);
  }

  try {
    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return response({ error: "UNAUTHORIZED" }, 401);
    }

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
    if (userError || !userData.user) {
      return response({ error: "UNAUTHORIZED" }, 401);
    }

    const { data: admin, error: adminError } = await supabase
      .from("admin_profiles")
      .select("user_id")
      .eq("user_id", userData.user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (adminError || !admin) {
      return response({ error: "ACCESS_DENIED" }, 403);
    }

    const contentLength = Number(request.headers.get("Content-Length") ?? "0");
    if (contentLength > 200_000) {
      return response({ error: "REQUEST_TOO_LARGE" }, 413);
    }

    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 200_000) {
      return response({ error: "REQUEST_TOO_LARGE" }, 413);
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return response({ error: "INVALID_JSON" }, 400);
    }

    if (!isRecord(body)) {
      return response({ error: "INVALID_REQUEST" }, 400);
    }

    const sourceLocale = body.sourceLocale as Locale;
    if (!locales.includes(sourceLocale)) {
      return response({ error: "INVALID_SOURCE_LOCALE" }, 400);
    }

    const source = validateLocalized(body.localized);
    const targets = locales.filter((locale) => locale !== sourceLocale);

    if (Object.values(source).every((value) =>
      value === undefined ||
      (typeof value === "string" ? value.trim() === "" : Object.keys(value).length === 0)
    )) {
      return response({ error: "EMPTY_SOURCE_CONTENT" }, 400);
    }

    const prompt = [
      "You are a professional website localization translator.",
      `Translate the supplied JSON content from ${sourceLocale} into ${targets.join(" and ")}.`,
      "Return ONLY a JSON object with exactly these top-level keys: en, fa, ar, excluding the source locale.",
      "Each locale value must have exactly the same fields and numeric keys as the source.",
      "Translate only human-readable text. Do not add, remove, or summarize content.",
      "For caseContent HTML, preserve every tag, attribute, comment, and their exact order.",
      "Translate only visible text between HTML tags. Do not translate URLs, attributes, class names, IDs, or markup.",
      "Keep empty strings empty. Return valid JSON.",
      JSON.stringify({ sourceLocale, source, targets }),
    ].join("\n\n");

    const aiResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": geminiApiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
          systemInstruction: {
            parts: [{
              text: "Return only valid JSON. Follow all localization and HTML preservation constraints exactly.",
            }],
          },
        }),
      },
    );

    if (!aiResponse.ok) {
      return response({ error: "TRANSLATION_PROVIDER_FAILED" }, 502);
    }

    const aiData = await aiResponse.json();
    const content = aiData?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("");
    if (typeof content !== "string" || content.length === 0) {
      return response({ error: "INVALID_TRANSLATION_RESPONSE" }, 502);
    }

    const parsed: unknown = JSON.parse(content);
    if (!isRecord(parsed)) {
      return response({ error: "INVALID_TRANSLATION_RESPONSE" }, 502);
    }

    const translations: Partial<Record<Locale, LocalizedContent>> = {};
    for (const target of targets) {
      translations[target] = validateTranslation(source, parsed[target]);
    }

    if (Object.keys(parsed).length !== 2) {
      return response({ error: "INVALID_TRANSLATION_RESPONSE" }, 502);
    }

    return response({ translations });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message.startsWith("INVALID_") ||
      message === "UNSUPPORTED_CONTENT_FIELD" ||
      message === "INCOMPLETE_TRANSLATION" ||
      message === "HTML_STRUCTURE_CHANGED"
      ? 400
      : 500;

    return response({
      error: status === 400 ? message : "TRANSLATION_FAILED",
    }, status);
  }
});
