import { useState } from 'react';
import type { AppDependencies } from '../app/bootstrap/createAppDependencies';
import { useLanguage } from '../app/providers/LanguageProvider';
import { useTheme } from '../app/providers/ThemeProvider';
import { text, type Lang } from '../domain/localization/LocalizedText';
import { ui } from '../locales';
import { AdminDashboard } from './content/AdminDashboard';
import { AdminProjectList } from './content/AdminProjectList';
import { AdminProjectEditor } from './content/AdminProjectEditor';
import { AdminHomepageHeroEditor } from './content/AdminHomepageHeroEditor';
import './styles/admin-tokens.css';
import './styles/admin.css';

type AdminSection = 'dashboard' | 'projects' | 'homepage-hero';

export default function AdminApp({
  projectDrafts,
  getPortfolioContent,
  homepageHero,
}: Pick<AppDependencies, 'projectDrafts' | 'getPortfolioContent' | 'homepageHero'>) {
  const { lang, setLang } = useLanguage();
  const { theme, setTheme } = useTheme();
  const [activeSection, setActiveSection] =
    useState<AdminSection>('dashboard');
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);

  const nextTheme = theme === 'light' ? 'dark' : 'light';

  const labels = {
    dashboard: lang === 'fa' ? 'داشبورد' : lang === 'ar' ? 'لوحة التحكم' : 'Dashboard',
    projects: lang === 'fa' ? 'مدیریت پروژه‌ها' : lang === 'ar' ? 'إدارة المشاريع' : 'Project Management',
    homepage: lang === 'fa' ? 'محتوای صفحه اصلی' : lang === 'ar' ? 'محتوى الصفحة الرئيسية' : 'Homepage Content',
    hero: lang === 'fa' ? 'بخش معرفی (Hero)' : lang === 'ar' ? 'القسم الرئيسي' : 'Hero Section',
  };

  return (
    <div className="admin-app">
      <div className="admin-shell">
        <aside className="admin-sidebar">
          <div className="admin-brand">
            Portfolio
            <span>Administration</span>
          </div>

          <nav aria-label="Admin navigation">
            <button
              type="button"
              className="admin-nav-link"
              aria-current={activeSection === 'dashboard' ? 'page' : undefined}
              onClick={() => { setEditingProjectId(null); setActiveSection('dashboard'); }}
            >
              <span className="admin-nav-icon" aria-hidden="true">⌂</span>
              {labels.dashboard}
            </button>
            <button
              type="button"
              className="admin-nav-link"
              aria-current={activeSection === 'projects' ? 'page' : undefined}
              onClick={() => { setEditingProjectId(null); setActiveSection('projects'); }}
            >
              <span className="admin-nav-icon" aria-hidden="true">▦</span>
              {labels.projects}
            </button>
            <div className="admin-nav-group">
              <div className="admin-nav-group-title">{labels.homepage}</div>
              <button
                type="button"
                className="admin-nav-link"
                aria-current={activeSection === 'homepage-hero' ? 'page' : undefined}
                onClick={() => { setEditingProjectId(null); setActiveSection('homepage-hero'); }}
              >
                <span className="admin-nav-icon" aria-hidden="true">✦</span>
                {labels.hero}
              </button>
            </div>
          </nav>
        </aside>

        <div className="admin-main">
          <header className="admin-header">
            <div className="admin-header-title">
              {editingProjectId ? (lang === 'fa' ? 'ویرایش پروژه' : lang === 'ar' ? 'تعديل المشروع' : 'Edit project') : activeSection === 'dashboard' ? labels.dashboard : activeSection === 'homepage-hero' ? labels.hero : labels.projects}
            </div>

            <div className="admin-header-actions">
              <label className="admin-visually-hidden" htmlFor="admin-language">
                {text(ui.langLabel, lang)}
              </label>

              <select
                id="admin-language"
                className="admin-control"
                value={lang}
                onChange={(event) => setLang(event.target.value as Lang)}
              >
                <option value="en">English</option>
                <option value="fa">فارسی</option>
                <option value="ar">العربية</option>
              </select>

              <button
                type="button"
                className="admin-control"
                onClick={() => setTheme(nextTheme)}
                aria-label={text(ui[nextTheme], lang)}
              >
                {text(ui[nextTheme], lang)}
              </button>
            </div>
          </header>

          <main className="admin-content">
            {activeSection === 'dashboard' && (
              <AdminDashboard projectDrafts={projectDrafts} locale={lang} />
            )}

            {activeSection === 'projects' && editingProjectId && (
              <AdminProjectEditor
                key={editingProjectId}
                projectId={editingProjectId}
                projectDrafts={projectDrafts}
                getPortfolioContent={getPortfolioContent}
                locale={lang}
                onBack={() => setEditingProjectId(null)}
              />
            )}

            {activeSection === 'homepage-hero' && (
              <AdminHomepageHeroEditor
                key={`homepage-hero-${lang}`}
                homepageHero={homepageHero}
                locale={lang}
              />
            )}

            {activeSection === 'projects' && !editingProjectId && (
              <>
                <section
                  className="admin-page-heading"
                  aria-labelledby="admin-title"
                >
                  <h1 id="admin-title">{labels.projects}</h1>
                  <p>{text(ui.adminDescription, lang)}</p>
                </section>

                <AdminProjectList
                  projectDrafts={projectDrafts}
                  locale={lang}
                  onEdit={setEditingProjectId}
                />
              </>
            )}

            <p className="admin-back-link">
              <a className="admin-control" href="#/">
                {text(ui.adminBack, lang)}
              </a>
            </p>
          </main>
        </div>
      </div>
    </div>
  );
}
