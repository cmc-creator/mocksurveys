import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Filter,
  HeartPulse,
  LayoutDashboard,
  ListChecks,
  Moon,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Sun,
  TriangleAlert,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { createLocalReadinessStore, type ReadinessSnapshot } from "./localStore";
import type { TjcChapter } from "./tjcCatalog";
import { readinessDomains } from "./types";
import type {
  ActionStatus,
  CorrectiveAction,
  CrosswalkEntry,
  CrosswalkReviewStatus,
  ReadinessDomain,
  ReadinessEvent,
  ReadinessPlanTask,
  Survey,
  SurveyStatus,
  SurveyChecklistItem,
  Tracer,
  TracerStep,
} from "./types";

type Page =
  | "overview"
  | "surveys"
  | "tracers"
  | "crosswalks"
  | "cmsStandards"
  | "tjcStandards"
  | "actions"
  | "calendar"
  | "psychiatry";

type Theme = "light" | "dark";
type CmsCatalog = typeof import("./data/cmsHospitalCoPs.json");
const themeStorageKey = "readyrounds.theme";
const jointCommissionEditionUrl = "https://edition.jcrinc.com/";

const facilityAreaOptions = [
  "Hospital-wide",
  "Inpatient psychiatry",
  "Outpatient",
  "Emergency services",
  "Med-surg",
  "Surgery / perioperative",
  "Pharmacy",
  "Infection prevention",
  "Facilities and life safety",
  "Laboratory",
  "Imaging",
  "Staffing and competency",
  "Medical records",
  "Quality and performance improvement",
  "Other / local priority",
];

const navigation: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "surveys", label: "Mock surveys", icon: ClipboardCheck },
  { id: "tracers", label: "Tracers", icon: Activity },
  { id: "crosswalks", label: "CMS crosswalks", icon: FileCheck2 },
  { id: "cmsStandards", label: "CMS standards", icon: FileText },
  { id: "tjcStandards", label: "Joint Commission", icon: BookOpen },
  { id: "actions", label: "Corrective actions", icon: ListChecks },
  { id: "calendar", label: "Readiness calendar", icon: CalendarDays },
];

