import type { Course } from '../../types/schedule';
import { validateCourse } from '../timeUtils';
import { evaluateCourseEligibility, findCourseRelations, isRequirementPassed, validateSelectedCurriculum } from './rules';
import type { AcademicProfile, CurriculumCourse, PlanningOptions, PlanningResult, GeneratedScenario } from './types';

const codeKey = (value?: string) => {
  const normalized = (value || '').replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632)).trim();
  const base = normalized.match(/^(\d{5,10})(?:[_\-/\s]|$)/)?.[1];
  return base || normalized.replace(/[^0-9a-z]/gi, '');
};

function hasAcademicConflict(candidate: CurriculumCourse, selected: CurriculumCourse[], profile: AcademicProfile): boolean {
  const candidateRelations = findCourseRelations(profile, candidate);
  const selectedCodes = new Set(selected.map(item => codeKey(item.courseCode)));
  if (candidateRelations.conflicts.some(code => selectedCodes.has(code))) return true;
  return selected.some(item => findCourseRelations(profile, item).conflicts.includes(codeKey(candidate.courseCode)));
}

function hasScheduleConflict(candidate: Course, selected: Course[]): boolean {
  return validateCourse({ sessions: candidate.sessions || [], exam: candidate.exam }, selected).hasConflict;
}

