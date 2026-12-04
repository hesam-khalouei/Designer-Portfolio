import { useCallback, useEffect, useState } from "react";
import type { AppDependencies } from "../../app/bootstrap/createAppDependencies";
import type {
  ProjectDraftSharedData,
  ProjectDraftLocalizedData,
} from "../../domain/content/entities/ProjectDraft";
import type { DeviceType, Project } from "../../domain/content/entities/PortfolioContent";
import type { Lang } from "../../domain/localization/LocalizedText";
import { ProjectDraftError } from "../../application/errors/ProjectDraftError";
import { AdminButton } from "../design-system/AdminButton";
import { AdminCard } from "../design-system/AdminCard";
import { AdminInput } from "../design-system/AdminInput";
import { AdminImageUpload } from "./components/AdminImageUpload";
import { AdminRichTextEditor } from "./components/AdminRichTextEditor";

type Props = {
  projectId: string;
  projectDrafts: Pick<AppDependencies["projectDrafts"], "get" | "save" | "saveTranslations" | "translate">;
  getPortfolioContent: AppDependencies["getPortfolioContent"];
  locale: Lang;
  onBack: () => void;
};

const devices: DeviceType[] = [
  "phone",
  "laptop",
  "tablet",
  "browser",
  "monitor",
  "multi",
];

const contentLocales: Lang[] = ["en", "fa", "ar"];

function projectSharedFallback(project: Project): ProjectDraftSharedData {
  const caseMedia = Object.fromEntries(
    Object.entries(project.caseMedia ?? {}).map(([index, visual]) => [
      index,
      {
        ...(visual.image ? { image: visual.image } : {}),
        ...(visual.secondaryImage ? { secondaryImage: visual.secondaryImage } : {}),
        ...(visual.device ? { device: visual.device } : {}),
      },
    ]),
  );

  return {
    name: project.name,
    device: project.device,
    ...(project.image ? { image: project.image } : {}),
    ...(project.secondaryImage ? { secondaryImage: project.secondaryImage } : {}),
    ...(Object.keys(caseMedia).length ? { caseMedia } : {}),
  };
}

function projectLocalizedFallback(
  project: Project,
  locale: Lang,
): ProjectDraftLocalizedData {
  const localeIndex = contentLocales.indexOf(locale);
  const caseContent = Object.fromEntries(
    Object.entries(project.caseContent ?? {}).flatMap(([index, value]) => {
      const content = value?.[localeIndex];
      return content ? [[index, content]] : [];
    }),
  );
  const caseMediaAlt = Object.fromEntries(
    Object.entries(project.caseMedia ?? {}).flatMap(([index, visual]) => {
      const alt = visual.imageAlt?.[localeIndex];
      return alt ? [[index, alt]] : [];
    }),
  );

  return {
    category: project.category[localeIndex],
    sector: project.sector[localeIndex],
    ...(project.imageAlt?.[localeIndex]
      ? { imageAlt: project.imageAlt[localeIndex] }
      : {}),
    ...(Object.keys(caseContent).length ? { caseContent } : {}),
    ...(Object.keys(caseMediaAlt).length ? { caseMediaAlt } : {}),
  };
}

const sections: Record<Lang, string[]> = {
  en: [
    "Project overview",
    "Product context",
    "My role",
    "The challenge",
    "Research & discovery",
    "User journey & workflow",
    "Design exploration",
    "Final product experience",
    "Key design decisions",
    "Results & impact",
  ],
  fa: [
    "مرور پروژه",
    "زمینه محصول",
    "نقش من",
    "چالش",
    "پژوهش و کشف",
    "سفر کاربر و گردش کار",
    "کاوش طراحی",
    "تجربه نهایی محصول",
    "تصمیمات کلیدی طراحی",
    "نتایج و تأثیر",
  ],
  ar: [
    "نظرة عامة على المشروع",
    "سياق المنتج",
    "دوري",
    "التحدي",
    "البحث والاستكشاف",
    "رحلة المستخدم وسير العمل",
    "استكشاف التصميم",
    "تجربة المنتج النهائية",
    "قرارات التصميم الرئيسية",
    "النتائج والأثر",
  ],
};

