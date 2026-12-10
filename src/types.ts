export type SurveyStatus = "In progress" | "Scheduled" | "Complete";
export type ActionStatus = "Open" | "In review" | "Complete";

export interface Survey {
  id: string;
  name: string;
  department: string;
  date: string;
  status: SurveyStatus;
  progress: number;
}

export interface Tracer {
  id: string;
  name: string;
  department: string;
  date: string;
  status: "In progress" | "Planned" | "Complete";
  kind: "Care journey" | "System tracer";
}

export interface CorrectiveAction {
  id: string;
  title: string;
  department: string;
  owner: string;
  dueDate: string;
  status: ActionStatus;
  effectivenessCheckedAt?: string | null;
  sourceType?: "survey" | "tracer";
  sourceId?: string;
  findingSummary?: string;
}

export interface CrosswalkEntry {
  id: string;
  topic: string;
  department: string;
  cmsSource: string;
  accreditationSource: string;
  reviewStatus: "Source needed" | "In review" | "Current";
  revision?: string;
  sourceUrl?: string;
  effectiveDate?: string;
}

export interface ReadinessEvent {
  id: string;
  title: string;
  department: string;
  date: string;
  kind: "Mock survey" | "Tracer" | "Review";
}
