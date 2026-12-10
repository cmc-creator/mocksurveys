import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Download,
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
  Upload,
  Users,
  X,
} from "lucide-react";
import { createLocalReadinessStore, type ReadinessSnapshot } from "./localStore";
import type {
  ActionStatus,
  CorrectiveAction,
  CrosswalkEntry,
  ReadinessEvent,
  Survey,
  SurveyStatus,
  Tracer,
} from "./types";

type Page =
  | "overview"
  | "surveys"
  | "tracers"
  | "crosswalks"
  | "actions"
  | "calendar"
  | "psychiatry";

type Theme = "light" | "dark";
const themeStorageKey = "readyrounds.theme";

const navigation: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "surveys", label: "Mock surveys", icon: ClipboardCheck },
  { id: "tracers", label: "Tracers", icon: Activity },
  { id: "crosswalks", label: "CMS crosswalks", icon: FileCheck2 },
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
  const [surveys, setSurveys] = useState<Survey[]>([]);
  const [tracers, setTracers] = useState<Tracer[]>([]);
  const [actions, setActions] = useState<CorrectiveAction[]>([]);
  const [crosswalk, setCrosswalk] = useState<CrosswalkEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [reloadCounter, setReloadCounter] = useState(0);
  const [dialog, setDialog] = useState<"survey" | "tracer" | null>(null);
  const [actionDialogOpen, setActionDialogOpen] = useState(false);
  const [showCrosswalkDialog, setShowCrosswalkDialog] = useState(false);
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
    ],
    [surveys, tracers],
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
  }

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

  async function createTracer(name: string, department: string, date: string) {
    setOperationError(null);
    try {
      const tracer = await api.createTracer(name, department, date);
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
      );
      setCrosswalk((current) => [entry, ...current]);
      setShowCrosswalkDialog(false);
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : "Could not create the mapping.");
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
                  search={search}
                  onSearch={setSearch}
                  onCreate={() => setDialog("survey")}
                  onUpdate={updateSurvey}
                />
              )}
              {page === "tracers" && (
                <TracersPage
                  tracers={tracers}
                  onCreate={() => setDialog("tracer")}
                  onUpdate={updateTracer}
                />
              )}
              {page === "crosswalks" && <CrosswalkPage entries={crosswalk} onCreate={() => setShowCrosswalkDialog(true)} />}
              {page === "actions" && (
                <ActionsPage
                  actions={actions}
                  surveys={surveys}
                  tracers={tracers}
                  onCreate={() => setActionDialogOpen(true)}
                  onUpdate={updateAction}
                />
              )}
              {page === "calendar" && <CalendarPage events={events} />}
              {page === "psychiatry" && (
                <PsychiatryPage
                  crosswalk={crosswalk}
                  surveys={surveys.filter((survey) => survey.department === "Inpatient psychiatry")}
                  tracers={tracers.filter((tracer) => tracer.department === "Inpatient psychiatry")}
                  actions={actions.filter((action) => action.department === "Inpatient psychiatry")}
                  onNewTracer={() => setDialog("tracer")}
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
  search,
  onSearch,
  onCreate,
  onUpdate,
}: {
  surveys: Survey[];
  search: string;
  onSearch: (value: string) => void;
  onCreate: () => void;
  onUpdate: (id: string, status: SurveyStatus, progress: number) => void;
}) {
  return (
    <>
      <PageHeading eyebrow="SURVEY MANAGEMENT" title="Mock surveys" description="Schedule reviews and manually track progress; no requirements checklist is configured." action={{ label: "New mock survey", onClick: onCreate }} />
      <div className="panel table-panel">
        <div className="table-toolbar">
          <div className="filter-search"><Search size={17} /><input aria-label="Search surveys" placeholder="Search surveys or departments" value={search} onChange={(event) => onSearch(event.target.value)} /></div>
          <button className="button-secondary" type="button"><Filter size={16} /> Filters <ChevronDown size={14} /></button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Survey</th><th>Department</th><th>Scheduled date</th><th>Progress</th><th>Status</th></tr></thead>
            <tbody>{surveys.map((survey) => (
              <tr key={survey.id}>
                <td><div className="table-primary"><span className="table-icon"><ClipboardCheck size={16} /></span><strong>{survey.name}</strong></div></td>
                <td>{survey.department}</td>
                <td>{dateLabel(survey.date)}, {new Date(`${survey.date}T12:00:00`).getFullYear()}</td>
                <td>
                  <div className="survey-progress-editor">
                    <div className="table-progress"><div className="mini-track"><span style={{ width: `${survey.progress}%` }} /></div>{survey.progress}%</div>
                    <select aria-label={`Update progress for ${survey.name}`} value={survey.progress} onChange={(event) => {
                      const progress = Number(event.target.value);
                      const status = survey.status === "Complete" && progress < 100 ? "In progress" : survey.status;
                      onUpdate(survey.id, status, progress);
                    }}>
                      {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((progress) => <option value={progress} key={progress}>{progress}%</option>)}
                    </select>
                  </div>
                </td>
                <td><select aria-label={`Update status for ${survey.name}`} value={survey.status} onChange={(event) => {
                  const status = event.target.value;
                  if (isSurveyStatus(status)) onUpdate(survey.id, status, survey.progress);
                }}><option>Scheduled</option><option>In progress</option><option>Complete</option></select></td>
              </tr>
            ))}</tbody>
          </table>
          {surveys.length === 0 && <div className="empty-state">No surveys match “{search}”.</div>}
        </div>
        <div className="table-footnote"><span>Showing {surveys.length} surveys</span><span>Loaded from the configured facility database</span></div>
      </div>
      <div className="notice-card"><ShieldCheck size={18} /><div><strong>Progress is manually maintained</strong><p>No standards checklist or survey observation form is configured in this build. Validate your local content before using these progress values.</p></div></div>
    </>
  );
}

