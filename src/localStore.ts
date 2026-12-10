import { readinessDomains } from "./types";
import { createQuarterlyReadinessPlan } from "./calendarPlan";
import type {
  ActionStatus,
  CorrectiveAction,
  CrosswalkEntry,
  CrosswalkReviewStatus,
  ReadinessDomain,
  ReadinessPlanStatus,
  ReadinessPlanTask,
  Survey,
  SurveyStatus,
  SurveyChecklistItem,
  Tracer,
  TracerStep,
} from "./types";

export interface ReadinessSnapshot {
  surveys: Survey[];
  tracers: Tracer[];
  actions: CorrectiveAction[];
  crosswalk: CrosswalkEntry[];
  checklistItems: SurveyChecklistItem[];
  tracerSteps: TracerStep[];
  calendarTasks: ReadinessPlanTask[];
}

const storageKey = "readyrounds.personal.v1";
const backupFormat = "readyrounds-personal-backup";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(
  value: unknown,
  field: string,
  maxLength = 500,
): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > maxLength) {
    throw new Error(`The backup contains an invalid ${field}.`);
  }
  return value;
}

function optionalString(value: unknown, field: string, maxLength = 500): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return requiredString(value, field, maxLength);
}

function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function parseSurvey(value: unknown): Survey {
  if (!isRecord(value)) throw new Error("The backup contains an invalid survey.");
  const date = requiredString(value.date, "survey date", 10);
  const status = value.status;
  const progress = value.progress;
  if (
    !isDateOnly(date)
    || (status !== "Scheduled" && status !== "In progress" && status !== "Complete")
    || typeof progress !== "number"
    || !Number.isInteger(progress)
    || progress < 0
    || progress > 100
    || (status === "Complete" && progress !== 100)
  ) {
    throw new Error("The backup contains an invalid survey status, date, or progress value.");
  }
  return {
    id: requiredString(value.id, "survey ID", 80),
    name: requiredString(value.name, "survey name", 120),
    department: requiredString(value.department, "survey department", 120),
    date,
    status: status as SurveyStatus,
    progress,
  };
}

function parseTracer(value: unknown): Tracer {
  if (!isRecord(value)) throw new Error("The backup contains an invalid tracer.");
  const date = requiredString(value.date, "tracer date", 10);
  const status = value.status;
  const kind = value.kind;
  if (
    !isDateOnly(date)
    || (status !== "Planned" && status !== "In progress" && status !== "Complete")
    || (kind !== "Care journey" && kind !== "System tracer")
  ) {
    throw new Error("The backup contains an invalid tracer status, date, or type.");
  }
  return {
    id: requiredString(value.id, "tracer ID", 80),
    name: requiredString(value.name, "tracer name", 120),
    department: requiredString(value.department, "tracer department", 120),
    date,
    status,
    kind,
  };
}

function parseAction(value: unknown): CorrectiveAction {
  if (!isRecord(value)) throw new Error("The backup contains an invalid corrective action.");
  const dueDate = requiredString(value.dueDate, "action due date", 10);
  const status = value.status;
  const checkedAt = value.effectivenessCheckedAt;
  const sourceType = value.sourceType;
  let effectivenessCheckedAt: string | null | undefined;
  if (checkedAt === undefined || checkedAt === null) {
    effectivenessCheckedAt = checkedAt;
  } else if (typeof checkedAt === "string" && Number.isFinite(Date.parse(checkedAt))) {
    effectivenessCheckedAt = checkedAt;
  } else {
    throw new Error("The backup contains an invalid effectiveness-check date.");
  }
  if (
    !isDateOnly(dueDate)
    || (status !== "Open" && status !== "In review" && status !== "Complete")
    || (status === "Complete" && !effectivenessCheckedAt)
    || (sourceType !== undefined && sourceType !== "survey" && sourceType !== "tracer")
  ) {
    throw new Error("The backup contains an invalid corrective action status, date, or effectiveness check.");
  }
  return {
    id: requiredString(value.id, "action ID", 80),
    title: requiredString(value.title, "action title", 240),
    department: requiredString(value.department, "action department", 120),
    owner: requiredString(value.owner, "action owner", 160),
    dueDate,
    status,
    ...(effectivenessCheckedAt === undefined ? {} : { effectivenessCheckedAt }),
    ...(sourceType ? { sourceType } : {}),
    ...(value.sourceId ? { sourceId: requiredString(value.sourceId, "finding source ID", 80) } : {}),
    ...(value.findingSummary ? { findingSummary: requiredString(value.findingSummary, "finding summary", 240) } : {}),
  };
}