const labels: Record<Lang, Record<string, string>> = {
  en: {
    title: "Project editor",
    back: "Back to projects",
    shared: "Shared project information",
    translation: "Localized content",
    name: "Project name",
    device: "Main device",
    image: "Main image URL",
    secondaryImage: "Secondary image URL",
    imageAlt: "Main image alternative text",
    contentLanguage: "Content language",
    category: "Category",
    sector: "Sector",
    saveShared: "Save project information",
    saveLocalized: "Save translation",
    translateAll: "Translate into the other two languages",
    translating: "Translating...",
    translationSuccess: "Both translations were saved as drafts. Review them before publishing.",
    translationError: "Automatic translation failed. Check the source content and translation service.",
    loading: "Loading project...",
    loadError: "Could not load project.",
    saveSuccess: "Changes saved successfully.",
    saveError: "Could not save changes.",
    conflict: "This project changed elsewhere. Reload before saving.",
    reload: "Reload project",
    unsaved: "You have unsaved changes. Discard them and switch language?",
    sectionContent: "Section content",
    sectionImage: "Section image URL",
    sectionSecondaryImage: "Section secondary image URL",
    sectionImageAlt: "Section image alternative text",
    sectionDevice: "Section device",
    visualHint: "This section supports dedicated media.",
    noImage: "Leave empty if this section has no dedicated image.",
    sharedDirty: "Save shared information before leaving this project.",
    sharedDraftRequired: "Save shared project information before translating.",
    uploadHint: "Choose JPG, PNG, WebP or AVIF (max 10 MB).",
    uploadError: "Upload failed. Check the file format, size and admin permissions.",
  },
  fa: {
    title: "ویرایش پروژه",
    back: "بازگشت به فهرست پروژه‌ها",
    shared: "اطلاعات مشترک پروژه",
    translation: "محتوای ترجمه‌شده",
    name: "نام پروژه",
    device: "دستگاه اصلی",
    image: "آدرس تصویر اصلی",
    secondaryImage: "آدرس تصویر دوم",
    imageAlt: "متن جایگزین تصویر اصلی",
    contentLanguage: "زبان محتوا",
    category: "دسته‌بندی",
    sector: "حوزه فعالیت",
    saveShared: "ذخیره اطلاعات پروژه",
    saveLocalized: "ذخیره ترجمه",
    translateAll: "ترجمه خودکار به دو زبان دیگر",
    translating: "در حال ترجمه...",
    translationSuccess: "ترجمه هر دو زبان به‌صورت پیش‌نویس ذخیره شد. پیش از انتشار آن‌ها را بازبینی کن.",
    translationError: "ترجمه خودکار ناموفق بود. محتوا و سرویس ترجمه را بررسی کن.",
    loading: "در حال بارگذاری پروژه...",
    loadError: "بارگذاری پروژه ناموفق بود.",
    saveSuccess: "تغییرات با موفقیت ذخیره شد.",
    saveError: "ذخیره تغییرات ناموفق بود.",
    conflict: "این پروژه در جای دیگری تغییر کرده است. ابتدا اطلاعات را دوباره بارگذاری کن.",
    reload: "بارگذاری مجدد پروژه",
    unsaved: "تغییرات ذخیره‌نشده داری. از آن‌ها صرف‌نظر می‌کنی و زبان را تغییر می‌دهی؟",
    sectionContent: "محتوای بخش",
    sectionImage: "آدرس تصویر بخش",
    sectionSecondaryImage: "آدرس تصویر دوم بخش",
    sectionImageAlt: "متن جایگزین تصویر بخش",
    sectionDevice: "دستگاه بخش",
    visualHint: "این بخش از رسانه اختصاصی پشتیبانی می‌کند.",
    noImage: "اگر این بخش تصویر اختصاصی ندارد، فیلد را خالی بگذار.",
    sharedDirty: "پیش از خروج از این پروژه، اطلاعات مشترک را ذخیره کن.",
    sharedDraftRequired: "پیش از ترجمه، اطلاعات مشترک پروژه را ذخیره کن.",
    uploadHint: "فرمت JPG، PNG، WebP یا AVIF با حداکثر حجم ۱۰ مگابایت انتخاب کن.",
    uploadError: "آپلود ناموفق بود. فرمت، حجم فایل و دسترسی مدیر را بررسی کن.",
  },
  ar: {
    title: "تعديل المشروع",
    back: "العودة إلى المشاريع",
    shared: "معلومات المشروع المشتركة",
    translation: "المحتوى المترجم",
    name: "اسم المشروع",
    device: "الجهاز الرئيسي",
    image: "رابط الصورة الرئيسية",
    secondaryImage: "رابط الصورة الثانية",
    imageAlt: "النص البديل للصورة الرئيسية",
    contentLanguage: "لغة المحتوى",
    category: "الفئة",
    sector: "مجال العمل",
    saveShared: "حفظ معلومات المشروع",
    saveLocalized: "حفظ الترجمة",
    translateAll: "ترجمة المحتوى إلى اللغتين الأخريين",
    translating: "جارٍ الترجمة...",
    translationSuccess: "تم حفظ الترجمتين كمسودتين. راجعهما قبل النشر.",
    translationError: "فشلت الترجمة التلقائية. تحقق من المحتوى وخدمة الترجمة.",
    loading: "جارٍ تحميل المشروع...",
    loadError: "تعذر تحميل المشروع.",
    saveError: "تعذر حفظ التغييرات.",
    saveSuccess: "تم حفظ التغييرات بنجاح.",
    conflict: "تم تغيير المشروع في مكان آخر. أعد تحميل البيانات قبل الحفظ.",
    reload: "إعادة تحميل المشروع",
    unsaved: "لديك تغييرات غير محفوظة. هل تريد تجاهلها وتغيير اللغة؟",
    sectionContent: "محتوى القسم",
    sectionImage: "رابط صورة القسم",
    sectionSecondaryImage: "رابط الصورة الثانية للقسم",
    sectionImageAlt: "النص البديل لصورة القسم",
    sectionDevice: "جهاز القسم",
    visualHint: "يدعم هذا القسم وسائط مستقلة.",
    noImage: "اترك الحقل فارغًا إذا لم يكن للقسم صورة مستقلة.",
    sharedDirty: "احفظ المعلومات المشتركة قبل مغادرة هذا المشروع.",
    sharedDraftRequired: "احفظ معلومات المشروع المشتركة قبل بدء الترجمة.",
    uploadHint: "اختر JPG أو PNG أو WebP أو AVIF (بحد أقصى 10 ميغابايت).",
    uploadError: "فشل الرفع. تحقق من تنسيق الملف وحجمه وصلاحيات المدير.",
  },
};

