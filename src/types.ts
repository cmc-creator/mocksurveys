export type SurveyStatus = "In progress" | "Scheduled" | "Complete";
export type ActionStatus = "Open" | "In review" | "Complete";
export type ChecklistStatus = "Not started" | "In progress" | "Complete" | "Needs follow-up";
export type ReadinessPlanStatus = ChecklistStatus | "Not applicable";
export type TracerOutcome = "Not assessed" | "As expected" | "Opportunity" | "Safety concern";
export type CrosswalkReviewStatus = "Source needed" | "In review" | "Current";

export const readinessDomains = [
  "Leadership and governance",
  "Patient rights and responsibilities",
  "Assessment and care planning",
  "Medication management",
  "Infection prevention",
  "Environment of care",
  "Life safety",
  "Emergency preparedness",
  "Medical records and information management",
  "Staffing and competency",
  "Quality and performance improvement",
  "Patient privacy and confidentiality",
  "Outpatient and ambulatory care",
  "Inpatient psychiatry: admission and assessment",
  "Inpatient psychiatry: treatment planning",
  "Inpatient psychiatry: observation and safety",
  "Inpatient psychiatry: restrictive interventions",
  "Inpatient psychiatry: medication and monitoring",
  "Inpatient psychiatry: transitions and discharge",
] as const;

export type ReadinessDomain = (typeof readinessDomains)[number] | "Other / local priority";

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
  reviewStatus: CrosswalkReviewStatus;
  revision?: string;
  sourceUrl?: string;
  effectiveDate?: string;
  internalPolicyReference?: string;
  nextReviewDate?: string;
}

export interface SurveyChecklistItem {
  id: string;
  surveyId: string;
  domain: ReadinessDomain;
  prompt: string;
  status: ChecklistStatus;
  owner: string;
  dueDate: string;
  sourceReference: string;
  policyReference: string;
  notes: string;
}

export interface TracerStep {
  id: string;
  tracerId: string;
  sequence: number;
  stage: string;
  department: string;
  role: string;
  checkpoint: string;
  outcome: TracerOutcome;
  notes: string;
  sourceReference: string;
  policyReference: string;
}

export interface CrosswalkReviewEvent {
  id: string;
  crosswalkId: string;
  title: string;
  department: string;
  reviewDate: string;
  reviewStatus: CrosswalkReviewStatus;
}

export interface ReadinessEvent {
  id: string;
  title: string;
  department: string;
  date: string;
  kind: "Mock survey" | "Tracer" | "Review" | "Readiness task";
}

export interface ReadinessPlanTask {
  id: string;
  title: string;
  department: string;
  domain: ReadinessDomain;
  date: string;
  status: ReadinessPlanStatus;
  owner: string;
  sourceReference: string;
  notes: string;
  isCustom: boolean;
}
