export type CurriculumRelationKind = 'prerequisite' | 'corequisite' | 'conflict' | 'equivalent' | 'unknown';

export interface CurriculumRelation {
  kind: CurriculumRelationKind;
  rawKind: string;
  courseCode?: string;
  courseName?: string;
  rawValue: string;
}

export interface CurriculumCourse {
  courseCode: string;
  courseName: string;
  theoryCredits?: number;
  practicalCredits?: number;
  courseType?: string;
  term?: string;
  programType?: string;
  enrollmentStatus?: string;
  mandatoryEnrollment?: string;
  relations: CurriculumRelation[];
  rawRelationText?: string;
}

export interface ParsedCurriculumReport {
  reportCode: '271';
  universityId: 'nit';
  universityName: string;
  curriculumCourses: CurriculumCourse[];
  metadata: Record<string, string>;
  warnings: string[];
  totalParsed: number;
}

export interface StudentAcademicCourse {
  courseCode: string;
  courseName: string;
  credits?: number;
  state?: string;
  equivalentCourseCode?: string;
  equivalentCourseName?: string;
  equivalentCredits?: number;
  semester?: string;
  grade?: number;
  courseType?: string;
  category?: string;
  rawCells: string[];
}

export interface StudentAcademicSummary {
  completedCredits?: number;
  unfinishedCredits?: number;
  remainingCredits?: number;
  rawText: string;
}

export interface ParsedStudentAcademicReport {
  reportCode: '272';
  universityId: 'nit';
  universityName: string;
  studentName?: string;
  studentId?: string;
  metadata: Record<string, string>;
  summary?: StudentAcademicSummary;
  courses: StudentAcademicCourse[];
  warnings: string[];
  totalParsed: number;
}
