import type {
  CorrectiveAction,
  CrosswalkEntry,
  ReadinessEvent,
  Survey,
  Tracer,
} from "./types";

export const demoSurveys: Survey[] = [
  {
    id: "survey-1",
    name: "Quarterly readiness sweep",
    department: "Hospital-wide",
    date: "2026-12-16",
    status: "In progress",
    progress: 68,
  },
  {
    id: "survey-2",
    name: "Behavioral health environment review",
    department: "Inpatient psychiatry",
    date: "2026-12-21",
    status: "Scheduled",
    progress: 0,
  },
  {
    id: "survey-3",
    name: "Medication process check",
    department: "Pharmacy",
    date: "2026-12-08",
    status: "Complete",
    progress: 100,
  },
];

export const demoTracers: Tracer[] = [
  {
    id: "tracer-1",
    name: "Behavioral health admission journey",
    department: "Inpatient psychiatry",
    date: "2026-12-12",
    status: "In progress",
    kind: "Care journey",
  },
  {
    id: "tracer-2",
    name: "Medication handoff",
    department: "Med-surg",
    date: "2026-12-18",
    status: "Planned",
    kind: "System tracer",
  },
];

export const demoActions: CorrectiveAction[] = [
  {
    id: "action-1",
    title: "Review environment-rounding evidence",
    department: "Inpatient psychiatry",
    owner: "Unit leadership",
    dueDate: "2026-12-14",
    status: "Open",
  },
  {
    id: "action-2",
    title: "Validate medication handoff workflow",
    department: "Pharmacy",
    owner: "Medication safety",
    dueDate: "2026-12-17",
    status: "In review",
  },
  {
    id: "action-3",
    title: "Document staff education follow-up",
    department: "Emergency services",
    owner: "Department owner",
    dueDate: "2026-12-20",
    status: "Open",
  },
];

export const demoCrosswalk: CrosswalkEntry[] = [
  {
    id: "map-1",
    topic: "Emergency preparedness",
    department: "Hospital-wide",
    cmsSource: "Public source citation needed",
    accreditationSource: "Customer source needed",
    reviewStatus: "Source needed",
  },
  {
    id: "map-2",
    topic: "Medication management",
    department: "Pharmacy",
    cmsSource: "Public source citation needed",
    accreditationSource: "Licensed/customer content",
    reviewStatus: "In review",
  },
  {
    id: "map-3",
    topic: "Behavioral health environment",
    department: "Inpatient psychiatry",
    cmsSource: "Public source citation needed",
    accreditationSource: "Customer source needed",
    reviewStatus: "Source needed",
  },
];

export const demoEvents: ReadinessEvent[] = [
  {
    id: "event-1",
    title: "Quarterly readiness sweep",
    department: "Hospital-wide",
    date: "2026-12-16",
    kind: "Mock survey",
  },
  {
    id: "event-2",
    title: "Behavioral health admission journey",
    department: "Inpatient psychiatry",
    date: "2026-12-12",
    kind: "Tracer",
  },
  {
    id: "event-3",
    title: "Source and crosswalk review",
    department: "Compliance",
    date: "2026-12-22",
    kind: "Review",
  },
];