function parseCrosswalk(value: unknown): CrosswalkEntry {
  if (!isRecord(value)) throw new Error("The backup contains an invalid source mapping.");
  const reviewStatus = value.reviewStatus;
  if (
    reviewStatus !== "Source needed"
    && reviewStatus !== "In review"
    && reviewStatus !== "Current"
  ) {
    throw new Error("The backup contains an invalid source review status.");
  }
  const sourceUrl = optionalString(value.sourceUrl, "source URL", 2000);
  if (sourceUrl) {
    let url: URL;
    try {
      url = new URL(sourceUrl);
    } catch (cause) {
      if (cause instanceof TypeError) throw new Error("The backup contains an invalid source URL.");
      throw cause;
    }
    if (url.protocol !== "https:") throw new Error("Source URLs in backups must use HTTPS.");
  }
  const effectiveDate = optionalString(value.effectiveDate, "source effective date", 10);
  if (effectiveDate && !isDateOnly(effectiveDate)) {
    throw new Error("The backup contains an invalid source effective date.");
  }
  const nextReviewDate = optionalString(value.nextReviewDate, "next review date", 10);
  if (nextReviewDate && !isDateOnly(nextReviewDate)) {
    throw new Error("The backup contains an invalid next review date.");
  }
  const internalPolicyReference = optionalString(value.internalPolicyReference, "internal policy reference", 240);
  const revision = optionalString(value.revision, "source revision", 80);
  return {
    id: requiredString(value.id, "source mapping ID", 80),
    topic: requiredString(value.topic, "mapping topic", 160),
    department: requiredString(value.department, "mapping department", 120),
    cmsSource: requiredString(value.cmsSource, "CMS citation", 120),
    accreditationSource: requiredString(value.accreditationSource, "accreditation source", 240),
    reviewStatus,
    ...(revision ? { revision } : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(effectiveDate ? { effectiveDate } : {}),
    ...(internalPolicyReference ? { internalPolicyReference } : {}),
    ...(nextReviewDate ? { nextReviewDate } : {}),
  };
}

function parseChecklistItem(value: unknown): SurveyChecklistItem {
  if (!isRecord(value)) throw new Error("The backup contains an invalid checklist item.");
  const status = value.status;
  const domain = value.domain;
  const dueDate = optionalString(value.dueDate, "checklist due date", 10) ?? "";
  if (
    (status !== "Not started" && status !== "In progress" && status !== "Complete" && status !== "Needs follow-up")
    || typeof domain !== "string"
    || (!readinessDomains.some((item) => item === domain) && domain !== "Other / local priority")
    || dueDate && !isDateOnly(dueDate)
  ) {
    throw new Error("The backup contains an invalid checklist domain, status, or due date.");
  }
  return {
    id: requiredString(value.id, "checklist item ID", 80),
    surveyId: requiredString(value.surveyId, "checklist survey ID", 80),
    domain: domain as ReadinessDomain,
    prompt: requiredString(value.prompt, "checklist prompt", 500),
    status,
    owner: optionalString(value.owner, "checklist owner", 160) ?? "",
    dueDate,
    sourceReference: optionalString(value.sourceReference, "checklist source reference", 240) ?? "",
    policyReference: optionalString(value.policyReference, "checklist policy reference", 240) ?? "",
    notes: optionalString(value.notes, "checklist notes", 1000) ?? "",
  };
}

function parseTracerStep(value: unknown): TracerStep {
  if (!isRecord(value)) throw new Error("The backup contains an invalid tracer observation.");
  const outcome = value.outcome;
  const sequence = value.sequence;
  if (
    (outcome !== "Not assessed" && outcome !== "As expected" && outcome !== "Opportunity" && outcome !== "Safety concern")
    || typeof sequence !== "number"
    || !Number.isInteger(sequence)
    || sequence < 1
  ) {
    throw new Error("The backup contains an invalid tracer outcome or sequence.");
  }
  return {
    id: requiredString(value.id, "tracer observation ID", 80),
    tracerId: requiredString(value.tracerId, "tracer ID", 80),
    sequence,
    stage: requiredString(value.stage, "tracer stage", 100),
    department: requiredString(value.department, "observation department", 120),
    role: optionalString(value.role, "observation role", 120) ?? "",
    checkpoint: requiredString(value.checkpoint, "tracer checkpoint", 500),
    outcome,
    notes: optionalString(value.notes, "tracer notes", 1000) ?? "",
    sourceReference: optionalString(value.sourceReference, "tracer source reference", 240) ?? "",
    policyReference: optionalString(value.policyReference, "tracer policy reference", 240) ?? "",
  };
}

function parseCalendarTask(value: unknown): ReadinessPlanTask {
  if (!isRecord(value)) throw new Error("The backup contains an invalid readiness plan activity.");
  const status = value.status;
  const domain = value.domain;
  const date = requiredString(value.date, "readiness activity date", 10);
  if (
    (status !== "Not started" && status !== "In progress" && status !== "Complete"
      && status !== "Needs follow-up" && status !== "Not applicable")
    || (typeof domain !== "string" && domain !== "Other / local priority")
    || (typeof domain === "string" && domain !== "Other / local priority"
      && !readinessDomains.some((candidate) => candidate === domain))
    || typeof value.isCustom !== "boolean"
    || !isDateOnly(date)
  ) {
    throw new Error("The backup contains an invalid readiness activity status, domain, or date.");
  }
  return {
    id: requiredString(value.id, "readiness activity ID", 100),
    title: requiredString(value.title, "readiness activity title", 240),
    department: requiredString(value.department, "readiness activity department", 120),
    domain: domain as ReadinessDomain,
    date,
    status: status as ReadinessPlanStatus,
    owner: optionalString(value.owner, "readiness activity owner", 160) ?? "",
    sourceReference: optionalString(value.sourceReference, "readiness activity source reference", 240) ?? "",
    notes: optionalString(value.notes, "readiness activity notes", 1000) ?? "",
    isCustom: value.isCustom,
  };
}

function parseSnapshot(value: unknown, version: number): ReadinessSnapshot {
  if (!isRecord(value)) throw new Error("The backup does not contain ReadyRounds data.");
  const keys = ["surveys", "tracers", "actions", "crosswalk"] as const;
  if (keys.some((key) => !Array.isArray(value[key]))) {
    throw new Error("The backup is missing one or more data sections.");
  }
  const snapshot = {
    surveys: (value.surveys as unknown[]).map(parseSurvey),
    tracers: (value.tracers as unknown[]).map(parseTracer),
    actions: (value.actions as unknown[]).map(parseAction),
    crosswalk: (value.crosswalk as unknown[]).map(parseCrosswalk),
    checklistItems: version >= 2 && Array.isArray(value.checklistItems)
      ? value.checklistItems.map(parseChecklistItem)
      : [],
    tracerSteps: version >= 2 && Array.isArray(value.tracerSteps)
      ? value.tracerSteps.map(parseTracerStep)
      : [],
    calendarTasks: version >= 3 && Array.isArray(value.calendarTasks)
      ? value.calendarTasks.map(parseCalendarTask)
      : [],
  };
  if (version >= 2 && (!Array.isArray(value.checklistItems) || !Array.isArray(value.tracerSteps))) {
    throw new Error("The backup is missing checklist or tracer observation records.");
  }
  if (version >= 3 && !Array.isArray(value.calendarTasks)) {
    throw new Error("The backup is missing readiness plan activities.");
  }
  const surveyIds = new Set(snapshot.surveys.map((survey) => survey.id));
  const tracerIds = new Set(snapshot.tracers.map((tracer) => tracer.id));
  if (
    snapshot.checklistItems.some((item) => !surveyIds.has(item.surveyId))
    || snapshot.tracerSteps.some((step) => !tracerIds.has(step.tracerId))
  ) {
    throw new Error("The backup contains checklist or tracer observations without a matching activity.");
  }
  for (const records of Object.values(snapshot)) {
    const ids = records.map((record) => record.id);
    if (new Set(ids).size !== ids.length) {
      throw new Error("The backup contains duplicate record IDs.");
    }
  }
  return snapshot;
}

function decodeBackup(contents: string): ReadinessSnapshot {
  let value: unknown;
  try {
    value = JSON.parse(contents);
  } catch (cause) {
    if (cause instanceof SyntaxError) throw new Error("The selected file is not valid JSON.");
    throw cause;
  }
  if (
    !isRecord(value)
    || value.format !== backupFormat
    || (value.version !== 1 && value.version !== 2 && value.version !== 3)
  ) {
    throw new Error("This is not a supported ReadyRounds backup file.");
  }
  return parseSnapshot(value.data, value.version);
}

function emptySnapshot(): ReadinessSnapshot {
  return {
    surveys: [],
    tracers: [],
    actions: [],
    crosswalk: [],
    checklistItems: [],
    tracerSteps: [],
    calendarTasks: [],
  };
}

function readSnapshot(): ReadinessSnapshot {
  const contents = window.localStorage.getItem(storageKey);
  return contents === null ? emptySnapshot() : decodeBackup(contents);
}

function saveSnapshot(snapshot: ReadinessSnapshot): void {
  const backup = {
    format: backupFormat,
    version: 3,
    exportedAt: new Date().toISOString(),
    data: snapshot,
  };
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(backup));
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "QuotaExceededError") {
      throw new Error("This browser is out of local storage space. Export a backup and remove old browser data.");
    }
    throw new Error("This browser could not save local data. Check its storage/privacy settings.");
  }
}