function TracersPage({
  tracers,
  onCreate,
  onUpdate,
}: {
  tracers: Tracer[];
  onCreate: () => void;
  onUpdate: (id: string, status: Tracer["status"]) => void;
}) {
  return (
    <>
      <PageHeading eyebrow="TRACER WORKFLOWS" title="Tracers" description="Schedule a tracer and track its status without entering patient identifiers." action={{ label: "Plan tracer", onClick: onCreate }} />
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
            <div className="tracer-card-footer"><span><CalendarDays size={15} /> {dateLabel(tracer.date)}, {new Date(`${tracer.date}T12:00:00`).getFullYear()}</span><button type="button" aria-label={`Open ${tracer.name}`}><ArrowRight size={16} /></button></div>
          </article>
        ))}
        <button type="button" className="new-tracer-card" onClick={onCreate}><span><Plus size={20} /></span><strong>Create a tracer</strong><small>Start with a synthetic or de-identified workflow</small></button>
      </div>
      <div className="notice-card"><ShieldCheck size={18} /><div><strong>Keep tracer examples privacy-safe</strong><p>This build tracks tracer schedules and status; detailed tracer prompts and observations are not implemented. Do not include patient identifiers or PHI.</p></div></div>
    </>
  );
}

function CrosswalkPage({
  entries,
  onCreate,
}: {
  entries: CrosswalkEntry[];
  onCreate: () => void;
}) {
  return (
    <>
      <PageHeading eyebrow="SOURCE MAPPING" title="CMS crosswalks" description="Link source requirements to internal policies, evidence, and survey activities." action={{ label: "Add source mapping", onClick: onCreate }} />
      <div className="source-notice"><FileText size={18} /><p><strong>Source-controlled content.</strong> No authoritative requirement text is included. Add citations from current public CMS sources and use accreditation content only when your organization has permission to use it.</p></div>
      <div className="panel table-panel">
        <div className="table-toolbar"><div><strong className="table-title">Requirement mappings</strong><span className="toolbar-subtitle">Source and review status</span></div><button className="button-secondary" type="button"><Filter size={16} /> Filter <ChevronDown size={14} /></button></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Topic</th><th>Department</th><th>CMS source</th><th>Accreditation content</th><th>Review status</th></tr></thead>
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
                <td className="source-cell">{entry.accreditationSource}</td>
                <td><StatusBadge status={entry.reviewStatus} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="table-footnote"><span>{entries.length} mappings</span><span>Not an official interpretation or compliance determination</span></div>
      </div>
    </>
  );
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

function CalendarPage({ events }: { events: ReadinessEvent[] }) {
  const sortedEvents = [...events].sort((a, b) => a.date.localeCompare(b.date));
  const currentDate = new Date();
  const monthLabel = currentDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const thisMonthCount = events.filter((event) => {
    const date = new Date(`${event.date}T12:00:00`);
    return date.getFullYear() === currentDate.getFullYear() && date.getMonth() === currentDate.getMonth();
  }).length;
  return (
    <>
      <PageHeading eyebrow="YEAR-ROUND READINESS" title="Readiness calendar" description="Coordinate mock surveys, tracers, and content reviews across the year." />
      <div className="calendar-layout">
        <div className="panel calendar-list-panel">
          <div className="panel-heading"><div><h2>{monthLabel}</h2><p>{events.length} scheduled readiness activities</p></div><button className="button-secondary" type="button"><CalendarDays size={16} /> Month <ChevronDown size={14} /></button></div>
          {sortedEvents.map((event) => (
            <div className="calendar-event" key={event.id}>
              <div className="calendar-date"><strong>{dateLabel(event.date).split(" ")[1]}</strong><span>{dateLabel(event.date).split(" ")[0]}</span></div>
              <span className={`event-type ${event.kind.toLowerCase().replace(" ", "-")}`} />
              <div className="event-info"><strong>{event.title}</strong><span>{event.kind} · {event.department}</span></div>
              <button type="button" aria-label={`Open ${event.title}`}><ArrowRight size={16} /></button>
            </div>
          ))}
        </div>
        <aside className="calendar-side">
          <div className="panel month-card"><span className="eyebrow">THIS MONTH</span><strong>{monthLabel}</strong><div className="month-number">{thisMonthCount} <span>activities</span></div><p>Keep a steady cadence of reviews between survey cycles.</p></div>
          <div className="panel calendar-tip"><div className="tip-icon"><Users size={18} /></div><strong>Spread the work</strong><p>Assign activities across departments to maintain year-round engagement.</p></div>
        </aside>
      </div>
    </>
  );
}

function PsychiatryPage({
  crosswalk,
  surveys,
  tracers,
  actions,
  onNewTracer,
}: {
  crosswalk: CrosswalkEntry[];
  surveys: Survey[];
  tracers: Tracer[];
  actions: CorrectiveAction[];
  onNewTracer: () => void;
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
          <div className="panel-heading"><div><h2>Configurable review prompts</h2><p>Illustrative topics; not a standards checklist</p></div><button className="text-button" type="button"><Settings2 size={15} /> Configure</button></div>
          <div className="prompt-list">
            {["Admission and initial assessment workflow", "Care-plan review and interdisciplinary handoffs", "Medication process and reconciliation", "Environment and safety-rounding workflow", "Discharge coordination and follow-up"].map((item) => <div className="prompt-row" key={item}><span><ClipboardCheck size={16} /></span><strong>{item}</strong><span className="prompt-status">Needs local source</span></div>)}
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
  onCreate: (name: string, department: string, date: string) => void | Promise<void>;
}) {
  const [name, setName] = useState("");
  const [department, setDepartment] = useState("Inpatient psychiatry");
  const [date, setDate] = useState(() => {
    const defaultDate = new Date();
    defaultDate.setDate(defaultDate.getDate() + 14);
    return defaultDate.toISOString().slice(0, 10);
  });
  const title = kind === "survey" ? "Plan a mock survey" : "Plan a tracer";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onCreate(name.trim(), department, date);
  }
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <div className="dialog-header"><div><span className="dialog-icon">{kind === "survey" ? <ClipboardCheck size={18} /> : <Activity size={18} />}</span><div><h2 id="dialog-title">{title}</h2><p>Create a synthetic readiness activity</p></div></div><button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div>
        <form onSubmit={submit}>
          <label>Activity name<input required pattern=".*\S.*" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder={kind === "survey" ? "e.g. Quarterly readiness sweep" : "e.g. Medication handoff"} /></label>
          <label>Department<select value={department} onChange={(event) => setDepartment(event.target.value)}><option>Inpatient psychiatry</option><option>Hospital-wide</option><option>Pharmacy</option><option>Emergency services</option><option>Med-surg</option></select></label>
          <label>Scheduled date<input required type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <div className="dialog-warning"><TriangleAlert size={15} /><span>Do not add patient names, identifiers, or PHI to activity details.</span></div>
          <div className="dialog-actions"><button className="button-secondary" type="button" onClick={onClose}>Cancel</button><button className="button-primary" type="submit"><Plus size={16} /> Create activity</button></div>
        </form>
      </section>
    </div>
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
          <label>Department<select value={department} onChange={(event) => setDepartment(event.target.value)}><option>Inpatient psychiatry</option><option>Hospital-wide</option><option>Pharmacy</option><option>Emergency services</option><option>Med-surg</option></select></label>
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
          <label>Department<select value={department} onChange={(event) => setDepartment(event.target.value)}><option>Hospital-wide</option><option>Inpatient psychiatry</option><option>Pharmacy</option><option>Emergency services</option><option>Med-surg</option></select></label>
          <label>CMS citation/reference<input required pattern=".*\S.*" maxLength={120} value={sourceReference} onChange={(event) => setSourceReference(event.target.value)} placeholder="Source title and section/reference" /></label>
          <label>Public source URL<input required type="url" pattern="https://.*" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="https://www.cms.gov/..." /></label>
          <label>Revision or version<input maxLength={80} value={revision} onChange={(event) => setRevision(event.target.value)} placeholder="Publication/revision identifier" /></label>
          <label>Effective or revision date<input type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} /></label>
          <label>Authorized accreditation source reference (optional)<input maxLength={120} value={accreditationSource} onChange={(event) => setAccreditationSource(event.target.value)} placeholder="Customer-provided or licensed reference only" /></label>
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