const deviceLabels: Record<DeviceType, string> = {
  phone: "Phone",
  laptop: "Laptop",
  tablet: "Tablet",
  browser: "Browser",
  monitor: "Monitor",
  multi: "Multiple devices",
};

export function AdminProjectEditor({
  projectId,
  projectDrafts,
  getPortfolioContent,
  locale,
  onBack,
}: Props) {
  const t = labels[locale];

  const [contentLocale, setContentLocale] = useState<Lang>(locale);
  const [initialLocaleResolved, setInitialLocaleResolved] = useState(false);

  const [shared, setShared] = useState<ProjectDraftSharedData | null>(null);
  const [localized, setLocalized] = useState<ProjectDraftLocalizedData>({});
  const [sortOrder, setSortOrder] = useState(0);

  const [sharedRevision, setSharedRevision] = useState<number | null>(null);
  const [localeRevision, setLocaleRevision] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [savingShared, setSavingShared] = useState(false);
  const [savingLocalized, setSavingLocalized] = useState(false);
  const [translating, setTranslating] = useState(false);

  const [sharedDirty, setSharedDirty] = useState(false);
  const [localizedDirty, setLocalizedDirty] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadProject = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const [publicContent, sharedDraft] = await Promise.all([
        getPortfolioContent.execute().catch(() => null),
        projectDrafts.get.execute(projectId, "und"),
      ]);

      if (!sharedDraft) {
        throw new Error("Project is not registered in the CMS.");
      }

      const publicProject = publicContent?.projects.find(
        (project) => project.id === projectId,
      );

      const fallbackShared = publicProject
        ? projectSharedFallback(publicProject)
        : null;

      let languageDraft = await projectDrafts.get.execute(
        projectId,
        contentLocale,
      );

      if (
        !initialLocaleResolved &&
        (!languageDraft || languageDraft.revision === null)
      ) {
        for (const candidate of ["en", "fa", "ar"] as const) {
          if (candidate === contentLocale) continue;

          const candidateDraft = await projectDrafts.get.execute(
            projectId,
            candidate,
          );

          if (candidateDraft && candidateDraft.revision !== null) {
            languageDraft = candidateDraft;
            setContentLocale(candidate);
            break;
          }
        }
      }

      setInitialLocaleResolved(true);

      const hasSharedDraft = sharedDraft.sharedRevision !== null;
      const hasLocalizedDraft = Boolean(
        languageDraft && languageDraft.revision !== null,
      );

      setShared(
        hasSharedDraft || !fallbackShared
          ? sharedDraft.shared
          : fallbackShared,
      );
      setSharedRevision(sharedDraft.revision);
      setSortOrder(sharedDraft.sortOrder);

      setLocalized(
        hasLocalizedDraft || !publicProject
          ? languageDraft?.localized ?? {}
          : projectLocalizedFallback(publicProject, contentLocale),
      );
      setLocaleRevision(languageDraft?.revision ?? null);

      setSharedDirty(false);
      setLocalizedDirty(false);
    } catch {
      setError(t.loadError);
    } finally {
      setLoading(false);
    }
  }, [
    projectDrafts,
    getPortfolioContent,
    projectId,
    contentLocale,
    initialLocaleResolved,
    t.loadError,
  ]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  function updateShared<K extends keyof ProjectDraftSharedData>(
    key: K,
    value: ProjectDraftSharedData[K],
  ) {
    setShared((current) =>
      current ? { ...current, [key]: value } : current,
    );
    setSharedDirty(true);
  }

  function updateLocalized<K extends keyof ProjectDraftLocalizedData>(
    key: K,
    value: ProjectDraftLocalizedData[K],
  ) {
    setLocalized((current) => ({ ...current, [key]: value }));
    setLocalizedDirty(true);
  }

  function updateCaseContent(index: number, value: string) {
    const next = { ...localized.caseContent };

    if (value.length === 0) {
      delete next[index];
    } else {
      next[index] = value;
    }

    updateLocalized("caseContent", next);
  }

  function updateCaseMedia(
    index: number,
    key: "image" | "secondaryImage" | "device",
    value: string,
  ) {
    const currentMedia = shared?.caseMedia?.[index] ?? {};

    const nextValue =
      key === "device"
        ? value
          ? { ...currentMedia, device: value as DeviceType }
          : { ...currentMedia, device: undefined }
        : value
          ? { ...currentMedia, [key]: value }
          : { ...currentMedia, [key]: undefined };

    const nextMedia = { ...shared?.caseMedia, [index]: nextValue };

    updateShared("caseMedia", nextMedia);
  }

  function updateCaseMediaAlt(index: number, value: string) {
    updateLocalized("caseMediaAlt", {
      ...localized.caseMediaAlt,
      [index]: value,
    });
  }

  function changeContentLocale(nextLocale: Lang) {
    if (nextLocale === contentLocale) return;

    if (sharedDirty) {
      setNotice(t.sharedDirty);
      return;
    }

    if (localizedDirty && !window.confirm(t.unsaved)) {
      return;
    }

    setLocalizedDirty(false);
    setContentLocale(nextLocale);
  }

  async function saveShared() {
    if (!shared || savingShared) return;

    setSavingShared(true);
    setError("");
    setNotice("");

    try {
      const saved = await projectDrafts.save.execute({
        projectId,
        locale: "und",
        expectedRevision: sharedRevision,
        shared,
        sortOrder,
      });

      setShared(saved.shared);
      setSharedRevision(saved.revision);
      setSortOrder(saved.sortOrder);
      setSharedDirty(false);
      setNotice(t.saveSuccess);
    } catch (cause) {
      setError(
        cause instanceof ProjectDraftError &&
          cause.code === "REVISION_CONFLICT"
          ? t.conflict
          : t.saveError,
      );
    } finally {
      setSavingShared(false);
    }
  }

  async function saveLocalized() {
    if (savingLocalized || !localizedDirty) return;

    setSavingLocalized(true);
    setError("");
    setNotice("");

    try {
      const saved = await projectDrafts.save.execute({
        projectId,
        locale: contentLocale,
        expectedRevision: localeRevision,
        localized,
      });

      setLocalized(saved.localized);
      setLocaleRevision(saved.revision);
      setLocalizedDirty(false);
      setNotice(t.saveSuccess);
    } catch (cause) {
      setError(
        cause instanceof ProjectDraftError &&
          cause.code === "REVISION_CONFLICT"
          ? t.conflict
          : t.saveError,
      );
    } finally {
      setSavingLocalized(false);
    }
  }

  async function translateAll() {
    if (translating || savingLocalized || savingShared) return;

    if (sharedDirty || sharedRevision === null) {
      setError("");
      setNotice(t.sharedDraftRequired);
      return;
    }

    setTranslating(true);
    setError("");
    setNotice("");

    try {
      let sourceLocalized = localized;
      let sourceRevision = localeRevision;

      if (localizedDirty) {
        const savedSource = await projectDrafts.save.execute({
          projectId,
          locale: contentLocale,
          expectedRevision: localeRevision,
          localized,
        });

        sourceLocalized = savedSource.localized;
        sourceRevision = savedSource.revision;
        setLocalized(savedSource.localized);
        setLocaleRevision(savedSource.revision);
        setLocalizedDirty(false);
      }

      if (sourceRevision === null) {
        throw new ProjectDraftError(
          "INVALID_INPUT",
          "Save the source language draft before translating.",
        );
      }

      const translated = await projectDrafts.translate.translate(
        contentLocale,
        sourceLocalized,
      );

      const targetLocales = contentLocales.filter(
        (target) => target !== contentLocale,
      );

      const [firstCurrent, secondCurrent] = await Promise.all([
        projectDrafts.get.execute(projectId, targetLocales[0]),
        projectDrafts.get.execute(projectId, targetLocales[1]),
      ]);

      const firstTranslation = translated[targetLocales[0]];
      const secondTranslation = translated[targetLocales[1]];

      if (!firstTranslation || !secondTranslation) {
        throw new ProjectDraftError(
          "INVALID_RESPONSE",
          "The translation service did not return both target languages.",
        );
      }

      await projectDrafts.saveTranslations.execute({
        projectId,
        sourceLocale: contentLocale,
        firstTarget: {
          locale: targetLocales[0],
          expectedRevision: firstCurrent?.revision ?? null,
          localized: firstTranslation,
        },
        secondTarget: {
          locale: targetLocales[1],
          expectedRevision: secondCurrent?.revision ?? null,
          localized: secondTranslation,
        },
      });

      setNotice(t.translationSuccess);
    } catch (cause) {
      if (
        cause instanceof ProjectDraftError &&
        cause.code === "REVISION_CONFLICT"
      ) {
        setError(t.conflict);
      } else if (
        cause instanceof ProjectDraftError &&
        cause.code === "INVALID_INPUT"
      ) {
        setError(
          locale === "fa"
            ? "ابتدا پیش‌نویس زبان مبدأ را ذخیره کن."
            : locale === "ar"
              ? "احفظ مسودة اللغة المصدر أولاً."
              : "Save the source language draft first.",
        );
      } else if (cause instanceof ProjectDraftError) {
        setError(`${t.translationError} (${cause.message})`);
      } else {
        setError(t.translationError);
      }
    } finally {
      setTranslating(false);
    }
  }

  function handleBack() {
    if ((sharedDirty || localizedDirty) && !window.confirm(t.unsaved)) return;
    onBack();
  }

  function reloadWithConfirmation() {
    if (
      (localizedDirty || sharedDirty) &&
      !window.confirm(t.unsaved)
    ) {
      return;
    }

    setSharedDirty(false);
    setLocalizedDirty(false);
    void loadProject();
  }

  return (
    <section className="admin-project-editor">
      <header className="admin-project-editor-header">
        <div>
          <span className="admin-project-editor-eyebrow">{t.title}</span>
          <h1>{shared?.name || projectId}</h1>
          <p>{projectId}</p>
        </div>
        <AdminButton variant="secondary" onClick={handleBack}>
          <span aria-hidden="true">←</span>
          {t.back}
        </AdminButton>
      </header>

      {loading && (
        <AdminCard>
          <p>{t.loading}</p>
        </AdminCard>
      )}

      {!loading && error && !shared && (
        <AdminCard role="alert">
          <p>{error}</p>
          <AdminButton
            variant="secondary"
            onClick={reloadWithConfirmation}
          >
            {t.reload}
          </AdminButton>
        </AdminCard>
      )}

      {!loading && shared && (
        <>
          <AdminCard className="admin-editor-card">
            <h4>{t.shared}</h4>

            <AdminInput
              id={`project-name-${projectId}`}
              label={t.name}
              value={shared.name}
              onChange={(event) =>
                updateShared("name", event.target.value)
              }
            />

            <div className="admin-field">
              <label
                className="admin-field-label"
                htmlFor={`project-device-${projectId}`}
              >
                {t.device}
              </label>
              <select
                id={`project-device-${projectId}`}
                className="admin-input"
                value={shared.device}
                onChange={(event) =>
                  updateShared(
                    "device",
                    event.target.value as DeviceType,
                  )
                }
              >
                {devices.map((device) => (
                  <option key={device} value={device}>
                    {deviceLabels[device]}
                  </option>
                ))}
              </select>
            </div>

            <AdminImageUpload
              id={`project-image-${projectId}`}
              label={t.image}
              value={shared.image}
              projectId={projectId}
              hint={t.uploadHint}
              uploadError={t.uploadError}
              onChange={(value) => updateShared("image", value)}
            />

            <AdminImageUpload
              id={`project-secondary-image-${projectId}`}
              label={t.secondaryImage}
              value={shared.secondaryImage}
              projectId={projectId}
              hint={t.uploadHint}
              uploadError={t.uploadError}
              onChange={(value) => updateShared("secondaryImage", value)}
            />

            <AdminButton
              onClick={saveShared}
              disabled={savingShared || !sharedDirty}
            >
              {savingShared ? "..." : t.saveShared}
            </AdminButton>
          </AdminCard>

          <AdminCard className="admin-editor-card">
            <h4>{t.translation}</h4>

            <div className="admin-field">
              <label
                className="admin-field-label"
                htmlFor={`project-content-language-${projectId}`}
              >
                {t.contentLanguage}
              </label>
              <select
                id={`project-content-language-${projectId}`}
                className="admin-input"
                value={contentLocale}
                onChange={(event) =>
                  changeContentLocale(event.target.value as Lang)
                }
              >
                <option value="en">English</option>
                <option value="fa">فارسی</option>
                <option value="ar">العربية</option>
              </select>
            </div>

            <AdminInput
              id={`project-category-${projectId}`}
              label={t.category}
              value={localized.category ?? ""}
              onChange={(event) =>
                updateLocalized("category", event.target.value)
              }
            />

            <AdminInput
              id={`project-sector-${projectId}`}
              label={t.sector}
              value={localized.sector ?? ""}
              onChange={(event) =>
                updateLocalized("sector", event.target.value)
              }
            />

            <AdminInput
              id={`project-image-alt-${projectId}`}
              label={t.imageAlt}
              value={localized.imageAlt ?? ""}
              onChange={(event) =>
                updateLocalized("imageAlt", event.target.value)
              }
            />

            <AdminButton
              onClick={saveLocalized}
              disabled={savingLocalized || !localizedDirty}
            >
              {savingLocalized ? "..." : t.saveLocalized}
            </AdminButton>
            <AdminButton
              variant="secondary"
              onClick={translateAll}
              disabled={translating || savingLocalized || savingShared || sharedDirty}
            >
              {translating ? t.translating : t.translateAll}
            </AdminButton>
          </AdminCard>

          <AdminCard className="admin-editor-card">
            <h4>{t.translation} — Case Study</h4>

            {sections[contentLocale].map((section, index) => {
              const hasMedia = true;
              const media = shared.caseMedia?.[index];

              return (
                <AdminCard
                  className="admin-case-editor-section"
                  key={index}
                >
                  <h4>
                    {String(index + 1).padStart(2, "0")} — {section}
                  </h4>

                  <AdminRichTextEditor
                    id={`project-case-content-${projectId}-${index}`}
                    label={t.sectionContent}
                    value={localized.caseContent?.[index] ?? ""}
                    onChange={(value) => updateCaseContent(index, value)}
                  />

                  {hasMedia && (
                    <div className="admin-case-media-fields">
                      <p>{t.visualHint}</p>

                      <AdminImageUpload
                        id={`project-case-image-${projectId}-${index}`}
                        label={t.sectionImage}
                        value={media?.image}
                        projectId={`${projectId}-section-${index}`}
                        hint={t.uploadHint}
                        uploadError={t.uploadError}
                        onChange={(value) =>
                          updateCaseMedia(index, "image", value)
                        }
                      />

                      <AdminImageUpload
                        id={`project-case-secondary-image-${projectId}-${index}`}
                        label={t.sectionSecondaryImage}
                        value={media?.secondaryImage}
                        projectId={`${projectId}-section-${index}`}
                        hint={t.uploadHint}
                        uploadError={t.uploadError}
                        onChange={(value) =>
                          updateCaseMedia(index, "secondaryImage", value)
                        }
                      />

                      <AdminInput
                        id={`project-case-image-alt-${projectId}-${index}`}
                        label={t.sectionImageAlt}
                        value={
                          localized.caseMediaAlt?.[index] ?? ""
                        }
                        onChange={(event) =>
                          updateCaseMediaAlt(
                            index,
                            event.target.value,
                          )
                        }
                      />

                      <div className="admin-field">
                        <label
                          className="admin-field-label"
                          htmlFor={`project-case-device-${projectId}-${index}`}
                        >
                          {t.sectionDevice}
                        </label>
                        <select
                          id={`project-case-device-${projectId}-${index}`}
                          className="admin-input"
                          value={media?.device ?? ""}
                          onChange={(event) =>
                            updateCaseMedia(
                              index,
                              "device",
                              event.target.value,
                            )
                          }
                        >
                          <option value="">—</option>
                          {devices.map((device) => (
                            <option key={device} value={device}>
                              {deviceLabels[device]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </AdminCard>
              );
            })}

            <AdminButton
              onClick={saveLocalized}
              disabled={savingLocalized || !localizedDirty}
            >
              {savingLocalized ? "..." : t.saveLocalized}
            </AdminButton>
          </AdminCard>

          {notice && <p role="status">{notice}</p>}
          {error && <p role="alert">{error}</p>}

          <AdminButton
            variant="secondary"
            onClick={reloadWithConfirmation}
          >
            {t.reload}
          </AdminButton>
        </>
      )}
    </section>
  );
}