function newId(): string {
  return crypto.randomUUID();
}

function requireDate(value: string, field: string): void {
  if (!isDateOnly(value)) throw new Error(`Enter a valid ${field}.`);
}

function updateSurveyProgressFromChecklist(snapshot: ReadinessSnapshot, surveyId: string): void {
  const items = snapshot.checklistItems.filter((item) => item.surveyId === surveyId);
  const survey = snapshot.surveys.find((item) => item.id === surveyId);
  if (!survey) throw new Error("Survey not found in this browser.");
  if (items.length === 0) {
    survey.status = "Scheduled";
    survey.progress = 0;
    return;
  }
  const completed = items.filter((item) => item.status === "Complete").length;
  survey.progress = Math.round((completed / items.length) * 100);
  survey.status = completed === items.length
    ? "Complete"
    : items.some((item) => item.status === "In progress" || item.status === "Needs follow-up")
      ? "In progress"
      : "Scheduled";
}

export function createLocalReadinessStore() {
  return {
    async load(): Promise<ReadinessSnapshot> {
      return readSnapshot();
    },

    async createSurvey(name: string, department: string, date: string): Promise<Survey> {
      requireDate(date, "survey date");
      const survey: Survey = {
        id: newId(),
        name: requiredString(name, "survey name", 120).trim(),
        department: requiredString(department, "survey department", 120).trim(),
        date,
        status: "Scheduled",
        progress: 0,
      };
      const snapshot = readSnapshot();
      snapshot.surveys = [survey, ...snapshot.surveys];
      saveSnapshot(snapshot);
      return survey;
    },

    async updateSurvey(id: string, status: SurveyStatus, progress: number): Promise<void> {
      if (!Number.isInteger(progress) || progress < 0 || progress > 100) {
        throw new Error("Survey progress must be a whole number from 0 to 100.");
      }
      if (status === "Complete" && progress !== 100) {
        throw new Error("Set survey progress to 100% before marking it complete.");
      }
      const snapshot = readSnapshot();
      const survey = snapshot.surveys.find((item) => item.id === id);
      if (!survey) throw new Error("Survey not found in this browser.");
      survey.status = status;
      survey.progress = progress;
      saveSnapshot(snapshot);
    },

    async createChecklistItem(input: Omit<SurveyChecklistItem, "id">): Promise<SurveyChecklistItem> {
      const snapshot = readSnapshot();
      if (!snapshot.surveys.some((survey) => survey.id === input.surveyId)) {
        throw new Error("Survey not found in this browser.");
      }
      if (input.dueDate) requireDate(input.dueDate, "checklist due date");
      const checklistItem: SurveyChecklistItem = {
        ...input,
        id: newId(),
        prompt: requiredString(input.prompt, "checklist prompt", 500).trim(),
        owner: input.owner.trim(),
        sourceReference: input.sourceReference.trim(),
        policyReference: input.policyReference.trim(),
        notes: input.notes.trim(),
      };
      snapshot.checklistItems = [...snapshot.checklistItems, checklistItem];
      updateSurveyProgressFromChecklist(snapshot, input.surveyId);
      saveSnapshot(snapshot);
      return checklistItem;
    },

    async updateChecklistItem(
      id: string,
      updates: Pick<SurveyChecklistItem, "domain" | "prompt" | "status" | "owner" | "dueDate" | "sourceReference" | "policyReference" | "notes">,
    ): Promise<void> {
      if (updates.dueDate) requireDate(updates.dueDate, "checklist due date");
      const snapshot = readSnapshot();
      const item = snapshot.checklistItems.find((candidate) => candidate.id === id);
      if (!item) throw new Error("Checklist item not found in this browser.");
      if (!readinessDomains.some((domain) => domain === updates.domain) && updates.domain !== "Other / local priority") {
        throw new Error("Choose a supported readiness domain.");
      }
      requiredString(updates.prompt, "checklist prompt", 500);
      Object.assign(item, updates, {
        prompt: updates.prompt.trim(),
        owner: updates.owner.trim(),
        sourceReference: updates.sourceReference.trim(),
        policyReference: updates.policyReference.trim(),
        notes: updates.notes.trim(),
      });
      updateSurveyProgressFromChecklist(snapshot, item.surveyId);
      saveSnapshot(snapshot);
    },

    async deleteChecklistItem(id: string): Promise<void> {
      const snapshot = readSnapshot();
      const item = snapshot.checklistItems.find((candidate) => candidate.id === id);
      if (!item) throw new Error("Checklist item not found in this browser.");
      snapshot.checklistItems = snapshot.checklistItems.filter((candidate) => candidate.id !== id);
      updateSurveyProgressFromChecklist(snapshot, item.surveyId);
      saveSnapshot(snapshot);
    },

    async createTracer(name: string, department: string, date: string, kind: Tracer["kind"]): Promise<Tracer> {
      requireDate(date, "tracer date");
      const tracer: Tracer = {
        id: newId(),
        name: requiredString(name, "tracer name", 120).trim(),
        department: requiredString(department, "tracer department", 120).trim(),
        date,
        status: "Planned",
        kind,
      };
      const snapshot = readSnapshot();
      snapshot.tracers = [tracer, ...snapshot.tracers];
      saveSnapshot(snapshot);
      return tracer;
    },

    async updateTracer(id: string, status: Tracer["status"]): Promise<void> {
      const snapshot = readSnapshot();
      const tracer = snapshot.tracers.find((item) => item.id === id);
      if (!tracer) throw new Error("Tracer not found in this browser.");
      if (status === "Complete") {
        const steps = snapshot.tracerSteps.filter((step) => step.tracerId === id);
        if (steps.length === 0 || steps.some((step) => step.outcome === "Not assessed")) {
          throw new Error("Record an outcome for at least one tracer checkpoint before completing the tracer.");
        }
      }
      tracer.status = status;
      saveSnapshot(snapshot);
    },

    async addTracerStep(input: Omit<TracerStep, "id" | "sequence">): Promise<TracerStep> {
      const snapshot = readSnapshot();
      if (!snapshot.tracers.some((tracer) => tracer.id === input.tracerId)) {
        throw new Error("Tracer not found in this browser.");
      }
      const sequence = snapshot.tracerSteps
        .filter((step) => step.tracerId === input.tracerId)
        .reduce((max, step) => Math.max(max, step.sequence), 0) + 1;
      const step: TracerStep = {
        ...input,
        id: newId(),
        sequence,
        stage: requiredString(input.stage, "tracer stage", 100).trim(),
        department: requiredString(input.department, "observation department", 120).trim(),
        role: input.role.trim(),
        checkpoint: requiredString(input.checkpoint, "tracer checkpoint", 500).trim(),
        notes: input.notes.trim(),
        sourceReference: input.sourceReference.trim(),
        policyReference: input.policyReference.trim(),
      };
      snapshot.tracerSteps = [...snapshot.tracerSteps, step];
      saveSnapshot(snapshot);
      return step;
    },

    async updateTracerStep(id: string, updates: Pick<TracerStep, "stage" | "department" | "role" | "checkpoint" | "outcome" | "notes" | "sourceReference" | "policyReference">): Promise<void> {
      const snapshot = readSnapshot();
      const step = snapshot.tracerSteps.find((item) => item.id === id);
      if (!step) throw new Error("Tracer observation not found in this browser.");
      Object.assign(step, {
        ...updates,
        stage: requiredString(updates.stage, "tracer stage", 100).trim(),
        department: requiredString(updates.department, "observation department", 120).trim(),
        role: updates.role.trim(),
        checkpoint: requiredString(updates.checkpoint, "tracer checkpoint", 500).trim(),
        notes: updates.notes.trim(),
        sourceReference: updates.sourceReference.trim(),
        policyReference: updates.policyReference.trim(),
      });
      if (step.outcome === "Not assessed") {
        const tracer = snapshot.tracers.find((item) => item.id === step.tracerId);
        if (tracer?.status === "Complete") tracer.status = "In progress";
      }
      saveSnapshot(snapshot);
    },

    async deleteTracerStep(id: string): Promise<void> {
      const snapshot = readSnapshot();
      const step = snapshot.tracerSteps.find((item) => item.id === id);
      if (!step) throw new Error("Tracer observation not found in this browser.");
      snapshot.tracerSteps = snapshot.tracerSteps.filter((item) => item.id !== id);
      snapshot.tracerSteps
        .filter((item) => item.tracerId === step.tracerId)
        .sort((a, b) => a.sequence - b.sequence)
        .forEach((item, index) => { item.sequence = index + 1; });
      const tracer = snapshot.tracers.find((item) => item.id === step.tracerId);
      if (tracer?.status === "Complete") tracer.status = "In progress";
      saveSnapshot(snapshot);
    },

    async updateAction(
      id: string,
      status: ActionStatus,
      effectivenessChecked: boolean,
    ): Promise<{ id: string; status: ActionStatus; effectivenessCheckedAt: string | null }> {
      if (status === "Complete" && !effectivenessChecked) {
        throw new Error("Confirm the effectiveness check before completing this action.");
      }
      const snapshot = readSnapshot();
      const action = snapshot.actions.find((item) => item.id === id);
      if (!action) throw new Error("Corrective action not found in this browser.");
      action.status = status;
      action.effectivenessCheckedAt = effectivenessChecked
        ? action.effectivenessCheckedAt ?? new Date().toISOString()
        : null;
      saveSnapshot(snapshot);
      return {
        id,
        status,
        effectivenessCheckedAt: action.effectivenessCheckedAt ?? null,
      };
    },

    async createFindingAndAction(input: {
      sourceType: "survey" | "tracer";
      sourceId: string;
      summary: string;
      title: string;
      department: string;
      owner: string;
      dueDate: string;
    }): Promise<CorrectiveAction> {
      requireDate(input.dueDate, "action due date");
      const snapshot = readSnapshot();
      const sourceExists = input.sourceType === "survey"
        ? snapshot.surveys.some((item) => item.id === input.sourceId)
        : snapshot.tracers.some((item) => item.id === input.sourceId);
      if (!sourceExists) throw new Error("The selected source activity was not found in this browser.");
      const action: CorrectiveAction = {
        id: newId(),
        title: requiredString(input.title, "action title", 240).trim(),
        department: requiredString(input.department, "action department", 120).trim(),
        owner: requiredString(input.owner, "action owner", 160).trim(),
        dueDate: input.dueDate,
        status: "Open",
        effectivenessCheckedAt: null,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        findingSummary: requiredString(input.summary, "finding summary", 240).trim(),
      };
      snapshot.actions = [action, ...snapshot.actions];
      saveSnapshot(snapshot);
      return action;
    },

    async createCrosswalk(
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
    ): Promise<CrosswalkEntry> {
      const url = new URL(sourceUrl);
      if (url.protocol !== "https:") throw new Error("Source URLs must use HTTPS.");
      if (effectiveDate) requireDate(effectiveDate, "effective date");
      if (nextReviewDate) requireDate(nextReviewDate, "next review date");
      if (accreditationSource.trim() && !accreditationAuthorized) {
        throw new Error("Confirm authorization before saving an accreditation source reference.");
      }
      const entry: CrosswalkEntry = {
        id: newId(),
        topic: requiredString(topic, "mapping topic", 160).trim(),
        department: requiredString(department, "mapping department", 120).trim(),
        cmsSource: requiredString(sourceReference, "CMS citation", 120).trim(),
        accreditationSource: accreditationSource.trim() || "Not mapped",
        reviewStatus: "In review",
        ...(revision.trim() ? { revision: requiredString(revision, "source revision", 80).trim() } : {}),
        sourceUrl: url.href,
        ...(effectiveDate ? { effectiveDate } : {}),
        ...(internalPolicyReference.trim()
          ? { internalPolicyReference: requiredString(internalPolicyReference, "internal policy reference", 240).trim() }
          : {}),
        ...(nextReviewDate ? { nextReviewDate } : {}),
      };
      const snapshot = readSnapshot();
      snapshot.crosswalk = [entry, ...snapshot.crosswalk];
      saveSnapshot(snapshot);
      return entry;
    },

    async updateCrosswalk(
      id: string,
      reviewStatus: CrosswalkReviewStatus,
      nextReviewDate: string,
    ): Promise<void> {
      if (nextReviewDate) requireDate(nextReviewDate, "next review date");
      const snapshot = readSnapshot();
      const entry = snapshot.crosswalk.find((item) => item.id === id);
      if (!entry) throw new Error("Source mapping not found in this browser.");
      entry.reviewStatus = reviewStatus;
      entry.nextReviewDate = nextReviewDate || undefined;
      saveSnapshot(snapshot);
    },

    async ensureQuarterlyPlan(year: number): Promise<ReadinessPlanTask[]> {
      if (!Number.isInteger(year) || year < 2000 || year > 2100) {
        throw new Error("Choose a calendar year between 2000 and 2100.");
      }
      const snapshot = readSnapshot();
      const existing = snapshot.calendarTasks.filter((task) => task.date.startsWith(`${year}-`));
      const existingIds = new Set(snapshot.calendarTasks.map((task) => task.id));
      const missingStarterTasks = createQuarterlyReadinessPlan(year)
        .filter((task) => !existingIds.has(task.id));
      if (missingStarterTasks.length === 0) return existing;
      snapshot.calendarTasks = [...snapshot.calendarTasks, ...missingStarterTasks];
      saveSnapshot(snapshot);
      return [...existing, ...missingStarterTasks];
    },

    async createCalendarTask(
      input: Omit<ReadinessPlanTask, "id" | "isCustom">,
    ): Promise<ReadinessPlanTask> {
      const task = parseCalendarTask({ ...input, id: newId(), isCustom: true });
      const snapshot = readSnapshot();
      snapshot.calendarTasks = [...snapshot.calendarTasks, task];
      saveSnapshot(snapshot);
      return task;
    },

    async updateCalendarTask(
      id: string,
      updates: Partial<Pick<ReadinessPlanTask, "title" | "department" | "domain" | "date" | "status" | "owner" | "sourceReference" | "notes">>,
    ): Promise<ReadinessPlanTask> {
      const snapshot = readSnapshot();
      const index = snapshot.calendarTasks.findIndex((task) => task.id === id);
      if (index < 0) throw new Error("Readiness activity not found in this browser.");
      const task = parseCalendarTask({ ...snapshot.calendarTasks[index], ...updates });
      snapshot.calendarTasks[index] = task;
      saveSnapshot(snapshot);
      return task;
    },

    async deleteCalendarTask(id: string): Promise<void> {
      const snapshot = readSnapshot();
      const task = snapshot.calendarTasks.find((item) => item.id === id);
      if (!task) throw new Error("Readiness activity not found in this browser.");
      if (!task.isCustom) {
        throw new Error("Starter-plan activities cannot be deleted. Mark one Not applicable or edit its schedule instead.");
      }
      snapshot.calendarTasks = snapshot.calendarTasks.filter((item) => item.id !== id);
      saveSnapshot(snapshot);
    },

    exportBackup(): string {
      return JSON.stringify({
        format: backupFormat,
        version: 3,
        exportedAt: new Date().toISOString(),
        data: readSnapshot(),
      }, null, 2);
    },

    importBackup(contents: string): ReadinessSnapshot {
      const snapshot = decodeBackup(contents);
      saveSnapshot(snapshot);
      return snapshot;
    },
  };
}
