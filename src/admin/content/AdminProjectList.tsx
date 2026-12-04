import { useCallback, useEffect, useMemo, useState } from "react";
import { ProjectDraftError } from "../../application/errors/ProjectDraftError";
import { AdminInput } from "../design-system/AdminInput";
import type { AppDependencies } from "../../app/bootstrap/createAppDependencies";
import type { ProjectDraftListItem } from "../../domain/content/entities/ProjectDraft";
import { text } from "../../domain/localization/LocalizedText";
import { ui } from "../../locales";
import { AdminBadge } from "../design-system/AdminBadge";
import { AdminButton } from "../design-system/AdminButton";
import { AdminCard } from "../design-system/AdminCard";
import { AdminProjectCreateForm } from "./AdminProjectCreateForm";

type Props = {
  projectDrafts: Pick<
    AppDependencies["projectDrafts"],
    "list" | "get" | "save" | "create" | "archive" | "publish"
  >;
  locale: "en" | "fa" | "ar";
  onEdit: (projectId: string) => void;
};

type StatusFilter = "all" | "published" | "draft";

export function AdminProjectList({ projectDrafts, locale, onEdit }: Props) {
  const [projects, setProjects] = useState<ProjectDraftListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [orderValues, setOrderValues] = useState<Record<string, string>>({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [orderMessages, setOrderMessages] = useState<
    Record<string, { type: "success" | "error"; message: string }>
  >({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const labels = {
    create: locale === "fa" ? "تعریف پروژه جدید" : locale === "ar" ? "إنشاء مشروع جديد" : "New project",
    search: locale === "fa" ? "جست‌وجوی نام، شناسه یا دسته‌بندی" : locale === "ar" ? "البحث بالاسم أو المعرّف أو الفئة" : "Search name, ID or category",
    all: locale === "fa" ? "همه وضعیت‌ها" : locale === "ar" ? "كل الحالات" : "All statuses",
    published: locale === "fa" ? "منتشرشده" : locale === "ar" ? "منشور" : "Published",
    draft: locale === "fa" ? "پیش‌نویس / منتشرنشده" : locale === "ar" ? "مسودة / غير منشور" : "Draft / unpublished",
    project: locale === "fa" ? "پروژه" : locale === "ar" ? "المشروع" : "Project",
    category: locale === "fa" ? "دسته‌بندی" : locale === "ar" ? "الفئة" : "Category",
    status: locale === "fa" ? "وضعیت نمایش" : locale === "ar" ? "حالة العرض" : "Display status",
    completion: locale === "fa" ? "تکمیل محتوا" : locale === "ar" ? "اكتمال المحتوى" : "Completion",
    edited: locale === "fa" ? "آخرین ویرایش" : locale === "ar" ? "آخر تعديل" : "Last edited",
    order: locale === "fa" ? "ترتیب" : locale === "ar" ? "الترتيب" : "Order",
    actions: locale === "fa" ? "عملیات" : locale === "ar" ? "الإجراءات" : "Actions",
    edit: locale === "fa" ? "ویرایش" : locale === "ar" ? "تعديل" : "Edit",
    close: locale === "fa" ? "بستن" : locale === "ar" ? "إغلاق" : "Close",
    archive: locale === "fa" ? "انتقال به آرشیو" : locale === "ar" ? "نقل إلى الأرشيف" : "Archive",
    archiveConfirm: locale === "fa"
      ? "این پروژه به آرشیو منتقل شود؟ از نمایش عمومی خارج خواهد شد و سوابق آن حفظ می‌شود."
      : locale === "ar"
        ? "هل تريد نقل هذا المشروع إلى الأرشيف؟ سيُخفى عن العرض العام مع الاحتفاظ بسجلاته."
        : "Archive this project? It will be removed from public display while its history is preserved.",
    archiveError: locale === "fa"
      ? "انتقال پروژه به آرشیو انجام نشد."
      : locale === "ar"
        ? "تعذر نقل المشروع إلى الأرشيف."
        : "Could not archive the project.",
    publish: locale === "fa" ? "انتشار" : locale === "ar" ? "نشر" : "Publish",
    completePublication: locale === "fa" ? "تکمیل انتشار" : locale === "ar" ? "إكمال النشر" : "Complete publication",
    unpublish: locale === "fa" ? "لغو انتشار" : locale === "ar" ? "إلغاء النشر" : "Unpublish",
    unpublishConfirm: locale === "fa"
      ? "انتشار این پروژه در همه زبان‌ها لغو شود؟"
      : locale === "ar"
        ? "هل تريد إلغاء نشر هذا المشروع بجميع اللغات؟"
        : "Unpublish this project in all languages?",
    publishIncomplete: locale === "fa"
      ? "برای انتشار، ابتدا پیش‌نویس هر سه زبان انگلیسی، فارسی و عربی را ذخیره کنید."
      : locale === "ar"
        ? "احفظ المسودات باللغات الإنجليزية والفارسية والعربية قبل النشر."
        : "Save drafts for English, Persian and Arabic before publishing.",
    publishError: locale === "fa" ? "انتشار پروژه انجام نشد." : locale === "ar" ? "تعذر نشر المشروع." : "Could not publish the project.",
    publishSuccess: locale === "fa" ? "پروژه با موفقیت در هر سه زبان منتشر شد." : locale === "ar" ? "تم نشر المشروع بنجاح بجميع اللغات الثلاث." : "Project successfully published in all three languages.",
    unpublishError: locale === "fa" ? "لغو انتشار پروژه انجام نشد." : locale === "ar" ? "تعذر إلغاء نشر المشروع." : "Could not unpublish the project.",
    unpublishSuccess: locale === "fa" ? "انتشار پروژه در همه زبان‌ها لغو شد." : locale === "ar" ? "تم إلغاء نشر المشروع بجميع اللغات." : "Project unpublished from all languages.",
    noResults: locale === "fa" ? "پروژه‌ای با این جست‌وجو یا فیلتر پیدا نشد." : locale === "ar" ? "لم يتم العثور على مشاريع مطابقة." : "No projects match this search or filter.",
    never: locale === "fa" ? "ثبت نشده" : locale === "ar" ? "غير متوفر" : "Not recorded",
    percent: locale === "fa" ? "تکمیل" : locale === "ar" ? "مكتمل" : "complete",
    device: locale === "fa" ? "دستگاه" : locale === "ar" ? "الجهاز" : "Device",
    previous: locale === "fa" ? "قبلی" : locale === "ar" ? "السابق" : "Previous",
    next: locale === "fa" ? "بعدی" : locale === "ar" ? "التالي" : "Next",
    rowsPerPage: locale === "fa" ? "تعداد در صفحه" : locale === "ar" ? "عدد الصفوف في الصفحة" : "Rows per page",
    showing: locale === "fa" ? "نمایش" : locale === "ar" ? "عرض" : "Showing",
    of: locale === "fa" ? "از" : locale === "ar" ? "من" : "of",
    page: locale === "fa" ? "صفحه" : locale === "ar" ? "صفحة" : "Page",
  };

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(false);

    try {
      const result = await projectDrafts.list.execute(locale);
      setProjects(result);
      setOrderValues(Object.fromEntries(
        result.map((project) => [project.projectId, String(project.sortOrder)]),
      ));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [projectDrafts, locale]);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError(false);

    projectDrafts.list.execute(locale).then(
      (result) => {
        if (active) {
          setProjects(result);
          setOrderValues(Object.fromEntries(
            result.map((project) => [project.projectId, String(project.sortOrder)]),
          ));
        }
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

  const filteredProjects = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase(locale);

    return projects.filter((project) => {
      const matchesSearch = !normalizedSearch || [
        project.name,
        project.projectId,
        project.category ?? "",
      ].some((value) => value.toLocaleLowerCase(locale).includes(normalizedSearch));

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "published" && project.isPublished) ||
        (statusFilter === "draft" && !project.isPublished);

      return matchesSearch && matchesStatus;
    });
  }, [projects, search, statusFilter, locale]);

  const pageCount = Math.max(1, Math.ceil(filteredProjects.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, pageCount);
  const paginatedProjects = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredProjects.slice(start, start + pageSize);
  }, [filteredProjects, pageSize, safeCurrentPage]);

  useEffect(() => {
    if (currentPage > pageCount) setCurrentPage(pageCount);
  }, [currentPage, pageCount]);

  const pageNumbers = useMemo(() => {
    const first = Math.max(1, Math.min(safeCurrentPage - 2, pageCount - 4));
    const last = Math.min(pageCount, first + 4);
    return Array.from({ length: last - first + 1 }, (_, index) => first + index);
  }, [pageCount, safeCurrentPage]);

  const numberFormat = new Intl.NumberFormat(locale);

  function formatDate(value: string | null) {
    if (!value) return labels.never;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return labels.never;

    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  }

  async function saveSortOrder(project: ProjectDraftListItem) {
    if (savingOrderId) return;

    const rawValue = orderValues[project.projectId] ?? String(project.sortOrder);
    const sortOrder = Number(rawValue);

    if (!rawValue.trim() || !Number.isInteger(sortOrder) || sortOrder < 0) {
      setOrderMessages((current) => ({
        ...current,
        [project.projectId]: {
          type: "error",
          message: text(ui.adminProjectOrderInvalid, locale),
        },
      }));
      return;
    }

    setSavingOrderId(project.projectId);
    setOrderMessages((current) => {
      const next = { ...current };
      delete next[project.projectId];
      return next;
    });

    try {
      const sharedDraft = await projectDrafts.get.execute(project.projectId, "und");
      if (!sharedDraft) throw new Error("Shared project draft not found.");

      await projectDrafts.save.execute({
        projectId: project.projectId,
        locale: "und",
        expectedRevision: sharedDraft.revision,
        shared: sharedDraft.shared,
        sortOrder,
      });

      setOrderMessages((current) => ({
        ...current,
        [project.projectId]: {
          type: "success",
          message: text(ui.adminProjectOrderSuccess, locale),
        },
      }));

      await loadProjects();
    } catch (cause) {
      const message =
        cause instanceof ProjectDraftError && cause.code === "REVISION_CONFLICT"
          ? text(ui.adminProjectOrderConflict, locale)
          : text(ui.adminProjectOrderError, locale);

      setOrderMessages((current) => ({
        ...current,
        [project.projectId]: { type: "error", message },
      }));
    } finally {
      setSavingOrderId(null);
    }
  }

  async function publishProject(project: ProjectDraftListItem) {
    if (publishingId || archivingId) return;

    const nextPublishedState =
      !project.isPublished || project.publishedLocales.length < 3;
    if (!nextPublishedState && !window.confirm(labels.unpublishConfirm)) return;

    setPublishingId(project.projectId);
    setActionError("");
    setActionSuccess("");

    try {
      await projectDrafts.publish.execute(project.projectId, nextPublishedState);
      await loadProjects();
      setActionSuccess(nextPublishedState ? labels.publishSuccess : labels.unpublishSuccess);
    } catch (cause) {
      if (
        cause instanceof ProjectDraftError &&
        cause.code === "INVALID_INPUT"
      ) {
        setActionError(labels.publishIncomplete);
      } else {
        setActionError(nextPublishedState ? labels.publishError : labels.unpublishError);
      }
    } finally {
      setPublishingId(null);
    }
  }

  async function archiveProject(project: ProjectDraftListItem) {
    if (archivingId || !window.confirm(labels.archiveConfirm)) return;

    setArchivingId(project.projectId);
    setActionError("");

    try {
      await projectDrafts.archive.execute(project.projectId);
      await loadProjects();
    } catch {
      setActionError(labels.archiveError);
    } finally {
      setArchivingId(null);
    }
  }

  return (
    <section className="admin-projects" aria-label={labels.project}>
      <div className="admin-projects-heading">
        <div className="admin-projects-heading-actions">
          <AdminButton
            onClick={() => setShowCreateForm((current) => !current)}
            aria-expanded={showCreateForm}
          >
            {showCreateForm ? labels.close : labels.create}
          </AdminButton>
        </div>
      </div>

      {showCreateForm && (
        <AdminProjectCreateForm
          projectDrafts={projectDrafts}
          locale={locale}
          onCreated={async () => {
            await loadProjects();
            setShowCreateForm(false);
          }}
        />
      )}

      {actionError && <p className="admin-project-action-error" role="alert">{actionError}</p>}
      {actionSuccess && <p className="admin-project-action-success" role="status">{actionSuccess}</p>}

      {!loading && !error && projects.length > 0 && (
        <div className="admin-projects-summary">
          <article className="admin-project-summary-card">
            <span>{locale === "fa" ? "کل پروژه‌ها" : locale === "ar" ? "إجمالي المشاريع" : "Total projects"}</span>
            <strong>{projects.length}</strong>
          </article>
          <article className="admin-project-summary-card admin-project-summary-card--published">
            <span>{locale === "fa" ? "منتشرشده" : locale === "ar" ? "منشور" : "Published"}</span>
            <strong>{projects.filter((project) => project.isPublished).length}</strong>
          </article>
          <article className="admin-project-summary-card admin-project-summary-card--draft">
            <span>{locale === "fa" ? "پیش‌نویس" : locale === "ar" ? "مسودة" : "Drafts"}</span>
            <strong>{projects.filter((project) => !project.isPublished).length}</strong>
          </article>
        </div>
      )}

      {!loading && !error && projects.length > 0 && (
        <div className="admin-projects-toolbar">
          <div className="admin-project-search">
            <AdminInput
              id="admin-project-search"
              label={labels.search}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
            />
          </div>
          <div className="admin-project-filter">
            <label htmlFor="admin-project-status-filter">{labels.status}</label>
            <select
              id="admin-project-status-filter"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as StatusFilter);
                setCurrentPage(1);
              }}
            >
              <option value="all">{labels.all}</option>
              <option value="published">{labels.published}</option>
              <option value="draft">{labels.draft}</option>
            </select>
          </div>
        </div>
      )}

      {loading && (
        <AdminCard className="admin-projects-state" aria-live="polite">
          <p>{text(ui.adminProjectsLoading, locale)}</p>
        </AdminCard>
      )}

      {!loading && error && (
        <AdminCard className="admin-projects-state" role="alert">
          <p>{text(ui.adminProjectsError, locale)}</p>
          <AdminButton variant="secondary" onClick={loadProjects}>
            {text(ui.retry, locale)}
          </AdminButton>
        </AdminCard>
      )}

      {!loading && !error && projects.length === 0 && (
        <AdminCard className="admin-projects-state">
          <p>{text(ui.adminProjectsEmpty, locale)}</p>
        </AdminCard>
      )}

      {!loading && !error && projects.length > 0 && filteredProjects.length === 0 && (
        <AdminCard className="admin-projects-state">
          <p>{labels.noResults}</p>
        </AdminCard>
      )}

      {!loading && !error && filteredProjects.length > 0 && (
        <div className="admin-projects-table-wrap">
          <table className="admin-projects-table">
            <thead>
              <tr>
                <th scope="col">{labels.project}</th>
                <th scope="col">{labels.category}</th>
                <th scope="col">{labels.status}</th>
                <th scope="col">{labels.completion}</th>
                <th scope="col">{labels.edited}</th>
                <th scope="col">{labels.order}</th>
                <th scope="col">{labels.actions}</th>
              </tr>
            </thead>
            <tbody>
              {paginatedProjects.map((project) => {
                const hasIncompletePublication =
                  project.isPublished && project.publishedLocales.length < 3;

                return (
                <tr key={project.projectId}>
                  <td>
                    <div className="admin-project-table-name">
                      <strong>{project.name}</strong>
                      <span>{project.projectId}</span>
                      <small>{labels.device}: {project.device}</small>
                    </div>
                  </td>
                  <td>{project.category || "—"}</td>
                  <td>
                    <div className="admin-project-table-status">
                      <AdminBadge tone={project.isPublished ? "success" : "warning"}>
                        {project.isPublished ? labels.published : labels.draft}
                      </AdminBadge>
                      {project.publishedLocales.length > 0 && (
                        <small>{project.publishedLocales.join(" · ").toUpperCase()}</small>
                      )}
                    </div>
                  </td>
                  <td>
                    <div
                      className="admin-project-progress"
                      role="progressbar"
                      aria-label={`${labels.completion}: ${project.completionPercentage}%`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={project.completionPercentage}
                    >
                      <div className="admin-project-progress-track">
                        <span style={{ width: `${project.completionPercentage}%` }} />
                      </div>
                      <small>{project.completionPercentage}% {labels.percent}</small>
                    </div>
                  </td>
                  <td><time dateTime={project.lastEditedAt ?? undefined}>{formatDate(project.lastEditedAt)}</time></td>
                  <td>
                    <div className="admin-project-order-control">
                      <AdminInput
                        id={`project-order-${project.projectId}`}
                        label={text(ui.adminProjectOrderInput, locale)}
                        type="number"
                        min={0}
                        step={1}
                        value={orderValues[project.projectId] ?? String(project.sortOrder)}
                        disabled={savingOrderId !== null}
                        onChange={(event) => {
                          const value = event.target.value;
                          setOrderValues((current) => ({
                            ...current,
                            [project.projectId]: value,
                          }));
                          setOrderMessages((current) => {
                            const next = { ...current };
                            delete next[project.projectId];
                            return next;
                          });
                        }}
                      />
                      <AdminButton
                        variant="secondary"
                        size="sm"
                        disabled={savingOrderId !== null}
                        onClick={() => void saveSortOrder(project)}
                      >
                        {savingOrderId === project.projectId
                          ? text(ui.adminProjectOrderSaving, locale)
                          : text(ui.adminProjectOrderSave, locale)}
                      </AdminButton>
                      {orderMessages[project.projectId] && (
                        <p role={orderMessages[project.projectId].type === "error" ? "alert" : "status"}>
                          {orderMessages[project.projectId].message}
                        </p>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="admin-project-row-actions">
                      <AdminButton
                        variant="secondary"
                        size="sm"
                        className="admin-project-icon-button"
                        onClick={() => onEdit(project.projectId)}
                        aria-label={labels.edit}
                        title={labels.edit}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L8 18l-4 1 1-4Z" /></svg>
                      </AdminButton>
                      <AdminButton
                        variant={project.isPublished ? "secondary" : "primary"}
                        size="sm"
                        disabled={publishingId !== null || archivingId !== null}
                        onClick={() => void publishProject(project)}
                      >
                        {publishingId === project.projectId
                          ? "…"
                          : hasIncompletePublication
                            ? labels.completePublication
                            : project.isPublished ? labels.unpublish : labels.publish}
                      </AdminButton>
                      <AdminButton
                        variant="danger"
                        size="sm"
                        className="admin-project-icon-button"
                        disabled={archivingId !== null || publishingId !== null}
                        onClick={() => void archiveProject(project)}
                        aria-label={labels.archive}
                        title={labels.archive}
                      >
                        {archivingId === project.projectId ? (
                          "…"
                        ) : (
                          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6" /></svg>
                        )}
                      </AdminButton>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && filteredProjects.length > 0 && (
        <nav className="admin-projects-pagination" aria-label={labels.page}>
          <div className="admin-projects-pagination-summary">
            <span>{labels.showing}</span>
            <strong>{numberFormat.format((safeCurrentPage - 1) * pageSize + 1)}–{numberFormat.format(Math.min(safeCurrentPage * pageSize, filteredProjects.length))}</strong>
            <span>{labels.of}</span>
            <strong>{numberFormat.format(filteredProjects.length)}</strong>
          </div>
          <div className="admin-projects-pagination-controls">
            <label className="admin-projects-page-size">
              <span>{labels.rowsPerPage}</span>
              <select
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setCurrentPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </label>
            <div className="admin-projects-page-buttons">
              <AdminButton
                variant="secondary"
                size="sm"
                disabled={safeCurrentPage === 1}
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                aria-label={labels.previous}
              >
                {labels.previous}
              </AdminButton>
              {pageNumbers.map((page) => (
                <AdminButton
                  key={page}
                  variant={page === safeCurrentPage ? "primary" : "secondary"}
                  size="sm"
                  className="admin-projects-page-number"
                  aria-current={page === safeCurrentPage ? "page" : undefined}
                  aria-label={`${labels.page} ${numberFormat.format(page)}`}
                  onClick={() => setCurrentPage(page)}
                >
                  {numberFormat.format(page)}
                </AdminButton>
              ))}
              <AdminButton
                variant="secondary"
                size="sm"
                disabled={safeCurrentPage === pageCount}
                onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
                aria-label={labels.next}
              >
                {labels.next}
              </AdminButton>
            </div>
          </div>
        </nav>
      )}

    </section>
  );
}
