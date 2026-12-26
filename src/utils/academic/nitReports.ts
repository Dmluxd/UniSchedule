import type { AcademicHistoryCourse, AcademicStatus, CurriculumCourse } from './types';
import { parseNitReport271, parseNitReport272 } from '../parsers/nit';

export interface ParsedNitAcademicReports {
  curriculum: CurriculumCourse[];
  history: AcademicHistoryCourse[];
  warnings: string[];
  report271Count: number;
  report272Count: number;
}

export { parseNitReport271, parseNitReport272 };

export function parseNitAcademicReports(
  report271Html: string,
  report272Html: string,
  statusOverrides: Record<string, AcademicStatus> = {}
): ParsedNitAcademicReports {
  const curriculum = parseNitReport271(report271Html);
  const history = parseNitReport272(report272Html, statusOverrides);
  return {
    curriculum: curriculum.courses,
    history: history.courses,
    warnings: [...curriculum.warnings, ...history.warnings],
    report271Count: curriculum.courses.length,
    report272Count: history.courses.length
  };
}

export const NIT_UNIVERSITY_ID = 'nit';
