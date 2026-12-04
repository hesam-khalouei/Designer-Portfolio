import { useCallback, useEffect, useState } from "react";
import type { AppDependencies } from "../../app/bootstrap/createAppDependencies";
import type {
  HomepageHeroDraft,
  HomepageHeroLocalizedData,
  HomepageHeroSharedData,
} from "../../domain/content/entities/HomepageHero";
import type { Lang } from "../../domain/localization/LocalizedText";
import { AdminButton } from "../design-system/AdminButton";
import { AdminCard } from "../design-system/AdminCard";
import { AdminImageUpload } from "./components/AdminImageUpload";

type Props = {
  homepageHero: AppDependencies["homepageHero"];
  locale: Lang;
};

const locales: Lang[] = ["en", "fa", "ar"];

const fields: (keyof HomepageHeroLocalizedData)[] = [
  "fullName",
  "position",
  "headline",
  "description",
  "ability",
  "location",
  "experienceYears",
  "primaryCtaLabel",
  "primaryCtaLink",
  "secondaryCtaLabel",
  "secondaryCtaLink",
  "scrollLabel",
];

const emptyLocalized = (): HomepageHeroLocalizedData => ({
  fullName: "",
  position: "",
  headline: "",
  description: "",
  ability: "",
  location: "",
  experienceYears: "",
  primaryCtaLabel: "",
  primaryCtaLink: "",
  secondaryCtaLabel: "",
  secondaryCtaLink: "",
  scrollLabel: "",
});

const labels: Record<Lang, Record<string, string>> = {
  fa: {
    title: "مدیریت Hero صفحه اصلی",
    description: "محتوا را به یک زبان وارد کن، ترجمه‌ها را تولید و سپس ویرایش و منتشر کن.",
    loading: "در حال بارگذاری...",
    source: "زبان مبدأ",
    generate: "تولید ترجمه با Gemini",
    generating: "در حال تولید ترجمه‌ها...",
    save: "ذخیره پیش‌نویس هر سه زبان",
    publish: "انتشار همه زبان‌ها",
    unpublish: "لغو انتشار",
    saved: "پیش‌نویس هر سه زبان ذخیره شد.",
    published: "محتوای هر سه زبان منتشر شد.",
    unpublished: "انتشار لغو شد.",
    error: "عملیات ناموفق بود.",
    translationRequired: "ابتدا ترجمه‌ها را تولید کن؛ سپس امکان انتشار فعال می‌شود.",
    translationDone: "ترجمه‌ها تولید شدند. می‌توانی هر زبان را ویرایش کنی.",
    image: "تصویر مشترک Hero",
    imageUrl: "آپلود تصویر",
    en: "انگلیسی",
    fa: "فارسی",
    ar: "عربی",
    fullName: "نام کامل",
    position: "عنوان شغلی",
    headline: "عنوان اصلی",
    description: "توضیحات",
    ability: "تخصص یا مهارت اصلی",
    location: "کشور و استان / ایالت",
    experienceYears: "سال‌های تجربه",
    primaryCtaLabel: "متن دکمه اصلی",
    primaryCtaLink: "لینک دکمه اصلی",
    secondaryCtaLabel: "متن دکمه دوم",
    secondaryCtaLink: "لینک دکمه دوم",
    scrollLabel: "متن راهنمای اسکرول",
    loadingError: "بارگذاری اطلاعات ناموفق بود.",
    sourceBadge: "زبان مبدأ",
    translationBadge: "ترجمه",
  },
  en: {
    title: "Homepage Hero CMS",
    description: "Enter content in one language, generate translations, edit each locale and publish.",
    loading: "Loading...",
    source: "Source language",
    generate: "Generate with Gemini",
    generating: "Generating translations...",
    save: "Save all three drafts",
    publish: "Publish all languages",
    unpublish: "Unpublish",
    saved: "All language drafts saved.",
    published: "All language versions published.",
    unpublished: "Publication removed.",
    error: "The operation failed.",
    translationRequired: "Generate translations before publishing.",
    translationDone: "Translations generated. You can edit each language below.",
    image: "Shared Hero image",
    imageUrl: "Upload image",
    en: "English",
    fa: "Persian",
    ar: "Arabic",
    fullName: "Full name",
    position: "Position",
    headline: "Main headline",
    description: "Description",
    ability: "Main skill or ability",
    location: "Country and state / province",
    experienceYears: "Years of experience",
    primaryCtaLabel: "Primary button label",
    primaryCtaLink: "Primary button link",
    secondaryCtaLabel: "Secondary button label",
    secondaryCtaLink: "Secondary button link",
    scrollLabel: "Scroll hint",
    loadingError: "Could not load content.",
    sourceBadge: "Source",
    translationBadge: "Translation",
  },
  ar: {
    title: "إدارة القسم الرئيسي",
    description: "أدخل المحتوى بلغة واحدة، وأنشئ الترجمات ثم حررها وانشرها.",
    loading: "جارٍ التحميل...",
    source: "لغة المصدر",
    generate: "إنشاء الترجمات عبر Gemini",
    generating: "جارٍ إنشاء الترجمات...",
    save: "حفظ المسودات باللغات الثلاث",
    publish: "نشر جميع اللغات",
    unpublish: "إلغاء النشر",
    saved: "تم حفظ جميع المسودات.",
    published: "تم نشر جميع اللغات.",
    unpublished: "تم إلغاء النشر.",
    error: "فشلت العملية.",
    translationRequired: "أنشئ الترجمات قبل النشر.",
    translationDone: "تم إنشاء الترجمات. يمكنك تعديل كل لغة.",
    image: "صورة مشتركة",
    imageUrl: "تحميل الصورة",
    en: "الإنجليزية",
    fa: "الفارسية",
    ar: "العربية",
    fullName: "الاسم الكامل",
    position: "المسمى الوظيفي",
    headline: "العنوان الرئيسي",
    description: "الوصف",
    ability: "المهارة الرئيسية",
    location: "الدولة والمحافظة / الولاية",
    experienceYears: "سنوات الخبرة",
    primaryCtaLabel: "نص الزر الرئيسي",
    primaryCtaLink: "رابط الزر الرئيسي",
    secondaryCtaLabel: "نص الزر الثاني",
    secondaryCtaLink: "رابط الزر الثاني",
    scrollLabel: "نص التمرير",
    loadingError: "تعذر تحميل المحتوى.",
    sourceBadge: "المصدر",
    translationBadge: "ترجمة",
  },
};

