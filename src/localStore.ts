import type {
  ActionStatus,
  CorrectiveAction,
  CrosswalkEntry,
  Survey,
  SurveyStatus,
  Tracer,
} from "./types";

export interface ReadinessSnapshot {
  surveys: Survey[];
  tracers: Tracer[];
  actions: CorrectiveAction[];
  crosswalk: CrosswalkEntry[];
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
  return {
    id: requiredString(value.id, "source mapping ID", 80),
    topic: requiredString(value.topic, "mapping topic", 160),
    department: requiredString(value.department, "mapping department", 120),
    cmsSource: requiredString(value.cmsSource, "CMS citation", 120),
    accreditationSource: requiredString(value.accreditationSource, "accreditation source", 240),
    reviewStatus,
    ...(optionalString(value.revision, "source revision", 80) ? { revision: value.revision as string } : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(effectiveDate ? { effectiveDate } : {}),
  };
}

function parseSnapshot(value: unknown): ReadinessSnapshot {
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
  };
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
    || value.version !== 1
  ) {
    throw new Error("This is not a supported ReadyRounds backup file.");
  }
  return parseSnapshot(value.data);
}

function emptySnapshot(): ReadinessSnapshot {
  return { surveys: [], tracers: [], actions: [], crosswalk: [] };
}

function readSnapshot(): ReadinessSnapshot {
  const contents = window.localStorage.getItem(storageKey);
  return contents === null ? emptySnapshot() : decodeBackup(contents);
}

function saveSnapshot(snapshot: ReadinessSnapshot): void {
  const backup = {
    format: backupFormat,
    version: 1,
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

    async createTracer(name: string, department: string, date: string): Promise<Tracer> {
      requireDate(date, "tracer date");
      const tracer: Tracer = {
        id: newId(),
        name: requiredString(name, "tracer name", 120).trim(),
        department: requiredString(department, "tracer department", 120).trim(),
        date,
        status: "Planned",
        kind: "Care journey",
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
      tracer.status = status;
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
    ): Promise<CrosswalkEntry> {
      const url = new URL(sourceUrl);
      if (url.protocol !== "https:") throw new Error("Source URLs must use HTTPS.");
      if (effectiveDate) requireDate(effectiveDate, "effective date");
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
      };
      const snapshot = readSnapshot();
      snapshot.crosswalk = [entry, ...snapshot.crosswalk];
      saveSnapshot(snapshot);
      return entry;
    },

    exportBackup(): string {
      return JSON.stringify({
        format: backupFormat,
        version: 1,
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
