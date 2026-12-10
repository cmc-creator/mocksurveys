import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  FileText,
  Filter,
  HeartPulse,
  LayoutDashboard,
  ListChecks,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  TriangleAlert,
  Users,
  X,
} from "lucide-react";
import {
  demoActions,
  demoCrosswalk,
  demoEvents,
  demoSurveys,
  demoTracers,
} from "./demoData";
import type {
  ActionStatus,
  CorrectiveAction,
  CrosswalkEntry,
  ReadinessEvent,
  Survey,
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
  const [page, setPage] = useState<Page>("overview");
  const [surveys, setSurveys] = useState(demoSurveys);
  const [tracers, setTracers] = useState(demoTracers);
  const [actions, setActions] = useState(demoActions);
  const [crosswalk, setCrosswalk] = useState(demoCrosswalk);
  const [events, setEvents] = useState(demoEvents);
  const [dialog, setDialog] = useState<"survey" | "tracer" | null>(null);
  const [showCrosswalkDialog, setShowCrosswalkDialog] = useState(false);
  const [search, setSearch] = useState("");

  const pageTitle =
    page === "overview"
      ? "Readiness overview"
      : page === "psychiatry"
        ? "Inpatient psychiatry"
        : navigation.find((item) => item.id === page)?.label ?? "Readiness";

  const filteredSurveys = useMemo(
    () =>
      surveys.filter((survey) =>
        `${survey.name} ${survey.department}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [search, surveys],
  );

  function createSurvey(name: string, department: string, date: string) {
    const id = crypto.randomUUID();
    const survey: Survey = {
      id,
      name,
      department,
      date,
      status: "Scheduled",
      progress: 0,
    };
    setSurveys((current) => [survey, ...current]);
    setEvents((current) => [
      ...current,
      { id, title: name, department, date, kind: "Mock survey" },
    ]);
    setDialog(null);
  }

  function createTracer(name: string, department: string, date: string) {
    const id = crypto.randomUUID();
    const tracer: Tracer = {
      id,
      name,
      department,
      date,
      status: "Planned",
      kind: "Care journey",
    };
    setTracers((current) => [tracer, ...current]);
    setEvents((current) => [...current, { id, title: name, department, date, kind: "Tracer" }]);
    setDialog(null);
  }

  function updateAction(id: string, status: ActionStatus) {
    setActions((current) =>
      current.map((action) => (action.id === id ? { ...action, status } : action)),
    );
  }

  function createCrosswalk(
    topic: string,
    department: string,
    sourceReference: string,
    sourceUrl: string,
    effectiveDate: string,
    accreditationSource: string,
  ) {
    const entry: CrosswalkEntry = {
      id: crypto.randomUUID(),
      topic,
      department,
      cmsSource: `${sourceReference} · pending review`,
      accreditationSource: accreditationSource || "Customer source needed",
      reviewStatus: "In review",
      sourceUrl,
      effectiveDate,
    };
    setCrosswalk((current) => [entry, ...current]);
    setShowCrosswalkDialog(false);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><ShieldCheck size={22} strokeWidth={2.2} /></div>
          <div>
            <strong>ReadyRounds</strong>
            <span>Hospital readiness</span>
          </div>
        </div>
        <div className="facility-switcher">
          <div className="facility-avatar">NH</div>
          <div className="facility-copy">
            <strong>Northstar Hospital</strong>
            <span>Quality &amp; compliance</span>
          </div>
          <ChevronDown size={16} />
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
          <div className="help-card">
            <div className="help-icon"><CircleHelp size={17} /></div>
            <div><strong>Need a hand?</strong><span>Open the workspace guide</span></div>
            <ArrowRight size={15} />
          </div>
          <button className="nav-item settings-button" type="button">
            <Settings2 size={18} /><span>Workspace settings</span>
          </button>
          <div className="user-profile">
            <div className="user-avatar">JD</div>
            <div className="user-copy"><strong>Jordan Davis</strong><span>Compliance lead</span></div>
            <ChevronDown size={16} />
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumbs"><span>Northstar Hospital</span><span className="crumb-slash">/</span><strong>{pageTitle}</strong></div>
          <div className="topbar-actions">
            <div className="demo-indicator"><span className="demo-dot" /> Demo workspace</div>
            <button className="icon-button" aria-label="Search" type="button"><Search size={18} /></button>
            <button className="avatar-button" aria-label="User menu" type="button">JD</button>
          </div>
        </header>

        <div className="page-content">
          <div className="demo-banner">
            <TriangleAlert size={16} />
            <span><strong>Demonstration data.</strong> Examples are synthetic and illustrative, not authoritative requirements. Do not enter patient identifiers or PHI.</span>
            <button type="button" aria-label="Dismiss demo notice"><X size={15} /></button>
          </div>

          {page === "overview" && (
            <Overview
              actions={actions}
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
            />
          )}
          {page === "tracers" && (
            <TracersPage tracers={tracers} onCreate={() => setDialog("tracer")} />
          )}
          {page === "crosswalks" && <CrosswalkPage entries={crosswalk} onCreate={() => setShowCrosswalkDialog(true)} />}
          {page === "actions" && <ActionsPage actions={actions} onUpdate={updateAction} />}
          {page === "calendar" && <CalendarPage events={events} />}
          {page === "psychiatry" && (
            <PsychiatryPage
              surveys={surveys.filter((survey) => survey.department === "Inpatient psychiatry")}
              tracers={tracers.filter((tracer) => tracer.department === "Inpatient psychiatry")}
              actions={actions.filter((action) => action.department === "Inpatient psychiatry")}
              onNewTracer={() => setDialog("tracer")}
            />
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
  events,
  surveys,
  tracers,
  onNavigate,
  onNewSurvey,
  onNewTracer,
}: {
  actions: CorrectiveAction[];
  events: ReadinessEvent[];
  surveys: Survey[];
  tracers: Tracer[];
  onNavigate: (page: Page) => void;
  onNewSurvey: () => void;
  onNewTracer: () => void;
}) {
  const openActions = actions.filter((action) => action.status !== "Complete").length;
  const activeSurveys = surveys.filter((survey) => survey.status !== "Complete").length;
  return (
    <>
      <PageHeading
        eyebrow="THURSDAY, DECEMBER 10, 2026"
        title="Readiness overview"
        description="A clear view of your hospital's year-round readiness work."
        action={{ label: "Plan mock survey", onClick: onNewSurvey }}
      />
      <section className="metric-grid" aria-label="Readiness metrics">
        <div className="metric-card readiness-card">
          <div className="metric-top"><span>Readiness snapshot</span><span className="metric-icon blue"><ShieldCheck size={17} /></span></div>
          <div className="readiness-value">86<span>%</span></div>
          <div className="metric-note"><span className="trend-positive"><ArrowUpRight size={14} /> 4.2%</span> vs. previous quarter</div>
          <div className="progress-track"><span style={{ width: "86%" }} /></div>
          <div className="progress-caption"><span>Illustrative score</span><span>Updated today</span></div>
        </div>
        <MetricCard label="Open corrective actions" value={String(openActions).padStart(2, "0")} note="2 due this week" icon={<ClipboardList size={17} />} tone="orange" trend={<ArrowDownRight size={14} />} />
        <MetricCard label="Active mock surveys" value={String(activeSurveys).padStart(2, "0")} note="Across 3 departments" icon={<ClipboardCheck size={17} />} tone="green" />
        <MetricCard label="Tracers this month" value={String(tracers.length).padStart(2, "0")} note="1 currently in progress" icon={<Activity size={17} />} tone="purple" />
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
            <FocusRow label="Environment of care" value={82} color="blue" />
            <FocusRow label="Medication management" value={91} color="green" />
            <FocusRow label="Inpatient psychiatry" value={74} color="purple" />
            <FocusRow label="Emergency preparedness" value={88} color="orange" />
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
}: {
  surveys: Survey[];
  search: string;
  onSearch: (value: string) => void;
  onCreate: () => void;
}) {
  return (
    <>
      <PageHeading eyebrow="SURVEY MANAGEMENT" title="Mock surveys" description="Plan, run, and follow up on structured readiness reviews." action={{ label: "New mock survey", onClick: onCreate }} />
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
                <td>{dateLabel(survey.date)}, 2026</td>
                <td><div className="table-progress"><div className="mini-track"><span style={{ width: `${survey.progress}%` }} /></div>{survey.progress}%</div></td>
                <td><StatusBadge status={survey.status} /></td>
              </tr>
            ))}</tbody>
          </table>
          {surveys.length === 0 && <div className="empty-state">No surveys match “{search}”.</div>}
        </div>
        <div className="table-footnote"><span>Showing {surveys.length} surveys</span><span>Examples are synthetic and illustrative</span></div>
      </div>
    </>
  );
}

function TracersPage({ tracers, onCreate }: { tracers: Tracer[]; onCreate: () => void }) {
  return (
    <>
      <PageHeading eyebrow="TRACER WORKFLOWS" title="Tracers" description="Follow a process across roles, departments, and handoffs—without entering patient identifiers." action={{ label: "Plan tracer", onClick: onCreate }} />
      <div className="tracer-grid">
        {tracers.map((tracer) => (
          <article className="panel tracer-card" key={tracer.id}>
            <div className="tracer-card-top"><span className="tracer-icon"><Activity size={19} /></span><StatusBadge status={tracer.status} /></div>
            <span className="eyebrow">{tracer.kind.toUpperCase()}</span>
            <h2>{tracer.name}</h2>
            <p>{tracer.department}</p>
            <div className="tracer-card-footer"><span><CalendarDays size={15} /> {dateLabel(tracer.date)}, 2026</span><button type="button" aria-label={`Open ${tracer.name}`}><ArrowRight size={16} /></button></div>
          </article>
        ))}
        <button type="button" className="new-tracer-card" onClick={onCreate}><span><Plus size={20} /></span><strong>Create a tracer</strong><small>Start with a synthetic or de-identified workflow</small></button>
      </div>
      <div className="notice-card"><ShieldCheck size={18} /><div><strong>Keep tracer examples privacy-safe</strong><p>Use a synthetic scenario or a de-identified workflow. This MVP does not support patient identifiers or PHI.</p></div></div>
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
      <div className="source-notice"><FileText size={18} /><p><strong>Source-controlled content.</strong> This demo has no authoritative requirement text. Add citations from current public CMS sources and use accreditation content only when your organization has permission to use it.</p></div>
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
        <div className="table-footnote"><span>{entries.length} illustrative mappings</span><span>Not an official interpretation or compliance determination</span></div>
      </div>
    </>
  );
}

function ActionsPage({
  actions,
  onUpdate,
}: {
  actions: CorrectiveAction[];
  onUpdate: (id: string, status: ActionStatus) => void;
}) {
  return (
    <>
      <PageHeading eyebrow="FOLLOW-UP" title="Corrective actions" description="Assign owners, monitor due dates, and document effectiveness checks." />
      <div className="panel table-panel">
        <div className="table-toolbar"><div><strong className="table-title">Action tracker</strong><span className="toolbar-subtitle">Open items and follow-up status</span></div><button className="button-secondary" type="button"><Filter size={16} /> Filters <ChevronDown size={14} /></button></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Action</th><th>Department</th><th>Owner</th><th>Due date</th><th>Status</th><th>Update</th></tr></thead>
            <tbody>{actions.map((action) => (
              <tr key={action.id}>
                <td><strong>{action.title}</strong></td><td>{action.department}</td><td>{action.owner}</td><td>{dateLabel(action.dueDate)}, 2026</td>
                <td><StatusBadge status={action.status} /></td>
                <td><select aria-label={`Update status for ${action.title}`} value={action.status} onChange={(event) => onUpdate(action.id, event.target.value as ActionStatus)}><option>Open</option><option>In review</option><option>Complete</option></select></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
      <div className="notice-card"><Check size={18} /><div><strong>Close the loop</strong><p>Record the evidence reviewed and the effectiveness-check result before treating an action as complete.</p></div></div>
    </>
  );
}

function CalendarPage({ events }: { events: ReadinessEvent[] }) {
  const sortedEvents = [...events].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <>
      <PageHeading eyebrow="YEAR-ROUND READINESS" title="Readiness calendar" description="Coordinate mock surveys, tracers, and content reviews across the year." />
      <div className="calendar-layout">
        <div className="panel calendar-list-panel">
          <div className="panel-heading"><div><h2>December 2026</h2><p>{events.length} scheduled readiness activities</p></div><button className="button-secondary" type="button"><CalendarDays size={16} /> Month <ChevronDown size={14} /></button></div>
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
          <div className="panel month-card"><span className="eyebrow">THIS MONTH</span><strong>December</strong><div className="month-number">06 <span>activities</span></div><div className="month-progress"><span style={{ width: "58%" }} /></div><p>Keep a steady cadence of reviews between survey cycles.</p></div>
          <div className="panel calendar-tip"><div className="tip-icon"><Users size={18} /></div><strong>Spread the work</strong><p>Assign activities across departments to maintain year-round engagement.</p></div>
        </aside>
      </div>
    </>
  );
}

function PsychiatryPage({
  surveys,
  tracers,
  actions,
  onNewTracer,
}: {
  surveys: Survey[];
  tracers: Tracer[];
  actions: CorrectiveAction[];
  onNewTracer: () => void;
}) {
  return (
    <>
      <PageHeading eyebrow="SERVICE LINE" title="Inpatient psychiatry" description="A dedicated workspace for configurable inpatient behavioral health readiness activities." action={{ label: "Plan psychiatry tracer", onClick: onNewTracer }} />
      <div className="psych-banner"><div className="psych-icon"><HeartPulse size={22} /></div><div><strong>Service-line view</strong><p>Prompts and examples are configurable and illustrative. Validate each source and local policy before use.</p></div><span className="psych-tag">NO PHI</span></div>
      <div className="metric-grid psych-metrics">
        <MetricCard label="Scheduled surveys" value={String(surveys.length).padStart(2, "0")} note="Upcoming service-line reviews" icon={<ClipboardCheck size={17} />} tone="blue" />
        <MetricCard label="Active tracers" value={String(tracers.length).padStart(2, "0")} note="Synthetic/de-identified workflows" icon={<Activity size={17} />} tone="purple" />
        <MetricCard label="Open actions" value={String(actions.filter((action) => action.status !== "Complete").length).padStart(2, "0")} note="Assigned follow-up items" icon={<ListChecks size={17} />} tone="orange" />
        <MetricCard label="Source mappings" value="03" note="Need source review" icon={<FileCheck2 size={17} />} tone="green" />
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

function FocusRow({ label, value, color }: { label: string; value: number; color: string }) {
  return <div className="focus-row"><div><span>{label}</span><strong>{value}%</strong></div><div className={`focus-track ${color}`}><span style={{ width: `${value}%` }} /></div></div>;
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
  onCreate: (name: string, department: string, date: string) => void;
}) {
  const [name, setName] = useState("");
  const [department, setDepartment] = useState("Inpatient psychiatry");
  const [date, setDate] = useState("2026-12-28");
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
    effectiveDate: string,
    accreditationSource: string,
  ) => void;
}) {
  const [topic, setTopic] = useState("");
  const [department, setDepartment] = useState("Hospital-wide");
  const [sourceReference, setSourceReference] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [accreditationSource, setAccreditationSource] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onCreate(
      topic.trim(),
      department,
      sourceReference.trim(),
      sourceUrl.trim(),
      effectiveDate,
      accreditationSource.trim(),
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
          <label>Effective or revision date<input type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} /></label>
          <label>Authorized accreditation source reference (optional)<input maxLength={120} value={accreditationSource} onChange={(event) => setAccreditationSource(event.target.value)} placeholder="Customer-provided or licensed reference only" /></label>
          <div className="dialog-warning"><TriangleAlert size={15} /><span>Do not paste proprietary standards or patient information. This citation is unverified until reviewed by your compliance team.</span></div>
          <div className="dialog-actions"><button className="button-secondary" type="button" onClick={onClose}>Cancel</button><button className="button-primary" type="submit"><Plus size={16} /> Add citation</button></div>
        </form>
      </section>
    </div>
  );
}

export default App;
