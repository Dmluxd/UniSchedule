import type { Course, SchedulePlan } from '../../types/schedule';

export type AcademicStatus = 'passed' | 'failed' | 'dropped' | 'in_progress' | 'unknown';
export type AcademicRelationKind = 'prerequisite' | 'corequisite' | 'conflict' | 'equivalent' | 'unknown';

export interface AcademicRelation {
  kind: AcademicRelationKind;
  courseCode?: string;
  rawKind?: string;
  rawValue?: string;
}

export interface CurriculumCourse {
  courseCode: string;
  courseName: string;
  credits: number;
  relations: AcademicRelation[];
  courseType?: string;
  term?: string;
}

export interface AcademicHistoryCourse {
  courseCode: string;
  courseName: string;
  credits: number;
  status: AcademicStatus;
  rawStatus?: string;
  semester?: string;
  grade?: number;
}

export interface AcademicProfile {
  universityId: string;
  curriculum: CurriculumCourse[];
  history: AcademicHistoryCourse[];
}

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
  mandatoryConcurrentCodes: string[];
}

export interface PlanningOptions {
  minCredits: number;
  maxCredits: number;
  maxScenarios?: number;
  maxSearchNodes?: number;
  preferredCourseCodes?: string[];
  /** Student category used only for local eligibility filtering; never sent to AI. */
  studentGender?: 'women' | 'men';
}

export interface GeneratedScenario {
  courses: Course[];
  totalCredits: number;
  score: number;
  warnings: string[];
  source: 'deterministic' | 'ai-ranked';
}

export interface PlanningResult {
  scenarios: GeneratedScenario[];
  rejectedCourseCount: number;
  exploredNodes: number;
  warnings: string[];
}

export interface PersistedScenario extends SchedulePlan {
  source?: 'manual' | 'ai';
}