export function AdminHomepageHeroEditor({ homepageHero, locale }: Props) {
  const t = labels[locale];
  const [sourceLocale, setSourceLocale] = useState<Lang>(locale);
  const [localizedByLocale, setLocalizedByLocale] = useState<Record<Lang, HomepageHeroLocalizedData>>({
    en: emptyLocalized(),
    fa: emptyLocalized(),
    ar: emptyLocalized(),
  });
  const [shared, setShared] = useState<HomepageHeroSharedData>({});
  const [drafts, setDrafts] = useState<Partial<Record<Lang | "und", HomepageHeroDraft>>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [translationFresh, setTranslationFresh] = useState(false);
  const [message, setMessage] = useState("");

  const loadDrafts = useCallback(async () => {
    const results = await Promise.all([
      homepageHero.get.execute("en"),
      homepageHero.get.execute("fa"),
      homepageHero.get.execute("ar"),
      homepageHero.get.execute("und"),
    ]);
    const nextDrafts: Partial<Record<Lang | "und", HomepageHeroDraft>> = {};
    locales.forEach((item, index) => {
      if (results[index]) nextDrafts[item] = results[index]!;
    });
    if (results[3]) nextDrafts.und = results[3]!;

    setDrafts(nextDrafts);
    setLocalizedByLocale({
      en: results[0]?.localized ?? emptyLocalized(),
      fa: results[1]?.localized ?? emptyLocalized(),
      ar: results[2]?.localized ?? emptyLocalized(),
    });
    setShared(results[3]?.shared ?? results[0]?.shared ?? {});
  }, [homepageHero]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadDrafts()
      .catch(() => {
        if (active) setMessage(t.loadingError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [loadDrafts, t.loadingError]);

  function updateField(targetLocale: Lang, field: keyof HomepageHeroLocalizedData, value: string) {
    setLocalizedByLocale((current) => ({
      ...current,
      [targetLocale]: { ...current[targetLocale], [field]: value },
    }));
    if (targetLocale === sourceLocale) setTranslationFresh(false);
  }

  async function generateTranslations() {
    setGenerating(true);
    setMessage("");
    try {
      const source = localizedByLocale[sourceLocale];
      const translations = await homepageHero.translate.translate(sourceLocale, source);
      setLocalizedByLocale((current) => ({
        ...current,
        ...translations,
        [sourceLocale]: source,
      }));
      setTranslationFresh(true);
      setMessage(t.translationDone);
    } catch (error) {
      console.error("Homepage Hero translation failed:", error);
      setMessage(t.error);
    } finally {
      setGenerating(false);
    }
  }

  async function saveAllDrafts() {
    let currentDrafts = await Promise.all([
      homepageHero.get.execute("en"),
      homepageHero.get.execute("fa"),
      homepageHero.get.execute("ar"),
      homepageHero.get.execute("und"),
    ]);

    if (!currentDrafts[0] && !currentDrafts[1] && !currentDrafts[2] && !currentDrafts[3]) {
      await homepageHero.create.execute({
        initialLocale: sourceLocale,
        shared,
        localized: localizedByLocale[sourceLocale],
      });
      currentDrafts = await Promise.all([
        homepageHero.get.execute("en"),
        homepageHero.get.execute("fa"),
        homepageHero.get.execute("ar"),
        homepageHero.get.execute("und"),
      ]);
    }

    for (let index = 0; index < locales.length; index += 1) {
      await homepageHero.save.execute({
        locale: locales[index],
        expectedRevision: currentDrafts[index]?.revision ?? null,
        localized: localizedByLocale[locales[index]],
      });
    }

    await homepageHero.save.execute({
      locale: "und",
      expectedRevision: currentDrafts[3]?.revision ?? null,
      shared,
    });

    await loadDrafts();
  }

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      await saveAllDrafts();
      setMessage(t.saved);
    } catch (error) {
      console.error("Homepage Hero draft save failed:", error);
      setMessage(t.error);
    } finally {
      setSaving(false);
    }
  }

  async function publish(isPublished: boolean) {
    if (isPublished && !translationFresh) {
      setMessage(t.translationRequired);
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      if (isPublished) await saveAllDrafts();
      await homepageHero.publish.execute(isPublished);
      setMessage(isPublished ? t.published : t.unpublished);
      await loadDrafts();
    } catch (error) {
      console.error("Homepage Hero publication failed:", error);
      setMessage(t.error);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p>{t.loading}</p>;

  return (
    <div className="admin-homepage-hero">
      <header className="admin-page-heading">
        <div>
          <h1>{t.title}</h1>
          <p>{t.description}</p>
        </div>
      </header>

      <AdminCard>
        <div className="admin-homepage-hero-fields">
          <label className="admin-field">
            <span className="admin-field-label">{t.source}</span>
            <select
              className="admin-input"
              value={sourceLocale}
              disabled={saving || generating}
              onChange={(event) => {
                setSourceLocale(event.target.value as Lang);
                setTranslationFresh(false);
              }}
            >
              {locales.map((item) => (
                <option key={item} value={item}>{t[item]}</option>
              ))}
            </select>
          </label>

          <div className="admin-homepage-hero-translation-actions">
            <AdminButton onClick={generateTranslations} disabled={saving || generating}>
              {generating ? t.generating : t.generate}
            </AdminButton>
          </div>

          {locales.map((item) => (
            <section className="admin-homepage-hero-locale" key={item} dir={item === "fa" || item === "ar" ? "rtl" : "ltr"}>
              <h2>
                {t[item]}
                <span className="admin-homepage-hero-locale-status">
                  {item === sourceLocale ? t.sourceBadge : t.translationBadge}
                </span>
              </h2>
              <div className="admin-homepage-hero-locale-fields">
                {fields.map((field) => (
                  <label className="admin-field" key={field}>
                    <span className="admin-field-label">{t[field]}</span>
                    {field === "description" ? (
                      <textarea
                        className="admin-input"
                        rows={4}
                        value={localizedByLocale[item][field] ?? ""}
                        disabled={saving || generating}
                        onChange={(event) => updateField(item, field, event.target.value)}
                      />
                    ) : (
                      <input
                        className="admin-input"
                        type="text"
                        value={localizedByLocale[item][field] ?? ""}
                        disabled={saving || generating}
                        onChange={(event) => updateField(item, field, event.target.value)}
                      />
                    )}
                  </label>
                ))}
              </div>
            </section>
          ))}

          <section className="admin-homepage-hero-image">
            <h2>{t.image}</h2>
            <AdminImageUpload
              id="homepage-hero-image"
              label={t.imageUrl}
              value={shared.imageUrl}
              projectId="homepage-hero"
              storagePath="homepage/hero"
              hint={t.imageUrl}
              uploadError={t.error}
              onChange={(imageUrl) => setShared({ imageUrl: imageUrl || undefined })}
            />
          </section>

          <div className="admin-homepage-hero-actions">
            <AdminButton onClick={save} disabled={saving || generating}>
              {t.save}
            </AdminButton>
            <AdminButton onClick={() => publish(true)} disabled={saving || generating || !translationFresh}>
              {t.publish}
            </AdminButton>
            <AdminButton onClick={() => publish(false)} disabled={saving || generating}>
              {t.unpublish}
            </AdminButton>
          </div>
          {message && <p role="status" className="admin-homepage-hero-message">{message}</p>}
        </div>
      </AdminCard>
    </div>
  );
}