function normalizeFaculty(value?: string): string {
  return (value || '')
    .replace(/[ي]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isMaarefFacultyCourse(course: Course): boolean {
  return normalizeFaculty(course.faculty).includes('معارف');
}

function scoreScenario(courses: Course[], preferred: Set<string>): number {
  const credits = courses.reduce((sum, course) => sum + (Number(course.credits) || 0), 0);
  const preferredCount = courses.filter(course => preferred.has(codeKey(course.code))).length;
  const starredCount = courses.filter(course => course.isStarred).length;
  return preferredCount * 100 + starredCount * 20 + courses.length + credits / 100;
}

/**
 * Generates only rule-valid combinations. AI is never trusted to waive a prerequisite,
 * corequisite, equivalency, conflict, credit-limit, or timetable rule.
 */
export function generateValidScenarios(
  catalog: Course[],
  profile: AcademicProfile,
  options: PlanningOptions
): PlanningResult {
  const minCredits = Math.min(24, Math.max(0, options.minCredits));
  const maxCredits = Math.min(24, Math.max(minCredits, options.maxCredits));
  const maxScenarios = Math.max(1, Math.min(20, options.maxScenarios ?? 5));
  const maxSearchNodes = Math.max(100, options.maxSearchNodes ?? 12000);
  const preferred = new Set((options.preferredCourseCodes || []).map(codeKey));
  // When a student category is supplied, fail closed: only same-category and mixed
  // offerings are eligible. Unknown/missing group categories are excluded.
  const genderEligibleCatalog = options.studentGender
    ? catalog.filter(offering => offering.gender === 'mixed' || offering.gender === options.studentGender)
    : catalog;
  const genderRejectedCount = catalog.length - genderEligibleCatalog.length;
  const passedCodes = new Set(profile.curriculum.filter(item => isRequirementPassed(profile, item.courseCode)).map(item => codeKey(item.courseCode)));
  const candidates = profile.curriculum
    .filter(item => !passedCodes.has(codeKey(item.courseCode)))
    .flatMap(item => genderEligibleCatalog
      .filter(offering => codeKey(offering.code) === codeKey(item.courseCode))
      .map(offering => ({ curriculum: item, catalog: offering })));
  const matchedCurriculumCodes = new Set(candidates.map(item => codeKey(item.curriculum.courseCode)));
  const eligibleCurriculumCount = profile.curriculum.filter(item => !passedCodes.has(codeKey(item.courseCode))).length;
  candidates.sort((a, b) => {
    const aPreferred = preferred.has(codeKey(a.curriculum.courseCode)) || Boolean(a.catalog.isStarred);
    const bPreferred = preferred.has(codeKey(b.curriculum.courseCode)) || Boolean(b.catalog.isStarred);
    return Number(bPreferred) - Number(aPreferred) || a.curriculum.courseName.localeCompare(b.curriculum.courseName, 'fa');
  });

  const scenarios: GeneratedScenario[] = [];
  let exploredNodes = 0;
  const availableCodes = new Set(candidates.map(item => codeKey(item.curriculum.courseCode)));
  const selectedCurriculum: CurriculumCourse[] = [];
  const selectedCourses: Course[] = [];

  const saveScenario = () => {
    if (scenarios.length >= maxScenarios) return;
    const errors = validateSelectedCurriculum(selectedCurriculum, profile);
    if (errors.length) return;
    const credits = selectedCourses.reduce((sum, item) => sum + (Number(item.credits) || 0), 0);
    if (credits < minCredits || credits > maxCredits) return;
    const key = selectedCourses.map(item => codeKey(item.code)).sort().join('|');
    if (scenarios.some(item => item.courses.map(course => codeKey(course.code)).sort().join('|') === key)) return;
    scenarios.push({
      courses: [...selectedCourses],
      totalCredits: credits,
      score: scoreScenario(selectedCourses, preferred),
      warnings: [],
      source: 'deterministic'
    });
  };

  const visit = (index: number, currentCredits: number) => {
    if (exploredNodes++ >= maxSearchNodes || scenarios.length >= maxScenarios * 4) return;
    if (currentCredits > maxCredits) return;
    if (index >= candidates.length) {
      saveScenario();
      return;
    }

    const { curriculum, catalog: candidate } = candidates[index];
    const selectedCodes = new Set(selectedCurriculum.map(item => codeKey(item.courseCode)));
    const eligibility = evaluateCourseEligibility(curriculum, profile, selectedCodes, availableCodes);
    // The university rule is based on the faculty shown in report 110,
    // not the curriculum's generic course-type column in report 271.
    const exceedsMaarefFacultyLimit = isMaarefFacultyCourse(candidate) &&
      selectedCourses.some(isMaarefFacultyCourse);
    const canAdd = eligibility.eligible &&
      !exceedsMaarefFacultyLimit &&
      !selectedCodes.has(codeKey(curriculum.courseCode)) &&
      !hasAcademicConflict(curriculum, selectedCurriculum, profile) &&
      !hasScheduleConflict(candidate, selectedCourses);

    if (canAdd && currentCredits + (Number(candidate.credits) || 0) <= maxCredits) {
      selectedCurriculum.push(curriculum);
      selectedCourses.push(candidate);
      visit(index + 1, currentCredits + (Number(candidate.credits) || 0));
      selectedCurriculum.pop();
      selectedCourses.pop();
    }
    visit(index + 1, currentCredits);
  };

  visit(0, 0);
  scenarios.sort((a, b) => b.score - a.score || b.totalCredits - a.totalCredits);
  const finalScenarios = scenarios.slice(0, maxScenarios);
  const warnings: string[] = [];
  if (!finalScenarios.length) warnings.push('با اطلاعات فعلی، سناریوی معتبری در بازه واحد انتخاب‌شده پیدا نشد.');
  if (exploredNodes >= maxSearchNodes) warnings.push('برای جلوگیری از طولانی‌شدن پردازش، جست‌وجو در سقف تعیین‌شده متوقف شد.');
  if (options.studentGender && genderRejectedCount > 0) warnings.push(`${genderRejectedCount} گروه به دلیل ناسازگاری دسته جنسیتی یا نامشخص‌بودن آن از انتخاب خودکار کنار گذاشته شد.`);
  if (!options.studentGender) warnings.push('جنسیت دانشجو برای فیلتر گروه‌های مجاز تعیین نشده است؛ فیلتر جنسیتی اعمال نشد.');
  if (matchedCurriculumCodes.size < eligibleCurriculumCount) warnings.push('برخی دروس چارت در گزارش ارائه دروس پیدا نشدند و قابل انتخاب نبودند.');
  return {
    scenarios: finalScenarios,
    rejectedCourseCount: eligibleCurriculumCount - matchedCurriculumCodes.size,
    exploredNodes: Math.min(exploredNodes, maxSearchNodes),
    warnings
  };
}

export function validateAiRanking(
  scenarios: GeneratedScenario[],
  requestedCodes: string[][]
): GeneratedScenario[] {
  const normalized = requestedCodes.map(list => new Set(list.map(codeKey)));
  const ranked: GeneratedScenario[] = [];
  for (const codes of normalized) {
    const match = scenarios.find(scenario =>
      scenario.courses.length === codes.size &&
      scenario.courses.every(course => codes.has(codeKey(course.code)))
    );
    if (match && !ranked.some(item => item === match)) ranked.push({ ...match, source: 'ai-ranked' });
  }
  return [...ranked, ...scenarios.filter(item => !ranked.includes(item))];
}

export function buildProfile(
  universityId: string,
  curriculum: CurriculumCourse[],
  history: AcademicProfile['history']
): AcademicProfile {
  return { universityId, curriculum, history };
}