const dateLabel = (value: string) =>
  new Date(`${value}T12:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

function App() {
  const api = useMemo(() => createLocalReadinessStore(), []);
  const backupInput = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState<Theme>(() => (
    window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  ));
  const [page, setPage] = useState<Page>("overview");
  const [cmsCatalog, setCmsCatalog] = useState<CmsCatalog | null>(null);
  const [cmsCatalogError, setCmsCatalogError] = useState<string | null>(null);
  const [surveys, setSurveys] = useState<Survey[]>([]);
  const [tracers, setTracers] = useState<Tracer[]>([]);
  const [actions, setActions] = useState<CorrectiveAction[]>([]);
  const [crosswalk, setCrosswalk] = useState<CrosswalkEntry[]>([]);
  const [checklistItems, setChecklistItems] = useState<SurveyChecklistItem[]>([]);
  const [tracerSteps, setTracerSteps] = useState<TracerStep[]>([]);
  const [calendarTasks, setCalendarTasks] = useState<ReadinessPlanTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [reloadCounter, setReloadCounter] = useState(0);
  const [dialog, setDialog] = useState<"survey" | "tracer" | null>(null);
  const [actionDialogOpen, setActionDialogOpen] = useState(false);
  const [showCrosswalkDialog, setShowCrosswalkDialog] = useState(false);
  const [checklistSurveyId, setChecklistSurveyId] = useState<string | null>(null);
  const [tracerRunId, setTracerRunId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem(themeStorageKey);
      if (savedTheme === "light" || savedTheme === "dark") setTheme(savedTheme);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not read the theme preference.");
    }
  }, []);

  useEffect(() => {
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    if (page !== "cmsStandards" || cmsCatalog || cmsCatalogError) return;
    let active = true;
    void import("./data/cmsHospitalCoPs.json")
      .then(({ default: catalog }) => {
        if (active) setCmsCatalog(catalog);
      })
      .catch((cause: unknown) => {
        if (active) {
          setCmsCatalogError(cause instanceof Error
            ? `The CMS catalog could not be loaded: ${cause.message}`
            : "The CMS catalog could not be loaded.");
        }
      });
    return () => {
      active = false;
    };
  }, [cmsCatalog, cmsCatalogError, page]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    void api.load()
      .then((snapshot) => {
        if (!active) return;
        setSurveys(snapshot.surveys);
        setTracers(snapshot.tracers);
        setActions(snapshot.actions);
        setCrosswalk(snapshot.crosswalk);
        setChecklistItems(snapshot.checklistItems);
        setTracerSteps(snapshot.tracerSteps);
        setCalendarTasks(snapshot.calendarTasks);
      })
      .catch((cause: unknown) => {
        if (active) {
          setLoadError(cause instanceof Error ? cause.message : "Could not load facility data.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [api, reloadCounter]);

  const events = useMemo<ReadinessEvent[]>(
    () => [
      ...surveys.map((survey) => ({
        id: survey.id,
        title: survey.name,
        department: survey.department,
        date: survey.date,
        kind: "Mock survey" as const,
      })),
      ...tracers.map((tracer) => ({
        id: tracer.id,
        title: tracer.name,
        department: tracer.department,
        date: tracer.date,
        kind: "Tracer" as const,
      })),
      ...crosswalk.flatMap((entry) => entry.nextReviewDate ? [{
        id: `crosswalk-review-${entry.id}`,
        title: `Review: ${entry.topic}`,
        department: entry.department,
        date: entry.nextReviewDate,
        kind: "Review" as const,
      }] : []),
      ...calendarTasks.map((task) => ({
        id: `calendar-task-${task.id}`,
        title: task.title,
        department: task.department,
        date: task.date,
        kind: "Readiness task" as const,
      })),
    ],
    [calendarTasks, crosswalk, surveys, tracers],
  );

  const pageTitle =
    page === "overview"
      ? "Readiness overview"
      : page === "psychiatry"
        ? "Inpatient psychiatry"
        : navigation.find((item) => item.id === page)?.label ?? "Readiness";
  const facilityLabel = "Destiny Springs Healthcare";

  function applySnapshot(snapshot: ReadinessSnapshot) {
    setSurveys(snapshot.surveys);
    setTracers(snapshot.tracers);
    setActions(snapshot.actions);
    setCrosswalk(snapshot.crosswalk);
    setChecklistItems(snapshot.checklistItems);
    setTracerSteps(snapshot.tracerSteps);
    setCalendarTasks(snapshot.calendarTasks);
  }

  const ensureQuarterlyPlan = useCallback(async (year: number) => {
    setOperationError(null);
    try {
      const tasks = await api.ensureQuarterlyPlan(year);
      setCalendarTasks((current) => {
        const byId = new Map(current.map((task) => [task.id, task]));
        tasks.forEach((task) => byId.set(task.id, task));
        return [...byId.values()];
      });
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not create the quarterly plan.");
    }
  }, [api]);

  function exportBackup() {
    setOperationError(null);
    try {
      const blob = new Blob([api.exportBackup()], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `readyrounds-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not export a backup.");
    }
  }

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem(themeStorageKey, nextTheme);
      setTheme(nextTheme);
      setOperationError(null);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not save the theme preference.");
    }
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setOperationError("Backup files must be 5 MB or smaller.");
      return;
    }
    if (!window.confirm("Importing a backup replaces all ReadyRounds data in this browser. Export a backup first if you may need the current data.")) {
      return;
    }

    setOperationError(null);
    try {
      const snapshot = api.importBackup(await file.text());
      applySnapshot(snapshot);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not import this backup.");
    }
  }

  const filteredSurveys = useMemo(
    () =>
      surveys.filter((survey) =>
        `${survey.name} ${survey.department}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [search, surveys],
  );
  const selectedChecklistSurvey = surveys.find((survey) => survey.id === checklistSurveyId);
  const selectedTracer = tracers.find((tracer) => tracer.id === tracerRunId);

  async function createSurvey(name: string, department: string, date: string) {
    setOperationError(null);
    try {
      const survey = await api.createSurvey(name, department, date);
      setSurveys((current) => [survey, ...current]);
      setDialog(null);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not create the survey.");
    }
  }

  async function updateSurvey(id: string, status: SurveyStatus, progress: number) {
    setOperationError(null);
    if (status === "Complete" && progress !== 100) {
      setOperationError("Set survey progress to 100% before marking it complete.");
      return;
    }

    try {
      await api.updateSurvey(id, status, progress);
      setSurveys((current) => current.map((survey) => (
        survey.id === id ? { ...survey, status, progress } : survey
      )));
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not update the survey.");
    }
  }

  async function addChecklistItem(input: Omit<SurveyChecklistItem, "id">) {
    setOperationError(null);
    try {
      await api.createChecklistItem(input);
      const snapshot = await api.load();
      setChecklistItems(snapshot.checklistItems);
      setSurveys(snapshot.surveys);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not add the checklist item.");
    }
  }

  async function changeChecklistItem(
    id: string,
    updates: Pick<SurveyChecklistItem, "domain" | "prompt" | "status" | "owner" | "dueDate" | "sourceReference" | "policyReference" | "notes">,
  ) {
    setOperationError(null);
    try {
      await api.updateChecklistItem(id, updates);
      const snapshot = await api.load();
      setChecklistItems(snapshot.checklistItems);
      setSurveys(snapshot.surveys);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not update the checklist item.");
    }
  }

  async function removeChecklistItem(id: string) {
    setOperationError(null);
    try {
      await api.deleteChecklistItem(id);
      const snapshot = await api.load();
      setChecklistItems(snapshot.checklistItems);
      setSurveys(snapshot.surveys);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not remove the checklist item.");
    }
  }

  async function createTracer(name: string, department: string, date: string, kind: Tracer["kind"] = "Care journey") {
    setOperationError(null);
    try {
      const tracer = await api.createTracer(name, department, date, kind);
      setTracers((current) => [tracer, ...current]);
      setDialog(null);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not create the tracer.");
    }
  }

  async function updateTracer(id: string, status: Tracer["status"]) {
    setOperationError(null);
    try {
      await api.updateTracer(id, status);
      setTracers((current) => current.map((tracer) => (
        tracer.id === id ? { ...tracer, status } : tracer
      )));
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not update the tracer.");
    }
  }

  async function addTracerStep(input: Omit<TracerStep, "id" | "sequence">) {
    setOperationError(null);
    try {
      const step = await api.addTracerStep(input);
      setTracerSteps((current) => [...current, step]);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not add the tracer observation.");
    }
  }

  async function changeTracerStep(
    id: string,
    updates: Pick<TracerStep, "stage" | "department" | "role" | "checkpoint" | "outcome" | "notes" | "sourceReference" | "policyReference">,
  ) {
    setOperationError(null);
    try {
      await api.updateTracerStep(id, updates);
      setTracerSteps((current) => current.map((step) => step.id === id ? { ...step, ...updates } : step));
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not update the tracer observation.");
    }
  }

  async function removeTracerStep(id: string) {
    setOperationError(null);
    try {
      await api.deleteTracerStep(id);
      const snapshot = await api.load();
      setTracerSteps(snapshot.tracerSteps);
      setTracers(snapshot.tracers);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not remove the tracer observation.");
    }
  }

  async function createCalendarTask(input: Omit<ReadinessPlanTask, "id" | "isCustom">): Promise<boolean> {
    setOperationError(null);
    try {
      const task = await api.createCalendarTask(input);
      setCalendarTasks((current) => [...current, task]);
      return true;
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not add the readiness activity.");
      return false;
    }
  }

  async function updateCalendarTask(
    id: string,
    updates: Partial<Pick<ReadinessPlanTask, "title" | "department" | "domain" | "date" | "status" | "owner" | "sourceReference" | "notes">>,
  ) {
    setOperationError(null);
    try {
      const task = await api.updateCalendarTask(id, updates);
      setCalendarTasks((current) => current.map((item) => item.id === id ? task : item));
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not update the readiness activity.");
    }
  }

  async function deleteCalendarTask(id: string) {
    setOperationError(null);
    try {
      await api.deleteCalendarTask(id);
      setCalendarTasks((current) => current.filter((task) => task.id !== id));
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not remove the readiness activity.");
    }
  }

  async function updateAction(id: string, status: ActionStatus, effectivenessChecked: boolean) {
    setOperationError(null);
    if (status === "Complete" && !effectivenessChecked) {
      setOperationError("Confirm the effectiveness check before completing this action.");
      return;
    }

    try {
      const result = await api.updateAction(id, status, effectivenessChecked);
      setActions((current) =>
        current.map((action) => (action.id === id
          ? { ...action, status, effectivenessCheckedAt: result.effectivenessCheckedAt }
          : action)),
      );
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not update the action.");
    }
  }

  async function createFindingAndAction(input: {
    sourceType: "survey" | "tracer";
    sourceId: string;
    summary: string;
    title: string;
    department: string;
    owner: string;
    dueDate: string;
  }) {
    setOperationError(null);
    try {
      const action = await api.createFindingAndAction(input);
      setActions((current) => [action, ...current]);
      setActionDialogOpen(false);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not create the finding and action.");
    }
  }

  async function createCrosswalk(
    topic: string,
    department: string,
    sourceReference: string,
    sourceUrl: string,
    revision: string,
    effectiveDate: string,
    accreditationSource: string,
    accreditationAuthorized: boolean,
    internalPolicyReference: string,
    nextReviewDate: string,
  ) {
    setOperationError(null);
    try {
      const entry = await api.createCrosswalk(
        topic,
        department,
        sourceReference,
        sourceUrl,
        revision,
        effectiveDate,
        accreditationSource,
        accreditationAuthorized,
        internalPolicyReference,
        nextReviewDate,
      );
      setCrosswalk((current) => [entry, ...current]);
      setShowCrosswalkDialog(false);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not create the mapping.");
    }
  }

  async function updateCrosswalk(id: string, status: CrosswalkReviewStatus, nextReviewDate: string) {
    setOperationError(null);
    try {
      await api.updateCrosswalk(id, status, nextReviewDate);
      setCrosswalk((current) => current.map((entry) => entry.id === id
        ? { ...entry, reviewStatus: status, nextReviewDate: nextReviewDate || undefined }
        : entry));
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not update the source review.");
    }
  }

  return (
    <div className={`app-shell theme-${theme}`}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><ShieldCheck size={22} strokeWidth={2.2} /></div>
          <div>
            <strong>ReadyRounds</strong>
            <span>Hospital readiness</span>
          </div>
        </div>
        <div className="facility-switcher">
          <div className="facility-avatar">DS</div>
          <div className="facility-copy">
            <strong>Destiny Springs Healthcare</strong>
            <span>Personal workspace</span>
          </div>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              className={`nav-item ${page === id ? "active" : ""}`}
              key={id}
              onClick={() => setPage(id)}
              type="button"
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === "actions" && <span className="nav-count">{actions.length}</span>}
            </button>
          ))}
          <button
            className={`nav-item ${page === "psychiatry" ? "active" : ""}`}
            onClick={() => setPage("psychiatry")}
            type="button"
          >
            <HeartPulse size={18} />
            <span>Inpatient psychiatry</span>
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="user-profile">
            <div className="user-avatar">ME</div>
            <div className="user-copy"><strong>Single-user workspace</strong><span>Saved in this browser</span></div>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumbs"><span>{facilityLabel}</span><span className="crumb-slash">/</span><strong>{pageTitle}</strong></div>
          <div className="topbar-actions">
            <div className="demo-indicator"><span className="demo-dot" /> Browser-local</div>
            <button className="button-secondary theme-toggle" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={toggleTheme} title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} type="button">
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}<span>{theme === "dark" ? "Light" : "Dark"}</span>
            </button>
            <button className="button-secondary backup-button" aria-label="Export backup" onClick={exportBackup} title="Export backup" type="button"><Download size={15} /><span>Export</span></button>
            <button className="button-secondary backup-button" aria-label="Import backup" onClick={() => backupInput.current?.click()} title="Import backup" type="button"><Upload size={15} /><span>Import</span></button>
            <input ref={backupInput} type="file" accept="application/json,.json" hidden onChange={(event) => void importBackup(event)} />
          </div>
        </header>

        <div className="page-content">
          {operationError && (
            <div className="operation-error" role="alert">
              <span>{operationError}</span>
              <button type="button" aria-label="Dismiss error" onClick={() => setOperationError(null)}><X size={15} /></button>
            </div>
          )}
          {loadError ? (
            <div className="workspace-state" role="alert">
              <TriangleAlert size={22} />
              <h1>Local data could not be loaded</h1>
              <p>{loadError}</p>
              <button className="button-primary" type="button" onClick={() => setReloadCounter((value) => value + 1)}>Retry</button>
            </div>
          ) : loading ? (
            <div className="workspace-state" role="status"><p>Loading data saved in this browser…</p></div>
          ) : (
            <>
              <div className="demo-banner">
                <TriangleAlert size={16} />
                <span><strong>Local-only storage.</strong> Records stay in this browser and are not uploaded to a server. This website is public; use a device and browser profile you control. Backups are unencrypted JSON. Never enter patient identifiers or PHI.</span>
              </div>

              {page === "overview" && (
                <Overview
                  actions={actions}
                  crosswalk={crosswalk}
                  events={events}
                  surveys={surveys}
                  tracers={tracers}
                  onNavigate={setPage}
                  onNewSurvey={() => setDialog("survey")}
                  onNewTracer={() => setDialog("tracer")}
                />
              )}
              {page === "surveys" && (
                <SurveysPage
                  surveys={filteredSurveys}
                  checklistItems={checklistItems}
                  search={search}
                  onSearch={setSearch}
                  onCreate={() => setDialog("survey")}
                  onUpdate={updateSurvey}
                  onManageChecklist={setChecklistSurveyId}
                />
              )}
              {page === "tracers" && (
                <TracersPage
                  tracers={tracers}
                  tracerSteps={tracerSteps}
                  onCreate={() => setDialog("tracer")}
                  onUpdate={updateTracer}
                  onOpen={setTracerRunId}
                />
              )}
              {page === "crosswalks" && <CrosswalkPage entries={crosswalk} onCreate={() => setShowCrosswalkDialog(true)} onUpdate={updateCrosswalk} />}
              {page === "cmsStandards" && (
                cmsCatalog
                  ? <CmsStandardsPage catalog={cmsCatalog} />
                  : (
                    <div className="workspace-state" role={cmsCatalogError ? "alert" : "status"}>
                      {cmsCatalogError ? (
                        <>
                          <TriangleAlert size={22} />
                          <h1>CMS catalog unavailable</h1>
                          <p>{cmsCatalogError}</p>
                          <button className="button-primary" type="button" onClick={() => setCmsCatalogError(null)}>Retry</button>
                        </>
                      ) : <p>Loading the CMS catalog…</p>}
                    </div>
                  )
              )}
              {page === "tjcStandards" && <TjcStandardsPage />}
              {page === "actions" && (
                <ActionsPage
                  actions={actions}
                  surveys={surveys}
                  tracers={tracers}
                  onCreate={() => setActionDialogOpen(true)}
                  onUpdate={updateAction}
                />
              )}
              {page === "calendar" && (
                <CalendarPage
                  events={events}
                  tasks={calendarTasks}
                  onEnsurePlan={ensureQuarterlyPlan}
                  onCreateTask={createCalendarTask}
                  onUpdateTask={updateCalendarTask}
                  onDeleteTask={deleteCalendarTask}
                />
              )}
              {page === "psychiatry" && (
                <PsychiatryPage
                  crosswalk={crosswalk}
                  checklistItems={checklistItems.filter((item) => surveys.some((survey) => survey.id === item.surveyId && survey.department === "Inpatient psychiatry"))}
                  surveys={surveys.filter((survey) => survey.department === "Inpatient psychiatry")}
                  tracers={tracers.filter((tracer) => tracer.department === "Inpatient psychiatry")}
                  actions={actions.filter((action) => action.department === "Inpatient psychiatry")}
                  onNewTracer={() => setDialog("tracer")}
                  onNewSurvey={() => setDialog("survey")}
                />
              )}
            </>
          )}
        </div>
      </main>
      {dialog && (
        <CreateDialog
          kind={dialog}
          onClose={() => setDialog(null)}
          onCreate={dialog === "survey" ? createSurvey : createTracer}
        />
      )}
      {actionDialogOpen && (
        <CreateActionDialog
          surveys={surveys}
          tracers={tracers}
          onClose={() => setActionDialogOpen(false)}
          onCreate={createFindingAndAction}
        />
      )}
      {showCrosswalkDialog && (
        <CreateCrosswalkDialog
          onClose={() => setShowCrosswalkDialog(false)}
          onCreate={createCrosswalk}
        />
      )}
      {selectedChecklistSurvey && (
        <SurveyChecklistDialog
          survey={selectedChecklistSurvey}
          items={checklistItems.filter((item) => item.surveyId === selectedChecklistSurvey.id)}
          onClose={() => setChecklistSurveyId(null)}
          onAdd={addChecklistItem}
          onUpdate={changeChecklistItem}
          onDelete={removeChecklistItem}
        />
      )}
      {selectedTracer && (
        <TracerRunDialog
          tracer={selectedTracer}
          steps={tracerSteps.filter((step) => step.tracerId === selectedTracer.id)}
          onClose={() => setTracerRunId(null)}
          onAdd={addTracerStep}
          onUpdate={changeTracerStep}
          onDelete={removeTracerStep}
          onUpdateStatus={updateTracer}
        />
      )}
    </div>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="page-heading">
      <div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>
      {action && <button className="button-primary" onClick={action.onClick} type="button"><Plus size={17} />{action.label}</button>}
    </div>
  );
}

function Overview({
  actions,
  crosswalk,
  events,
  surveys,
  tracers,
  onNavigate,
  onNewSurvey,
  onNewTracer,
}: {
  actions: CorrectiveAction[];
  crosswalk: CrosswalkEntry[];
  events: ReadinessEvent[];
  surveys: Survey[];
  tracers: Tracer[];
  onNavigate: (page: Page) => void;
  onNewSurvey: () => void;
  onNewTracer: () => void;
}) {
  const openActions = actions.filter((action) => action.status !== "Complete").length;
  const activeSurveys = surveys.filter((survey) => survey.status !== "Complete").length;
  const activeTracerCount = tracers.filter((tracer) => tracer.status === "In progress").length;
  const departmentCount = new Set(surveys.map((survey) => survey.department)).size;
  const today = new Date();
  const weekFromNow = new Date(today);
  weekFromNow.setDate(today.getDate() + 7);
  const dueThisWeek = actions.filter((action) => {
    if (action.status === "Complete") return false;
    const dueDate = new Date(`${action.dueDate}T12:00:00`);
    return dueDate >= today && dueDate <= weekFromNow;
  }).length;
  return (
    <>
      <PageHeading
        eyebrow={new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).toUpperCase()}
        title="Readiness overview"
        description="A clear view of your hospital's year-round readiness work."
        action={{ label: "Plan mock survey", onClick: onNewSurvey }}
      />
      <section className="metric-grid" aria-label="Readiness metrics">
        <div className="metric-card readiness-card">
          <div className="metric-top"><span>Readiness snapshot</span><span className="metric-icon blue"><ShieldCheck size={17} /></span></div>
          <div className="readiness-value">—</div>
          <div className="metric-note">No validated scoring rules configured</div>
          <div className="progress-caption"><span>Scoring is not configured</span></div>
        </div>
        <MetricCard label="Open corrective actions" value={String(openActions).padStart(2, "0")} note={`${dueThisWeek} due in the next 7 days`} icon={<ClipboardList size={17} />} tone="orange" trend={<ArrowDownRight size={14} />} />
        <MetricCard label="Active mock surveys" value={String(activeSurveys).padStart(2, "0")} note={`Across ${departmentCount} departments`} icon={<ClipboardCheck size={17} />} tone="green" />
        <MetricCard label="Tracers" value={String(tracers.length).padStart(2, "0")} note={`${activeTracerCount} currently in progress`} icon={<Activity size={17} />} tone="purple" />
      </section>

      <div className="content-grid">
        <section className="panel survey-panel">
          <div className="panel-heading">
            <div><h2>Survey activity</h2><p>Mock survey schedule and progress</p></div>
            <button className="text-button" type="button" onClick={() => onNavigate("surveys")}>View all <ArrowRight size={15} /></button>
          </div>
          <div className="survey-list">
            {surveys.slice(0, 3).map((survey) => (
              <div className="survey-row" key={survey.id}>
                <div className="survey-symbol"><ClipboardCheck size={18} /></div>
                <div className="survey-info">
                  <strong>{survey.name}</strong>
                  <span>{survey.department} <i /> {dateLabel(survey.date)}</span>
                </div>
                <StatusBadge status={survey.status} />
                <div className="survey-progress">
                  <div className="mini-track"><span style={{ width: `${survey.progress}%` }} /></div>
                  <span>{survey.progress}%</span>
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="panel action-panel">
          <div className="panel-heading">
            <div><h2>Actions to keep moving</h2><p>Follow-up owners and due dates</p></div>
            <button className="more-button" aria-label="More action options" type="button"><span>···</span></button>
          </div>
          <div className="action-list">
            {actions.slice(0, 3).map((action) => (
              <div className="action-row" key={action.id}>
                <span className={`action-dot ${action.status.toLowerCase().replace(" ", "-")}`} />
                <div className="action-info"><strong>{action.title}</strong><span>{action.department} <i /> {action.owner}</span></div>
                <div className="due-date"><span>Due {dateLabel(action.dueDate)}</span><StatusBadge status={action.status} /></div>
              </div>
            ))}
          </div>
          <button className="panel-footer-link" type="button" onClick={() => onNavigate("actions")}>Open corrective action tracker <ArrowRight size={15} /></button>
        </section>
      </div>

      <div className="content-grid lower-grid">
        <section className="panel calendar-panel">
          <div className="panel-heading">
            <div><h2>Coming up</h2><p>Readiness work on your calendar</p></div>
            <button className="text-button" type="button" onClick={() => onNavigate("calendar")}>Calendar <ArrowRight size={15} /></button>
          </div>
          <div className="event-list">
            {events.slice(0, 3).map((event) => (
              <div className="event-row" key={event.id}>
                <div className="date-tile"><strong>{dateLabel(event.date).split(" ")[1]}</strong><span>{dateLabel(event.date).split(" ")[0].toUpperCase()}</span></div>
                <div className="event-info"><strong>{event.title}</strong><span>{event.kind} <i /> {event.department}</span></div>
                <ArrowRight size={16} className="event-arrow" />
              </div>
            ))}
          </div>
        </section>
        <section className="panel focus-panel">
          <div className="panel-heading">
            <div><h2>Focus areas</h2><p>Coverage across your program</p></div>
            <button className="more-button" aria-label="More focus area options" type="button"><span>···</span></button>
          </div>
          <div className="focus-list">
            {crosswalk.slice(0, 4).map((entry) => (
              <div className="focus-source-row" key={entry.id}>
                <span>{entry.topic}</span><StatusBadge status={entry.reviewStatus} />
              </div>
            ))}
            {crosswalk.length === 0 && <div className="empty-state">No source mappings have been added.</div>}
          </div>
          <button className="panel-footer-link" type="button" onClick={() => onNavigate("psychiatry")}>Review inpatient psychiatry <ArrowRight size={15} /></button>
        </section>
      </div>
      <div className="quick-actions">
        <span>QUICK ACTIONS</span>
        <button type="button" onClick={onNewSurvey}><Plus size={16} /> Start a mock survey</button>
        <button type="button" onClick={onNewTracer}><Activity size={16} /> Plan a tracer</button>
        <button type="button" onClick={() => onNavigate("crosswalks")}><FileText size={16} /> Review source crosswalks</button>
      </div>
    </>
  );
}

function MetricCard({
  label,
  value,
  note,
  icon,
  tone,
  trend,
}: {
  label: string;
  value: string;
  note: string;
  icon: ReactNode;
  tone: string;
  trend?: React.ReactNode;
}) {
  return (
    <div className="metric-card">
      <div className="metric-top"><span>{label}</span><span className={`metric-icon ${tone}`}>{icon}</span></div>
      <div className="metric-value">{value}</div>
      <div className="metric-note">{trend && <span className="trend-neutral">{trend}</span>}{note}</div>
    </div>
  );
}

function SurveysPage({
  surveys,
  checklistItems,
  search,
  onSearch,
  onCreate,
  onUpdate,
  onManageChecklist,
}: {
  surveys: Survey[];
  checklistItems: SurveyChecklistItem[];
  search: string;
  onSearch: (value: string) => void;
  onCreate: () => void;
  onUpdate: (id: string, status: SurveyStatus, progress: number) => void;
  onManageChecklist: (surveyId: string) => void;
}) {
  return (
    <>
      <PageHeading eyebrow="SURVEY MANAGEMENT" title="Mock surveys" description="Build a locally verified workpaper for each review; progress follows checklist completion." action={{ label: "New mock survey", onClick: onCreate }} />
      <div className="panel table-panel">
        <div className="table-toolbar">
          <div className="filter-search"><Search size={17} /><input aria-label="Search surveys" placeholder="Search surveys or departments" value={search} onChange={(event) => onSearch(event.target.value)} /></div>
          <button className="button-secondary" type="button"><Filter size={16} /> Filters <ChevronDown size={14} /></button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Survey</th><th>Department</th><th>Scheduled date</th><th>Progress</th><th>Status</th><th>Workpaper</th></tr></thead>
            <tbody>{surveys.map((survey) => (
              <tr key={survey.id}>
                {(() => {
                  const count = checklistItems.filter((item) => item.surveyId === survey.id).length;
                  return <>
                <td><div className="table-primary"><span className="table-icon"><ClipboardCheck size={16} /></span><strong>{survey.name}</strong></div></td>
                <td>{survey.department}</td>
                <td>{dateLabel(survey.date)}, {new Date(`${survey.date}T12:00:00`).getFullYear()}</td>
                <td>
                  <div className="survey-progress-editor">
                    <div className="table-progress"><div className="mini-track"><span style={{ width: `${survey.progress}%` }} /></div>{survey.progress}%</div>
                    <select aria-label={`Update progress for ${survey.name}`} value={survey.progress} disabled={count > 0} title={count > 0 ? "Progress is calculated from checklist items" : undefined} onChange={(event) => {
                      const progress = Number(event.target.value);
                      const status = survey.status === "Complete" && progress < 100 ? "In progress" : survey.status;
                      onUpdate(survey.id, status, progress);
                    }}>
                      {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((progress) => <option value={progress} key={progress}>{progress}%</option>)}
                    </select>
                  </div>
                </td>
                <td><select aria-label={`Update status for ${survey.name}`} value={survey.status} disabled={count > 0} title={count > 0 ? "Status is calculated from checklist items" : undefined} onChange={(event) => {
                  const status = event.target.value;
                  if (isSurveyStatus(status)) onUpdate(survey.id, status, survey.progress);
                }}><option>Scheduled</option><option>In progress</option><option>Complete</option></select></td>
                <td><button className="button-secondary workpaper-button" type="button" onClick={() => onManageChecklist(survey.id)}><ClipboardList size={14} />{count ? `${count} items` : "Build checklist"}</button></td>
                  </>;
                })()}
              </tr>
            ))}</tbody>
          </table>
          {surveys.length === 0 && <div className="empty-state">No surveys match “{search}”.</div>}
        </div>
        <div className="table-footnote"><span>Showing {surveys.length} surveys</span><span>Use facility-approved sources and locally validated workpapers</span></div>
      </div>
      <div className="notice-card"><ShieldCheck size={18} /><div><strong>Configurable workpaper</strong><p>Add the current source, local policy, owner, due date, and notes for every review item. These domain prompts are organizational categories—not Joint Commission or CMS requirements.</p></div></div>
    </>
  );
}

function TracersPage({
  tracers,
  tracerSteps,
  onCreate,
  onUpdate,
  onOpen,
}: {
  tracers: Tracer[];
  tracerSteps: TracerStep[];
  onCreate: () => void;
  onUpdate: (id: string, status: Tracer["status"]) => void;
  onOpen: (tracerId: string) => void;
}) {
  return (
    <>
      <PageHeading eyebrow="TRACER WORKFLOWS" title="Tracers" description="Record journey stages, roles, checkpoints, observations, and follow-up opportunities." action={{ label: "Plan tracer", onClick: onCreate }} />
      <div className="tracer-grid">
        {tracers.map((tracer) => (
          <article className="panel tracer-card" key={tracer.id}>
            <div className="tracer-card-top"><span className="tracer-icon"><Activity size={19} /></span>
              <select aria-label={`Update status for ${tracer.name}`} value={tracer.status} onChange={(event) => {
                const status = event.target.value;
                if (isTracerStatus(status)) onUpdate(tracer.id, status);
              }}><option>Planned</option><option>In progress</option><option>Complete</option></select>
            </div>
            <span className="eyebrow">{tracer.kind.toUpperCase()}</span>
            <h2>{tracer.name}</h2>
            <p>{tracer.department}</p>
            <div className="tracer-observation-count">{tracerSteps.filter((step) => step.tracerId === tracer.id).length} documented checkpoints</div>
            <div className="tracer-card-footer"><span><CalendarDays size={15} /> {dateLabel(tracer.date)}, {new Date(`${tracer.date}T12:00:00`).getFullYear()}</span><button type="button" aria-label={`Open ${tracer.name}`} onClick={() => onOpen(tracer.id)}><ArrowRight size={16} /></button></div>
          </article>
        ))}
        <button type="button" className="new-tracer-card" onClick={onCreate}><span><Plus size={20} /></span><strong>Create a tracer</strong><small>Start with a synthetic or de-identified workflow</small></button>
      </div>
      <div className="notice-card"><ShieldCheck size={18} /><div><strong>Document the process, never the patient</strong><p>Use role-based observations and process checkpoints only. Keep notes free of patient identifiers and PHI. A safety concern should be escalated through your established hospital process.</p></div></div>
    </>
  );
}

function CrosswalkPage({
  entries,
  onCreate,
  onUpdate,
}: {
  entries: CrosswalkEntry[];
  onCreate: () => void;
  onUpdate: (id: string, status: CrosswalkReviewStatus, nextReviewDate: string) => void;
}) {
  return (
    <>
      <PageHeading eyebrow="SOURCE MAPPING" title="CMS crosswalks" description="Map current source citations to local policy and schedule recurring reviews." action={{ label: "Add source mapping", onClick: onCreate }} />
      <div className="source-notice"><FileText size={18} /><p><strong>Map to the source catalog.</strong> Browse CMS regulations in CMS standards and use TJC citation codes to find the current wording in Edition. ReadyRounds stores citations, not Joint Commission standards text. <a className="edition-link" href={jointCommissionEditionUrl} target="_blank" rel="noreferrer">Open Joint Commission Edition <ExternalLink size={12} /></a></p></div>
      <div className="panel table-panel">
        <div className="table-toolbar"><div><strong className="table-title">Requirement mappings</strong><span className="toolbar-subtitle">Source and review status</span></div><button className="button-secondary" type="button"><Filter size={16} /> Filter <ChevronDown size={14} /></button></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Topic</th><th>Department</th><th>CMS source</th><th>TJC citation / local reference</th><th>Review status</th><th>Next review</th></tr></thead>
            <tbody>{entries.map((entry) => (
              <tr key={entry.id}>
                <td><div className="table-primary"><span className="table-icon source-icon"><FileText size={16} /></span><strong>{entry.topic}</strong></div></td>
                <td>{entry.department}</td>
                <td className="source-cell">
                  {entry.sourceUrl ? (
                    <>
                      <a href={entry.sourceUrl} target="_blank" rel="noreferrer">{entry.cmsSource}</a>
                      {entry.revision && <small>Revision: {entry.revision}</small>}
                      {entry.effectiveDate && <small>Revision date: {entry.effectiveDate}</small>}
                    </>
                  ) : entry.cmsSource}
                </td>
                <td className="source-cell">{entry.accreditationSource}{entry.accreditationSource !== "Not mapped" && <a className="edition-link" href={jointCommissionEditionUrl} target="_blank" rel="noreferrer">Open in Edition <ExternalLink size={12} /></a>}{entry.internalPolicyReference && <small>Local policy: {entry.internalPolicyReference}</small>}</td>
                <td><select aria-label={`Review status for ${entry.topic}`} value={entry.reviewStatus} onChange={(event) => {
                  const status = event.target.value;
                  if (isCrosswalkReviewStatus(status)) onUpdate(entry.id, status, entry.nextReviewDate ?? "");
                }}><option>Source needed</option><option>In review</option><option>Current</option></select></td>
                <td><input aria-label={`Next review date for ${entry.topic}`} type="date" value={entry.nextReviewDate ?? ""} onChange={(event) => onUpdate(entry.id, entry.reviewStatus, event.target.value)} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="table-footnote"><span>{entries.length} mappings</span><span>Reviews appear on the readiness calendar; no compliance determination</span></div>
      </div>
    </>
  );
}

function CmsStandardsPage({ catalog }: { catalog: CmsCatalog }) {
  const [query, setQuery] = useState("");
  const [subpart, setSubpart] = useState("");
  const filteredSections = useMemo(() => {
    const searchText = query.trim().toLocaleLowerCase();
    return catalog.sections.filter((section) => (
      (!subpart || cmsSubpart(section.citation) === subpart)
      && (!searchText || `${section.citation} ${section.title} ${section.paragraphs
        .map((paragraph) => `${paragraph.citation} ${paragraph.text}`)
        .join(" ")}`.toLocaleLowerCase().includes(searchText))
    ));
  }, [catalog, query, subpart]);
  const displayedParagraphs = filteredSections.reduce((count, section) => count + cmsParagraphCount(section), 0);

  return (
    <>
      <PageHeading
        eyebrow="FEDERAL REGULATIONS"
        title="CMS Hospital Conditions of Participation"
        description="Browse 42 CFR Part 482, including psychiatric hospital and hospital outpatient provisions."
      />
      <div className="source-notice cms-source-notice">
        <FileText size={18} />
        <p>
          <strong>Official source text.</strong> Captured from the current eCFR on {catalog.retrievedAt}.
          This catalog includes {catalog.sections.length} sections and {catalog.sections
            .reduce((count, section) => count + cmsParagraphCount(section), 0)} regulatory paragraphs.
          It is not CMS surveyor interpretive guidance; determine applicability with your compliance team and
          check the official source for later amendments.{" "}
          <a href={catalog.sourceUrl} target="_blank" rel="noreferrer">Open current eCFR Part 482</a>
        </p>
      </div>
      <section className="panel cms-catalog-panel" aria-label="CMS Hospital Conditions of Participation catalog">
        <div className="table-toolbar cms-catalog-toolbar">
          <div>
            <strong className="table-title">42 CFR Part 482</strong>
            <span className="toolbar-subtitle">Search citations, provisions, and regulatory text</span>
          </div>
          <div className="cms-catalog-filters">
            <label>
              <span className="visually-hidden">Search CMS standards</span>
              <input
                type="search"
                aria-label="Search CMS standards"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search title or requirement"
              />
            </label>
            <label>
              <span className="visually-hidden">Filter by CMS subpart</span>
              <select aria-label="Filter by CMS subpart" value={subpart} onChange={(event) => setSubpart(event.target.value)}>
                <option value="">All subparts</option>
                <option value="A">Subpart A · General Provisions</option>
                <option value="B">Subpart B · Administration</option>
                <option value="C">Subpart C · Basic Hospital Functions</option>
                <option value="D">Subpart D · Optional Hospital Services</option>
                <option value="E">Subpart E · Specialty Hospitals</option>
              </select>
            </label>
          </div>
        </div>
        <div className="cms-standard-list">
          {filteredSections.map((section) => (
            <details className="cms-standard-section" key={section.citation}>
              <summary>
                <span className="cms-standard-summary">
                  <span className="cms-standard-citation">{section.citation}</span>
                  <strong>{section.title}</strong>
                  <span className="cms-standard-count">{cmsParagraphCount(section)} provisions</span>
                </span>
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <div className="cms-standard-body">
                <a className="cms-source-link" href={section.sourceUrl} target="_blank" rel="noreferrer">
                  View current text and amendment history at eCFR
                </a>
                {section.paragraphs.filter((paragraph) => !section.amendmentNotes.includes(paragraph.text)).map((paragraph, index) => (
                  <div className="cms-standard-paragraph" key={`${paragraph.citation}-${index}`}>
                    {paragraph.citation && <strong>{paragraph.citation}</strong>}
                    <p>{paragraph.text}</p>
                  </div>
                ))}
                {section.amendmentNotes.length > 0 && (
                  <div className="cms-amendment-notes">
                    <strong>Amendment history</strong>
                    {section.amendmentNotes.map((note) => <p key={note}>{note}</p>)}
                  </div>
                )}
              </div>
            </details>
          ))}
          {filteredSections.length === 0 && <div className="empty-state">No CMS provisions match this search.</div>}
        </div>
        <div className="table-footnote">
          <span>{filteredSections.length} of {catalog.sections.length} sections · {displayedParagraphs} provisions</span>
          <span>Part 482 includes specialty requirements that may not apply to every hospital.</span>
        </div>
      </section>
    </>
  );
}

function TjcStandardsPage() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [chapters, setChapters] = useState<TjcChapter[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    void import("./tjcCatalog")
      .then(({ listTjcChapters }) => listTjcChapters())
      .then((savedChapters) => { if (active) setChapters(savedChapters); })
      .catch((cause) => {
        if (active) setCatalogError(cause instanceof Error ? cause.message : "Could not load chapters saved in this browser.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const matches = useMemo(() => {
    const searchText = query.trim().toLocaleLowerCase();
    if (!searchText) return [];
    return chapters.flatMap((chapter) => chapter.pages.flatMap((page) => {
      const position = page.text.toLocaleLowerCase().indexOf(searchText);
      if (position < 0) return [];
      const start = Math.max(0, position - 120);
      const end = Math.min(page.text.length, position + searchText.length + 180);
      return [{
        chapterName: chapter.name,
        pageNumber: page.pageNumber,
        snippet: `${start > 0 ? "..." : ""}${page.text.slice(start, end)}${end < page.text.length ? "..." : ""}`,
        text: page.text,
      }];
    }));
  }, [chapters, query]);

  async function importFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (files.length === 0) return;

    setImporting(true);
    setImportMessage(null);
    setImportErrors([]);
    setCatalogError(null);
    let importedCount = 0;
    const failures: string[] = [];

    try {
      const { extractTjcChapter, listTjcChapters, saveTjcChapter } = await import("./tjcCatalog");
      for (const [index, file] of files.entries()) {
        setImportMessage(`Reading ${file.name} (${index + 1} of ${files.length})...`);
        try {
          const chapter = await extractTjcChapter(file);
          await saveTjcChapter(chapter);
          importedCount += 1;
        } catch (cause) {
          failures.push(`${file.name}: ${cause instanceof Error ? cause.message : "Import failed."}`);
        }
      }
      setChapters(await listTjcChapters());
    } catch (cause) {
      setCatalogError(cause instanceof Error ? cause.message : "Could not import or refresh the local chapter catalog.");
    } finally {
      setImporting(false);
      setImportMessage(`${importedCount} of ${files.length} chapter PDF(s) imported.`);
      setImportErrors(failures);
    }
  }

  async function removeChapter(chapter: TjcChapter) {
    if (!window.confirm(`Remove "${chapter.name}" from this browser?`)) return;
    setCatalogError(null);
    try {
      const { deleteTjcChapter } = await import("./tjcCatalog");
      await deleteTjcChapter(chapter.id);
      setChapters((current) => current.filter((item) => item.id !== chapter.id));
    } catch (cause) {
      setCatalogError(cause instanceof Error ? cause.message : "Could not remove the chapter.");
    }
  }

  return (
    <>
      <PageHeading
        eyebrow="LOCAL REFERENCE LIBRARY"
        title="Joint Commission standards"
        description="Import authorized chapter PDFs once, then search standards and EPs in this browser."
      />
      <div className="source-notice tjc-source-notice">
        <BookOpen size={18} />
        <p>
          <strong>Browser-local library.</strong> PDFs are processed on this device; extracted text stays in this browser and is not included in ReadyRounds backups or uploaded to a server. File names become chapter labels, so include the program and edition when importing multiple manuals. Keep the original PDFs securely so you can re-import them if browser data is cleared.{" "}
          <a className="edition-link" href={jointCommissionEditionUrl} target="_blank" rel="noreferrer">Open Joint Commission Edition <ExternalLink size={12} /></a>
        </p>
      </div>
      <section className="panel tjc-catalog-panel" aria-label="Joint Commission chapter catalog">
        <div className="table-toolbar tjc-catalog-toolbar">
          <div>
            <strong className="table-title">Imported chapters</strong>
            <span className="toolbar-subtitle">{chapters.length} chapter PDF(s) saved in this browser</span>
          </div>
          <div className="tjc-catalog-actions">
            <label className="tjc-search">
              <span className="visually-hidden">Search Joint Commission standards</span>
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search Joint Commission standards"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search citation, EP, or wording"
              />
            </label>
            <input
              ref={fileInput}
              className="visually-hidden"
              type="file"
              accept=".pdf,application/pdf"
              multiple
              onChange={(event) => void importFiles(event)}
            />
            <button className="button-primary" type="button" disabled={importing} onClick={() => fileInput.current?.click()}>
              <Upload size={15} />{importing ? "Importing..." : "Import chapter PDFs"}
            </button>
          </div>
        </div>
        {importMessage && <div className="tjc-import-status" role="status">{importMessage}</div>}
        {importErrors.length > 0 && (
          <div className="tjc-import-errors" role="alert">
            <strong>Some files could not be imported:</strong>
            <ul>{importErrors.map((error) => <li key={error}>{error}</li>)}</ul>
          </div>
        )}
        {catalogError && <div className="tjc-import-errors" role="alert">{catalogError}</div>}
        {loading ? (
          <div className="empty-state" role="status">Loading chapters saved in this browser...</div>
        ) : query.trim() ? (
          <div className="tjc-result-list">
            <div className="tjc-result-count">{matches.length} page(s) match “{query.trim()}”{matches.length > 100 ? " · showing first 100" : ""}</div>
            {matches.slice(0, 100).map((match, index) => (
              <details className="tjc-result" key={`${match.chapterName}-${match.pageNumber}-${index}`}>
                <summary>
                  <span><strong>{match.chapterName}</strong> · Page {match.pageNumber}</span>
                  <p>{match.snippet}</p>
                </summary>
                <div className="tjc-result-full-text"><p>{match.text}</p></div>
              </details>
            ))}
            {matches.length === 0 && <div className="empty-state">No imported chapter pages match this search.</div>}
          </div>
        ) : chapters.length > 0 ? (
          <div className="tjc-chapter-list">
            {chapters.map((chapter) => (
              <article className="tjc-chapter-card" key={chapter.id}>
                <div>
                  <strong>{chapter.name}</strong>
                  <span>{chapter.pages.length} text page(s) · Imported {new Date(chapter.importedAt).toLocaleDateString()}</span>
                </div>
                <button className="icon-button danger-icon" type="button" aria-label={`Remove ${chapter.name}`} onClick={() => void removeChapter(chapter)}>
                  <Trash2 size={15} />
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state tjc-empty-state">
            {catalogError
              ? "The local chapter catalog could not be loaded."
              : "No chapters imported yet. Save chapter PDFs from Edition, then select one or more files here."}
          </div>
        )}
        <div className="table-footnote">
          <span>Search results show the chapter and PDF page.</span>
          <span>Verify citations and applicability with your compliance team.</span>
        </div>
      </section>
    </>
  );
}

function cmsSubpart(citation: string): string {
  const sectionNumber = Number(citation.match(/482\.(\d+)/)?.[1] ?? 0);
  if (sectionNumber <= 2) return "A";
  if (sectionNumber <= 15) return "B";
  if (sectionNumber <= 45) return "C";
  if (sectionNumber <= 59) return "D";
  return "E";
}

function cmsParagraphCount(section: CmsCatalog["sections"][number]): number {
  return section.paragraphs.filter((paragraph) => !section.amendmentNotes.includes(paragraph.text)).length;
}

function ActionsPage({
  actions,
  surveys,
  tracers,
  onCreate,
  onUpdate,
}: {
  actions: CorrectiveAction[];
  surveys: Survey[];
  tracers: Tracer[];
  onCreate: () => void;
  onUpdate: (id: string, status: ActionStatus, effectivenessChecked: boolean) => void;
}) {
  return (
    <>
      <PageHeading
        eyebrow="FOLLOW-UP"
        title="Corrective actions"
        description="Record a finding from a survey or tracer, assign an owner, and document the effectiveness check."
        action={{ label: "New finding / action", onClick: onCreate }}
      />
      <div className="panel table-panel">
        <div className="table-toolbar"><div><strong className="table-title">Action tracker</strong><span className="toolbar-subtitle">Open items and follow-up status</span></div><button className="button-secondary" type="button"><Filter size={16} /> Filters <ChevronDown size={14} /></button></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Action</th><th>Department</th><th>Owner</th><th>Due date</th><th>Status</th><th>Effectiveness check</th><th>Update</th></tr></thead>
            <tbody>{actions.map((action) => {
              const sourceName = action.sourceType === "survey"
                ? surveys.find((survey) => survey.id === action.sourceId)?.name
                : action.sourceType === "tracer"
                  ? tracers.find((tracer) => tracer.id === action.sourceId)?.name
                  : undefined;
              return (
              <tr key={action.id}>
                <td><strong>{action.title}</strong>{action.findingSummary && <small className="action-finding-summary">Finding: {action.findingSummary}</small>}{sourceName && <small className="action-finding-summary">From: {sourceName}</small>}</td><td>{action.department}</td><td>{action.owner}</td><td>{dateLabel(action.dueDate)}, {new Date(`${action.dueDate}T12:00:00`).getFullYear()}</td>
                <td><StatusBadge status={action.status} /></td>
                <td>
                  <label className="effectiveness-check">
                    <input
                      type="checkbox"
                      checked={Boolean(action.effectivenessCheckedAt)}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        const status = !checked && action.status === "Complete" ? "In review" : action.status;
                        onUpdate(action.id, status, checked);
                      }}
                    />
                    <span>{action.effectivenessCheckedAt ? "Checked" : "Not checked"}</span>
                  </label>
                </td>
                <td><select aria-label={`Update status for ${action.title}`} value={action.status} onChange={(event) => {
                  const status = event.target.value;
                  if (isActionStatus(status)) {
                    onUpdate(action.id, status, Boolean(action.effectivenessCheckedAt));
                  }
                }}><option>Open</option><option>In review</option><option>Complete</option></select></td>
              </tr>
              );
            })}</tbody>
          </table>
          {actions.length === 0 && (
            <div className="empty-state">
              {surveys.length + tracers.length === 0
                ? "Create a survey or tracer before recording a finding."
                : "No corrective actions have been recorded."}
            </div>
          )}
        </div>
      </div>
      <div className="notice-card"><Check size={18} /><div><strong>Close the loop</strong><p>The app records the effectiveness-check confirmation and time, but does not store supporting evidence. Keep evidence in a hospital-approved system.</p></div></div>
    </>
  );
}

function isActionStatus(value: string): value is ActionStatus {
  return value === "Open" || value === "In review" || value === "Complete";
}

function isSurveyStatus(value: string): value is SurveyStatus {
  return value === "Scheduled" || value === "In progress" || value === "Complete";
}

function isTracerStatus(value: string): value is Tracer["status"] {
  return value === "Planned" || value === "In progress" || value === "Complete";
}

function isCrosswalkReviewStatus(value: string): value is CrosswalkReviewStatus {
  return value === "Source needed" || value === "In review" || value === "Current";
}

function CalendarPage({
  events,
  tasks,
  onEnsurePlan,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
}: {
  events: ReadinessEvent[];
  tasks: ReadinessPlanTask[];
  onEnsurePlan: (year: number) => Promise<void>;
  onCreateTask: (input: Omit<ReadinessPlanTask, "id" | "isCustom">) => Promise<boolean>;
  onUpdateTask: (
    id: string,
    updates: Partial<Pick<ReadinessPlanTask, "title" | "department" | "domain" | "date" | "status" | "owner" | "sourceReference" | "notes">>,
  ) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
}) {
  const currentYear = new Date().getFullYear();
  const defaultYear = new Date().getMonth() >= 9 ? currentYear + 1 : currentYear;
  const [selectedYear, setSelectedYear] = useState(defaultYear);
  const [planLoading, setPlanLoading] = useState(false);
  const [addActivityOpen, setAddActivityOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDepartment, setNewDepartment] = useState("Hospital-wide");
  const [newDomain, setNewDomain] = useState<ReadinessDomain>("Other / local priority");
  const [newDate, setNewDate] = useState(`${defaultYear}-01-15`);

  useEffect(() => {
    let active = true;
    setPlanLoading(true);
    void onEnsurePlan(selectedYear).finally(() => {
      if (active) setPlanLoading(false);
    });
    return () => {
      active = false;
    };
  }, [onEnsurePlan, selectedYear]);

  useEffect(() => {
    setNewDate(`${selectedYear}-01-15`);
  }, [selectedYear]);

  const yearTasks = tasks
    .filter((task) => task.date.startsWith(`${selectedYear}-`))
    .sort((a, b) => a.date.localeCompare(b.date));
  const otherEvents = events
    .filter((event) => event.kind !== "Readiness task" && event.date.startsWith(`${selectedYear}-`))
    .sort((a, b) => a.date.localeCompare(b.date));
  const completeCount = yearTasks.filter((task) => task.status === "Complete" || task.status === "Not applicable").length;
  const quarterNames = ["January–March", "April–June", "July–September", "October–December"];
  const availableYears = Array.from({ length: 5 }, (_, index) => currentYear - 1 + index);

  async function submitActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title || !newDate) return;
    const created = await onCreateTask({
      title,
      department: newDepartment.trim() || "Hospital-wide",
      domain: newDomain,
      date: newDate,
      status: "Not started",
      owner: "",
      sourceReference: "",
      notes: "",
    });
    if (!created) return;
    setNewTitle("");
    setAddActivityOpen(false);
  }

  return (
    <>
      <PageHeading
        eyebrow="YEAR-ROUND READINESS"
        title="Readiness calendar"
        description="A scheduled, editable hospital readiness cadence for inpatient psychiatry, outpatient, and hospital-wide operations."
        action={{ label: addActivityOpen ? "Close form" : "Add activity", onClick: () => setAddActivityOpen((open) => !open) }}
      />
      <div className="calendar-plan-note" role="note">
        <TriangleAlert size={16} />
        <p><strong>Starter planning template.</strong> These suggested activities are not a complete list of legal requirements or a statement of required frequencies. Confirm scope, citations, and timing against current CMS/TJC sources, applicable law, and facility policy.</p>
      </div>
      <div className="calendar-year-toolbar">
        <div><span className="eyebrow">PLAN YEAR</span><strong>{selectedYear} quarterly readiness plan</strong></div>
        <label>
          <span className="sr-only">Select calendar year</span>
          <select value={selectedYear} onChange={(event) => setSelectedYear(Number(event.target.value))}>
            {availableYears.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </label>
        <div className="calendar-year-progress">{completeCount} of {yearTasks.length} activities complete or not applicable</div>
      </div>
      {addActivityOpen && (
        <form className="panel calendar-add-form" onSubmit={(event) => void submitActivity(event)}>
          <div className="panel-heading"><div><h2>Add a readiness activity</h2><p>This activity is stored only in this browser.</p></div></div>
          <div className="calendar-add-fields">
            <label>Activity<input required maxLength={240} value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="e.g. Review a high-risk process" /></label>
            <label>Due date<input required type="date" value={newDate} onChange={(event) => setNewDate(event.target.value)} /></label>
            <label>Readiness domain<select value={newDomain} onChange={(event) => setNewDomain(event.target.value as ReadinessDomain)}>{readinessDomains.map((domain) => <option key={domain} value={domain}>{domain}</option>)}<option value="Other / local priority">Other / local priority</option></select></label>
            <label>Department<input maxLength={120} value={newDepartment} onChange={(event) => setNewDepartment(event.target.value)} /></label>
          </div>
          <button className="button-primary" type="submit"><Plus size={16} />Save activity</button>
        </form>
      )}
      <div className="calendar-quarter-grid">
        {quarterNames.map((name, index) => {
          const quarter = index + 1;
          const quarterTasks = yearTasks.filter((task) => {
            const month = Number(task.date.slice(5, 7));
            return Math.ceil(month / 3) === quarter;
          });
          const quarterDone = quarterTasks.filter((task) => task.status === "Complete" || task.status === "Not applicable").length;
          return (
            <section className="panel calendar-quarter" key={quarter}>
              <div className="calendar-quarter-heading">
                <div><span className="eyebrow">QUARTER {quarter}</span><h2>{name}</h2></div>
                <span>{quarterDone}/{quarterTasks.length} done</span>
              </div>
              {planLoading && quarterTasks.length === 0
                ? <p className="calendar-empty">Loading the starter plan…</p>
                : quarterTasks.length === 0
                  ? <p className="calendar-empty">No activities are scheduled for this quarter yet.</p>
                  : quarterTasks.map((task) => (
                    <CalendarTaskCard
                      key={task.id}
                      task={task}
                      onUpdate={onUpdateTask}
                      onDelete={onDeleteTask}
                    />
                  ))}
            </section>
          );
        })}
      </div>
      <section className="panel calendar-other-events">
        <div className="panel-heading"><div><h2>Other scheduled activities</h2><p>Surveys, tracers, and crosswalk reviews already on your calendar for {selectedYear}.</p></div><span className="calendar-count">{otherEvents.length}</span></div>
        {otherEvents.length === 0
          ? <p className="calendar-empty">No surveys, tracers, or crosswalk review dates are scheduled for this year.</p>
          : otherEvents.map((event) => (
            <div className="calendar-event" key={event.id}>
              <div className="calendar-date"><strong>{dateLabel(event.date).split(" ")[1]}</strong><span>{dateLabel(event.date).split(" ")[0]}</span></div>
              <span className={`event-type ${event.kind.toLowerCase().replace(" ", "-")}`} />
              <div className="event-info"><strong>{event.title}</strong><span>{event.kind} · {event.department}</span></div>
            </div>
          ))}
      </section>
    </>
  );
}

function CalendarTaskCard({
  task,
  onUpdate,
  onDelete,
}: {
  task: ReadinessPlanTask;
  onUpdate: (
    id: string,
    updates: Partial<Pick<ReadinessPlanTask, "title" | "department" | "domain" | "date" | "status" | "owner" | "sourceReference" | "notes">>,
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(task.title);
  const [department, setDepartment] = useState(task.department);
  const [date, setDate] = useState(task.date);
  const [owner, setOwner] = useState(task.owner);
  const [sourceReference, setSourceReference] = useState(task.sourceReference);
  const [notes, setNotes] = useState(task.notes);

  useEffect(() => {
    setTitle(task.title);
    setDepartment(task.department);
    setDate(task.date);
    setOwner(task.owner);
    setSourceReference(task.sourceReference);
    setNotes(task.notes);
  }, [task]);

  function saveField<K extends "title" | "department" | "date" | "owner" | "sourceReference" | "notes">(
    field: K,
    value: ReadinessPlanTask[K],
  ) {
    if (value !== task[field]) void onUpdate(task.id, { [field]: value });
  }

  return (
    <article className={`calendar-task-card${task.status === "Complete" ? " is-complete" : ""}`}>
      <div className="calendar-task-topline">
        <time dateTime={task.date}>{dateLabel(task.date)}</time>
        <span className={`calendar-task-status ${task.status.toLowerCase().replaceAll(" ", "-")}`}>{task.status}</span>
      </div>
      <strong className="calendar-task-title">{task.title}</strong>
      <span className="calendar-task-meta">{task.domain} · {task.department}</span>
      <div className="calendar-task-controls">
        <label>Due date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} onBlur={() => date && saveField("date", date)} /></label>
        <label>Status
          <select value={task.status} onChange={(event) => void onUpdate(task.id, { status: event.target.value as ReadinessPlanTask["status"] })}>
            {["Not started", "In progress", "Needs follow-up", "Complete", "Not applicable"].map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
      </div>
      <details className="calendar-task-details">
        <summary>Edit activity details</summary>
        <div className="calendar-task-detail-fields">
          <label>Activity<input maxLength={240} value={title} onChange={(event) => setTitle(event.target.value)} onBlur={() => saveField("title", title)} /></label>
          <label>Department<input maxLength={120} value={department} onChange={(event) => setDepartment(event.target.value)} onBlur={() => saveField("department", department)} /></label>
          <label>Owner<input maxLength={160} value={owner} onChange={(event) => setOwner(event.target.value)} onBlur={() => saveField("owner", owner)} placeholder="Assign an owner" /></label>
          <label>CMS/TJC or policy citation<input maxLength={240} value={sourceReference} onChange={(event) => setSourceReference(event.target.value)} onBlur={() => saveField("sourceReference", sourceReference)} /></label>
          <label className="calendar-notes-field">Notes<textarea maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} onBlur={() => saveField("notes", notes)} placeholder="Do not enter patient identifiers or PHI." /></label>
        </div>
        {task.isCustom && <button className="calendar-delete-button" type="button" onClick={() => void onDelete(task.id)}><Trash2 size={14} />Delete custom activity</button>}
      </details>
    </article>
  );
}

function PsychiatryPage({
  crosswalk,
  checklistItems,
  surveys,
  tracers,
  actions,
  onNewTracer,
  onNewSurvey,
}: {
  crosswalk: CrosswalkEntry[];
  checklistItems: SurveyChecklistItem[];
  surveys: Survey[];
  tracers: Tracer[];
  actions: CorrectiveAction[];
  onNewTracer: () => void;
  onNewSurvey: () => void;
}) {
  const serviceLineMappings = crosswalk.filter((entry) => entry.department === "Inpatient psychiatry");
  const mappingsNeedingReview = serviceLineMappings.filter((entry) => entry.reviewStatus !== "Current").length;
  return (
    <>
      <PageHeading eyebrow="SERVICE LINE" title="Inpatient psychiatry" description="A dedicated workspace for configurable inpatient behavioral health readiness activities." action={{ label: "Plan psychiatry tracer", onClick: onNewTracer }} />
      <div className="psych-banner"><div className="psych-icon"><HeartPulse size={22} /></div><div><strong>Service-line view</strong><p>Prompts and examples are configurable and illustrative. Validate each source and local policy before use.</p></div><span className="psych-tag">NO PHI</span></div>
      <div className="metric-grid psych-metrics">
        <MetricCard label="Scheduled surveys" value={String(surveys.length).padStart(2, "0")} note="Upcoming service-line reviews" icon={<ClipboardCheck size={17} />} tone="blue" />
        <MetricCard label="Active tracers" value={String(tracers.length).padStart(2, "0")} note="Synthetic/de-identified workflows" icon={<Activity size={17} />} tone="purple" />
        <MetricCard label="Open actions" value={String(actions.filter((action) => action.status !== "Complete").length).padStart(2, "0")} note="Assigned follow-up items" icon={<ListChecks size={17} />} tone="orange" />
        <MetricCard label="Source mappings" value={String(serviceLineMappings.length).padStart(2, "0")} note={`${mappingsNeedingReview} need source review`} icon={<FileCheck2 size={17} />} tone="green" />
      </div>
      <div className="content-grid">
        <section className="panel">
          <div className="panel-heading"><div><h2>Psychiatry review domains</h2><p>Organizational categories, not standards text</p></div><button className="text-button" type="button" onClick={onNewSurvey}><Plus size={15} /> Start survey workpaper</button></div>
          <div className="prompt-list">
            {readinessDomains.filter((domain) => domain.startsWith("Inpatient psychiatry:")).map((domain) => {
              const items = checklistItems.filter((item) => item.domain === domain);
              const complete = items.filter((item) => item.status === "Complete").length;
              return <div className="prompt-row" key={domain}><span><ClipboardCheck size={16} /></span><strong>{domain.replace("Inpatient psychiatry: ", "")}</strong><span className="prompt-status">{items.length ? `${complete}/${items.length} complete` : "No local items"}</span></div>;
            })}
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading"><div><h2>Current service-line work</h2><p>Survey and tracer activity</p></div></div>
          <div className="psy-work-list">
            {[...surveys.map((item) => ({ name: item.name, type: "Mock survey", date: item.date })), ...tracers.map((item) => ({ name: item.name, type: "Tracer", date: item.date }))].map((item) => <div className="psy-work-item" key={item.name}><span className="psy-work-icon"><FileCheck2 size={16} /></span><div><strong>{item.name}</strong><span>{item.type} · {dateLabel(item.date)}</span></div><ArrowRight size={15} /></div>)}
            {surveys.length + tracers.length === 0 && <div className="empty-state">No service-line activities scheduled.</div>}
          </div>
        </section>
      </div>
    </>
  );
}

function StatusBadge({ status }: { status: string }) {
  const className = status.toLowerCase().replaceAll(" ", "-");
  return <span className={`status-badge ${className}`}><span />{status}</span>;
}

function CreateDialog({
  kind,
  onClose,
  onCreate,
}: {
  kind: "survey" | "tracer";
  onClose: () => void;
  onCreate: (name: string, department: string, date: string, tracerKind?: Tracer["kind"]) => void | Promise<void>;
}) {
  const [name, setName] = useState("");
  const [department, setDepartment] = useState("Inpatient psychiatry");
  const [tracerKind, setTracerKind] = useState<Tracer["kind"]>("Care journey");
  const [date, setDate] = useState(() => {
    const defaultDate = new Date();
    defaultDate.setDate(defaultDate.getDate() + 14);
    return defaultDate.toISOString().slice(0, 10);
  });
  const title = kind === "survey" ? "Plan a mock survey" : "Plan a tracer";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onCreate(name.trim(), department, date, kind === "tracer" ? tracerKind : undefined);
  }
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <div className="dialog-header"><div><span className="dialog-icon">{kind === "survey" ? <ClipboardCheck size={18} /> : <Activity size={18} />}</span><div><h2 id="dialog-title">{title}</h2><p>Create a local readiness activity</p></div></div><button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div>
        <form onSubmit={submit}>
          <label>Activity name<input required pattern=".*\S.*" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder={kind === "survey" ? "e.g. Quarterly readiness sweep" : "e.g. Medication handoff"} /></label>
          <label>Facility type / service area<select value={department} onChange={(event) => setDepartment(event.target.value)}>{facilityAreaOptions.map((area) => <option key={area}>{area}</option>)}</select></label>
          {kind === "tracer" && <label>Tracer type<select value={tracerKind} onChange={(event) => setTracerKind(event.target.value as Tracer["kind"])}><option>Care journey</option><option>System tracer</option></select></label>}
          <label>Scheduled date<input required type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <div className="dialog-warning"><TriangleAlert size={15} /><span>Do not add patient names, identifiers, or PHI to activity details.</span></div>
          <div className="dialog-actions"><button className="button-secondary" type="button" onClick={onClose}>Cancel</button><button className="button-primary" type="submit"><Plus size={16} /> Create activity</button></div>
        </form>
      </section>
    </div>
  );
}

function SurveyChecklistDialog({
  survey,
  items,
  onClose,
  onAdd,
  onUpdate,
  onDelete,
}: {
  survey: Survey;
  items: SurveyChecklistItem[];
  onClose: () => void;
  onAdd: (item: Omit<SurveyChecklistItem, "id">) => void | Promise<void>;
  onUpdate: (id: string, updates: Pick<SurveyChecklistItem, "domain" | "prompt" | "status" | "owner" | "dueDate" | "sourceReference" | "policyReference" | "notes">) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
}) {
  const [domain, setDomain] = useState<SurveyChecklistItem["domain"]>("Environment of care");
  const [prompt, setPrompt] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onAdd({
      surveyId: survey.id,
      domain,
      prompt: prompt.trim(),
      status: "Not started",
      owner: "",
      dueDate: "",
      sourceReference: "",
      policyReference: "",
      notes: "",
    });
    setPrompt("");
  }

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="dialog execution-dialog" role="dialog" aria-modal="true" aria-labelledby="checklist-dialog-title">
        <div className="dialog-header">
          <div><span className="dialog-icon"><ClipboardList size={18} /></span><div><h2 id="checklist-dialog-title">Survey workpaper</h2><p>{survey.name} · {survey.department} · {dateLabel(survey.date)}</p></div></div>
          <button className="icon-button" type="button" aria-label="Close checklist" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="execution-summary">
          <strong>{items.filter((item) => item.status === "Complete").length} / {items.length} checklist items complete</strong>
          <span>Survey progress and status update from this workpaper.</span>
        </div>
        <form className="inline-create-form" onSubmit={submit}>
          <label>Readiness domain<select value={domain} onChange={(event) => setDomain(event.target.value as SurveyChecklistItem["domain"])}>
            {readinessDomains.map((item) => <option key={item}>{item}</option>)}
            <option>Other / local priority</option>
          </select></label>
          <label>Locally approved review prompt<input required maxLength={500} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Write the work item using your approved source" /></label>
          <button className="button-primary" type="submit"><Plus size={15} /> Add item</button>
        </form>
        <div className="workpaper-list">
          {items.map((item) => <ChecklistItemEditor key={item.id} item={item} onSave={onUpdate} onDelete={onDelete} />)}
          {items.length === 0 && <div className="empty-state">No checklist items yet. Add your locally verified prompts above.</div>}
        </div>
        <div className="dialog-warning"><TriangleAlert size={15} /><span>Domain names are organizational groupings, not standards. Use citations and prompt text your organization is authorized to use. Never record patient-identifying details.</span></div>
      </section>
    </div>
  );
}

function ChecklistItemEditor({
  item,
  onSave,
  onDelete,
}: {
  item: SurveyChecklistItem;
  onSave: (id: string, updates: Pick<SurveyChecklistItem, "domain" | "prompt" | "status" | "owner" | "dueDate" | "sourceReference" | "policyReference" | "notes">) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
}) {
  const [domain, setDomain] = useState(item.domain);
  const [prompt, setPrompt] = useState(item.prompt);
  const [status, setStatus] = useState(item.status);
  const [owner, setOwner] = useState(item.owner);
  const [dueDate, setDueDate] = useState(item.dueDate);
  const [sourceReference, setSourceReference] = useState(item.sourceReference);
  const [policyReference, setPolicyReference] = useState(item.policyReference);
  const [notes, setNotes] = useState(item.notes);
  const [saved, setSaved] = useState(true);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onSave(item.id, { domain, prompt, status, owner, dueDate, sourceReference, policyReference, notes });
    setSaved(true);
  }

  return (
    <form className="workpaper-item" onChange={() => setSaved(false)} onSubmit={save}>
      <div className="workpaper-item-heading"><span className="eyebrow">EDIT WORKPAPER ITEM</span><button className="icon-button danger-icon" type="button" aria-label={`Delete ${item.prompt}`} onClick={() => {
        if (window.confirm("Remove this checklist item?")) void onDelete(item.id);
      }}><Trash2 size={15} /></button></div>
      <div className="field-grid">
        <label>Readiness domain<select value={domain} onChange={(event) => setDomain(event.target.value as SurveyChecklistItem["domain"])}>{readinessDomains.map((value) => <option key={value}>{value}</option>)}<option>Other / local priority</option></select></label>
        <label className="field-span">Approved review prompt<input required maxLength={500} value={prompt} onChange={(event) => setPrompt(event.target.value)} /></label>
        <label>Status<select value={status} onChange={(event) => setStatus(event.target.value as SurveyChecklistItem["status"])}><option>Not started</option><option>In progress</option><option>Needs follow-up</option><option>Complete</option></select></label>
        <label>Owner / role<input maxLength={160} value={owner} onChange={(event) => setOwner(event.target.value)} placeholder="Role, not patient name" /></label>
        <label>Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
        <label className="source-reference-field">TJC / CMS citation<input maxLength={240} value={sourceReference} onChange={(event) => setSourceReference(event.target.value)} placeholder="Standard / EP code or CMS citation" /><a className="edition-link" href={jointCommissionEditionUrl} target="_blank" rel="noreferrer">Open Joint Commission Edition <ExternalLink size={12} /></a></label>
        <label>Local policy reference<input maxLength={240} value={policyReference} onChange={(event) => setPolicyReference(event.target.value)} placeholder="Policy ID or title" /></label>
        <label className="field-span">Process-only notes<textarea maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="No names, identifiers, or case details" /></label>
      </div>
      <div className="item-save-row"><span>{saved ? "Saved in this browser" : "Unsaved changes"}</span><button className="button-secondary" type="submit" disabled={saved}>Save item</button></div>
    </form>
  );
}

function TracerRunDialog({
  tracer,
  steps,
  onClose,
  onAdd,
  onUpdate,
  onDelete,
  onUpdateStatus,
}: {
  tracer: Tracer;
  steps: TracerStep[];
  onClose: () => void;
  onAdd: (step: Omit<TracerStep, "id" | "sequence">) => void | Promise<void>;
  onUpdate: (id: string, updates: Pick<TracerStep, "stage" | "department" | "role" | "checkpoint" | "outcome" | "notes" | "sourceReference" | "policyReference">) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
  onUpdateStatus: (id: string, status: Tracer["status"]) => void | Promise<void>;
}) {
  const [stage, setStage] = useState("");
  const [department, setDepartment] = useState(tracer.department);
  const [role, setRole] = useState("");
  const [checkpoint, setCheckpoint] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onAdd({
      tracerId: tracer.id,
      stage: stage.trim(),
      department: department.trim(),
      role: role.trim(),
      checkpoint: checkpoint.trim(),
      outcome: "Not assessed",
      notes: "",
      sourceReference: "",
      policyReference: "",
    });
    setStage("");
    setRole("");
    setCheckpoint("");
  }

  const assessed = steps.length > 0 && steps.every((step) => step.outcome !== "Not assessed");

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="dialog execution-dialog" role="dialog" aria-modal="true" aria-labelledby="tracer-dialog-title">
        <div className="dialog-header">
          <div><span className="dialog-icon"><Activity size={18} /></span><div><h2 id="tracer-dialog-title">Tracer workpaper</h2><p>{tracer.name} · {tracer.department} · {dateLabel(tracer.date)}</p></div></div>
          <button className="icon-button" type="button" aria-label="Close tracer" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="execution-summary">
          <strong>{steps.length} documented checkpoints</strong>
          <span>Complete requires at least one checkpoint with a recorded outcome.</span>
          <select aria-label={`Tracer status for ${tracer.name}`} value={tracer.status} onChange={(event) => {
            const status = event.target.value;
            if (isTracerStatus(status)) void onUpdateStatus(tracer.id, status);
          }}><option>Planned</option><option>In progress</option><option>Complete</option></select>
        </div>
        <form className="inline-create-form tracer-step-create" onSubmit={submit}>
          <label>Journey stage<input required maxLength={100} value={stage} onChange={(event) => setStage(event.target.value)} placeholder="e.g. Handoff" /></label>
          <label>Department<input required maxLength={120} value={department} onChange={(event) => setDepartment(event.target.value)} /></label>
          <label>Staff role<input maxLength={120} value={role} onChange={(event) => setRole(event.target.value)} placeholder="Role only" /></label>
          <label>Process checkpoint<input required maxLength={500} value={checkpoint} onChange={(event) => setCheckpoint(event.target.value)} placeholder="What process should be observed?" /></label>
          <button className="button-primary" type="submit"><Plus size={15} /> Add checkpoint</button>
        </form>
        <div className="workpaper-list">
          {[...steps].sort((a, b) => a.sequence - b.sequence).map((step) => <TracerStepEditor key={step.id} step={step} onSave={onUpdate} onDelete={onDelete} />)}
          {steps.length === 0 && <div className="empty-state">No checkpoints documented. Add process stages for the tracer journey.</div>}
        </div>
        {!assessed && steps.length > 0 && <div className="dialog-warning"><TriangleAlert size={15} /><span>Record an outcome for each checkpoint before completing the tracer.</span></div>}
        <div className="dialog-warning"><TriangleAlert size={15} /><span>Use role-based, process-only notes. Do not record patient identifiers or PHI. Escalate safety concerns through hospital procedures.</span></div>
      </section>
    </div>
  );
}

function TracerStepEditor({
  step,
  onSave,
  onDelete,
}: {
  step: TracerStep;
  onSave: (id: string, updates: Pick<TracerStep, "stage" | "department" | "role" | "checkpoint" | "outcome" | "notes" | "sourceReference" | "policyReference">) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
}) {
  const [stage, setStage] = useState(step.stage);
  const [department, setDepartment] = useState(step.department);
  const [role, setRole] = useState(step.role);
  const [checkpoint, setCheckpoint] = useState(step.checkpoint);
  const [outcome, setOutcome] = useState(step.outcome);
  const [notes, setNotes] = useState(step.notes);
  const [sourceReference, setSourceReference] = useState(step.sourceReference);
  const [policyReference, setPolicyReference] = useState(step.policyReference);
  const [saved, setSaved] = useState(true);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onSave(step.id, { stage, department, role, checkpoint, outcome, notes, sourceReference, policyReference });
    setSaved(true);
  }

  return (
    <form className="workpaper-item" onChange={() => setSaved(false)} onSubmit={save}>
      <div className="workpaper-item-heading"><span className="eyebrow">CHECKPOINT {step.sequence}</span><button className="icon-button danger-icon" type="button" aria-label={`Delete checkpoint ${step.sequence}`} onClick={() => {
        if (window.confirm("Remove this tracer checkpoint?")) void onDelete(step.id);
      }}><Trash2 size={15} /></button></div>
      <div className="field-grid">
        <label>Journey stage<input required maxLength={100} value={stage} onChange={(event) => setStage(event.target.value)} /></label>
        <label>Department<input required maxLength={120} value={department} onChange={(event) => setDepartment(event.target.value)} /></label>
        <label>Staff role<input maxLength={120} value={role} onChange={(event) => setRole(event.target.value)} /></label>
        <label>Outcome<select value={outcome} onChange={(event) => setOutcome(event.target.value as TracerStep["outcome"])}><option>Not assessed</option><option>As expected</option><option>Opportunity</option><option>Safety concern</option></select></label>
        <label className="field-span">Process checkpoint<input required maxLength={500} value={checkpoint} onChange={(event) => setCheckpoint(event.target.value)} /></label>
        <label className="source-reference-field">TJC / CMS citation<input maxLength={240} value={sourceReference} onChange={(event) => setSourceReference(event.target.value)} placeholder="Standard / EP code or CMS citation" /><a className="edition-link" href={jointCommissionEditionUrl} target="_blank" rel="noreferrer">Open Joint Commission Edition <ExternalLink size={12} /></a></label>
        <label>Local policy reference<input maxLength={240} value={policyReference} onChange={(event) => setPolicyReference(event.target.value)} placeholder="Policy ID or title" /></label>
        <label className="field-span">Process-only notes<textarea maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="No names, identifiers, or case details" /></label>
      </div>
      <div className="item-save-row"><span>{saved ? "Saved in this browser" : "Unsaved changes"}</span><button className="button-secondary" type="submit" disabled={saved}>Save checkpoint</button></div>
    </form>
  );
}

function CreateActionDialog({
  surveys,
  tracers,
  onClose,
  onCreate,
}: {
  surveys: Survey[];
  tracers: Tracer[];
  onClose: () => void;
  onCreate: (input: {
    sourceType: "survey" | "tracer";
    sourceId: string;
    summary: string;
    title: string;
    department: string;
    owner: string;
    dueDate: string;
  }) => void | Promise<void>;
}) {
  const [sourceType, setSourceType] = useState<"survey" | "tracer">(
    surveys.length > 0 ? "survey" : "tracer",
  );
  const [sourceId, setSourceId] = useState(surveys[0]?.id ?? tracers[0]?.id ?? "");
  const [summary, setSummary] = useState("");
  const [title, setTitle] = useState("");
  const [department, setDepartment] = useState("Inpatient psychiatry");
  const [owner, setOwner] = useState("");
  const [dueDate, setDueDate] = useState(() => {
    const defaultDate = new Date();
    defaultDate.setDate(defaultDate.getDate() + 30);
    return defaultDate.toISOString().slice(0, 10);
  });
  const sources = sourceType === "survey" ? surveys : tracers;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sourceId) return;
    onCreate({
      sourceType,
      sourceId,
      summary: summary.trim(),
      title: title.trim(),
      department,
      owner: owner.trim(),
      dueDate,
    });
  }

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="action-dialog-title">
        <div className="dialog-header">
          <div><span className="dialog-icon"><ListChecks size={18} /></span><div><h2 id="action-dialog-title">Record a finding and action</h2><p>Link it to an existing survey or tracer.</p></div></div>
          <button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button>
        </div>
        <form onSubmit={submit}>
          <label>Finding from<select value={sourceType} onChange={(event) => {
            const nextType = event.target.value as "survey" | "tracer";
            setSourceType(nextType);
            setSourceId(nextType === "survey" ? surveys[0]?.id ?? "" : tracers[0]?.id ?? "");
          }}><option value="survey">Mock survey</option><option value="tracer">Tracer</option></select></label>
          <label>Survey or tracer<select required value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
            <option value="" disabled>Select an activity</option>
            {sources.map((source) => <option value={source.id} key={source.id}>{source.name} · {source.department}</option>)}
          </select></label>
          <label>Finding summary<textarea required maxLength={240} value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="Describe the process gap without patient identifiers" /></label>
          <label>Corrective action<input required pattern=".*\S.*" maxLength={240} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Describe the corrective action" /></label>
          <label>Facility type / service area<select value={department} onChange={(event) => setDepartment(event.target.value)}>{facilityAreaOptions.map((area) => <option key={area}>{area}</option>)}</select></label>
          <label>Owner or role<input required pattern=".*\S.*" maxLength={160} value={owner} onChange={(event) => setOwner(event.target.value)} placeholder="e.g. Unit leadership" /></label>
          <label>Due date<input required type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
          <div className="dialog-warning"><TriangleAlert size={15} /><span>Do not include patient names, identifiers, or PHI in findings or actions.</span></div>
          <div className="dialog-actions"><button className="button-secondary" type="button" onClick={onClose}>Cancel</button><button className="button-primary" type="submit" disabled={!sourceId}><Plus size={16} /> Save finding and action</button></div>
        </form>
      </section>
    </div>
  );
}

function CreateCrosswalkDialog({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (
    topic: string,
    department: string,
    sourceReference: string,
    sourceUrl: string,
    revision: string,
    effectiveDate: string,
    accreditationSource: string,
    accreditationAuthorized: boolean,
    internalPolicyReference: string,
    nextReviewDate: string,
  ) => void;
}) {
  const [topic, setTopic] = useState("");
  const [department, setDepartment] = useState("Hospital-wide");
  const [sourceReference, setSourceReference] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [revision, setRevision] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [accreditationSource, setAccreditationSource] = useState("");
  const [accreditationAuthorized, setAccreditationAuthorized] = useState(false);
  const [internalPolicyReference, setInternalPolicyReference] = useState("");
  const [nextReviewDate, setNextReviewDate] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onCreate(
      topic.trim(),
      department,
      sourceReference.trim(),
      sourceUrl.trim(),
      revision.trim(),
      effectiveDate,
      accreditationSource.trim(),
      accreditationAuthorized,
      internalPolicyReference.trim(),
      nextReviewDate,
    );
  }

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="crosswalk-dialog-title">
        <div className="dialog-header">
          <div><span className="dialog-icon"><FileCheck2 size={18} /></span><div><h2 id="crosswalk-dialog-title">Add a source mapping</h2><p>Record a citation; validate it before relying on the mapping.</p></div></div>
          <button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button>
        </div>
        <form onSubmit={submit}>
          <label>Topic<input required pattern=".*\S.*" maxLength={120} value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="e.g. Emergency preparedness" /></label>
          <label>Facility type / service area<select value={department} onChange={(event) => setDepartment(event.target.value)}>{facilityAreaOptions.map((area) => <option key={area}>{area}</option>)}</select></label>
          <label>CMS citation/reference<input required pattern=".*\S.*" maxLength={120} value={sourceReference} onChange={(event) => setSourceReference(event.target.value)} placeholder="Source title and section/reference" /></label>
          <label>Public source URL<input required type="url" pattern="https://.*" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="https://www.cms.gov/..." /></label>
          <label>Revision or version<input maxLength={80} value={revision} onChange={(event) => setRevision(event.target.value)} placeholder="Publication/revision identifier" /></label>
          <label>Effective or revision date<input type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} /></label>
          <label>Local policy / procedure reference<input maxLength={240} value={internalPolicyReference} onChange={(event) => setInternalPolicyReference(event.target.value)} placeholder="Internal document ID or title; do not upload policy text" /></label>
          <label>Next source review date<input type="date" value={nextReviewDate} onChange={(event) => setNextReviewDate(event.target.value)} /></label>
          <label className="source-reference-field">TJC standard / EP citation (code only)<input maxLength={120} value={accreditationSource} onChange={(event) => setAccreditationSource(event.target.value)} placeholder="e.g. APR.01.01.01" /><a className="edition-link" href={jointCommissionEditionUrl} target="_blank" rel="noreferrer">Open Joint Commission Edition <ExternalLink size={12} /></a></label>
          {accreditationSource.trim() && (
            <label className="authorization-confirmation">
              <input
                type="checkbox"
                required
                checked={accreditationAuthorized}
                onChange={(event) => setAccreditationAuthorized(event.target.checked)}
              />
              I confirm the hospital is authorized to use this reference.
            </label>
          )}
          <div className="dialog-warning"><TriangleAlert size={15} /><span>Do not paste proprietary standards or patient information. This citation is unverified until reviewed by your compliance team.</span></div>
          <div className="dialog-actions"><button className="button-secondary" type="button" onClick={onClose}>Cancel</button><button className="button-primary" type="submit"><Plus size={16} /> Add citation</button></div>
        </form>
      </section>
    </div>
  );
}

export default App;
