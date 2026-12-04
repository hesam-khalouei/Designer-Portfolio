import { useEffect, useState } from "react";
import type { AppDependencies } from "../../app/bootstrap/createAppDependencies";
import type { ProjectDraftListItem } from "../../domain/content/entities/ProjectDraft";
import type { Lang } from "../../domain/localization/LocalizedText";

type Props = {
  projectDrafts: Pick<AppDependencies["projectDrafts"], "list">;
  locale: Lang;
};

function Icon({ name }: { name: "projects" | "views" | "activity" }) {
  const paths = {
    projects: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    views: (
      <>
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    activity: (
      <>
        <path d="M3 12h4l3-8 4 16 3-8h4" />
      </>
    ),
  };

  return (
    <svg
      width="25"
      height="25"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export function AdminDashboard({ projectDrafts, locale }: Props) {
  const [projects, setProjects] = useState<ProjectDraftListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const copy = {
    en: {
      eyebrow: "OVERVIEW",
      title: "Dashboard",
      description: "Your portfolio at a glance.",
      projects: "Total projects",
      projectsDescription: "Projects managed in your portfolio",
      views: "Website visits",
      viewsPeriod: "Last 7 days",
      unavailable: "Analytics not connected yet",
      viewsDescription: "Visit statistics will appear here after analytics is enabled.",
      activity: "Recent activity",
      activityDescription: "Your administration activity will be displayed here.",
      comingSoon: "Coming soon",
      loading: "Loading statistics...",
      error: "Could not load project statistics.",
      retry: "Try again",
      projectsUnit: "projects",
    },
    fa: {
      eyebrow: "نمای کلی",
      title: "داشبورد",
      description: "نمای کلی وضعیت پورتفولیوی شما.",
      projects: "تعداد کل پروژه‌ها",
      projectsDescription: "پروژه‌های ثبت‌شده در پورتفولیو",
      views: "بازدیدهای سایت",
      viewsPeriod: "۷ روز گذشته",
      unavailable: "سیستم آمارگیر هنوز متصل نشده",
      viewsDescription: "پس از راه‌اندازی آمارگیر، تعداد بازدیدها در این قسمت نمایش داده می‌شود.",
      activity: "فعالیت‌های اخیر",
      activityDescription: "گزارش فعالیت‌های مدیریتی شما در این قسمت قرار می‌گیرد.",
      comingSoon: "به‌زودی",
      loading: "در حال دریافت آمار...",
      error: "دریافت آمار پروژه‌ها با خطا مواجه شد.",
      retry: "تلاش مجدد",
      projectsUnit: "پروژه",
    },
    ar: {
      eyebrow: "نظرة عامة",
      title: "لوحة التحكم",
      description: "نظرة عامة على محفظة أعمالك.",
      projects: "إجمالي المشاريع",
      projectsDescription: "المشاريع المسجلة في محفظتك",
      views: "زيارات الموقع",
      viewsPeriod: "آخر 7 أيام",
      unavailable: "لم يتم ربط نظام التحليلات بعد",
      viewsDescription: "ستظهر إحصائيات الزيارات هنا بعد تفعيل التحليلات.",
      activity: "النشاط الأخير",
      activityDescription: "سيتم عرض أنشطة الإدارة هنا.",
      comingSoon: "قريباً",
      loading: "جارٍ تحميل الإحصائيات...",
      error: "تعذر تحميل إحصائيات المشاريع.",
      retry: "إعادة المحاولة",
      projectsUnit: "مشاريع",
    },
  }[locale];

  async function loadProjects() {
    setLoading(true);
    setError(false);
    try {
      const result = await projectDrafts.list.execute(locale);
      setProjects(result);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);

    projectDrafts.list.execute(locale).then(
      (result) => {
        if (active) setProjects(result);
      },
      () => {
        if (active) setError(true);
      },
    ).finally(() => {
      if (active) setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [projectDrafts, locale]);

  return (
    <section className="admin-dashboard" aria-labelledby="dashboard-title">
      <div className="admin-dashboard-heading">
        <span className="admin-dashboard-eyebrow">{copy.eyebrow}</span>
        <h1 id="dashboard-title">{copy.title}</h1>
        <p>{copy.description}</p>
      </div>

      <div className="admin-dashboard-grid">
        <article className="admin-stat-card admin-stat-card--projects">
          <div className="admin-stat-top">
            <div className="admin-stat-icon">
              <Icon name="projects" />
            </div>
            <span className="admin-stat-label">{copy.projects}</span>
          </div>
          {loading ? (
            <div className="admin-stat-value">...</div>
          ) : error ? (
            <div className="admin-stat-error">
              {copy.error}
              <button type="button" onClick={loadProjects}>
                {copy.retry}
              </button>
            </div>
          ) : (
            <div className="admin-stat-value">
              {projects.length}
              <span>{copy.projectsUnit}</span>
            </div>
          )}
          <p className="admin-stat-description">{copy.projectsDescription}</p>
          <div className="admin-stat-decoration" aria-hidden="true">
            <Icon name="projects" />
          </div>
        </article>

        <article className="admin-stat-card admin-stat-card--views">
          <div className="admin-stat-top">
            <div className="admin-stat-icon">
              <Icon name="views" />
            </div>
            <span className="admin-stat-label">{copy.views}</span>
          </div>
          <div className="admin-stat-value admin-stat-value--pending">—</div>
          <div className="admin-views-period">{copy.viewsPeriod}</div>
          <div className="admin-analytics-status">
            <span className="admin-analytics-dot" />
            {copy.unavailable}
          </div>
          <p className="admin-stat-description">{copy.viewsDescription}</p>
          <div className="admin-stat-decoration" aria-hidden="true">
            <Icon name="views" />
          </div>
        </article>
      </div>

      <article className="admin-dashboard-activity">
        <div className="admin-activity-icon">
          <Icon name="activity" />
        </div>
        <div className="admin-activity-content">
          <span className="admin-dashboard-eyebrow">{copy.comingSoon}</span>
          <h2>{copy.activity}</h2>
          <p>{copy.activityDescription}</p>
        </div>
        <span className="admin-activity-decoration" aria-hidden="true">
          <Icon name="activity" />
        </span>
      </article>
    </section>
  );
}
