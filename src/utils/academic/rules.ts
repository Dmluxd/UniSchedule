import type { Course } from '../../types/schedule';
import { normalizeCourseCode } from '../timeUtils';
import type {
  AcademicProfile, AcademicRelation, AcademicStatus, CurriculumCourse, EligibilityResult
} from './types';

const cleanCode = (value?: string) => normalizeCourseCode(value).replace(/[^a-z0-9]/gi, '');
const passedStatuses = new Set(['قبول', 'پاس', 'پاس شده', 'گذرانده', 'موفق', 'passed', 'completed']);
const failedStatuses = new Set(['مردود', 'رد', 'ناموفق', 'failed']);
const droppedStatuses = new Set(['حذف', 'حذف شده', 'حذف اضطراری', 'حذف آموزشی', 'dropped', 'withdrawn']);
const inProgressStatuses = new Set(['در حال اخذ', 'درحال اخذ', 'اخذ شده', 'در حال گذراندن', 'in progress', 'enrolled']);

export function normalizeAcademicStatus(raw?: string, overrides: Record<string, AcademicStatus> = {}): AcademicStatus {
  const value = (raw || '').trim().replace(/[ي]/g, 'ی').replace(/[ك]/g, 'ک').replace(/\s+/g, ' ');
  // These two report-272 semantics are authoritative and cannot be overridden.
  if (!value) return 'unknown';
  if (value === 'مصوب') return 'passed';
  const override = overrides[value] ?? overrides[value.toLowerCase()];
  if (override) return override;
  if (passedStatuses.has(value.toLowerCase())) return 'passed';
  if (failedStatuses.has(value.toLowerCase())) return 'failed';
  if (droppedStatuses.has(value.toLowerCase())) return 'dropped';
  if (inProgressStatuses.has(value.toLowerCase())) return 'in_progress';
  // An unrecognized status means only that passing is not established.
  // It must never be interpreted as a failed attempt or trigger a prerequisite exception.
  return 'unknown';
}

export function getCurriculumCourse(profile: AcademicProfile, code: string): CurriculumCourse | undefined {
  const normalized = cleanCode(code);
  return profile.curriculum.find(course => cleanCode(course.courseCode) === normalized);
}

function historyStatus(profile: AcademicProfile, code: string): AcademicStatus[] {
  const normalized = cleanCode(code);
  return profile.history
    .filter(item => cleanCode(item.courseCode) === normalized)
    .map(item => item.status);
}

function hasPassed(profile: AcademicProfile, code: string): boolean {
  return historyStatus(profile, code).includes('passed');
}

function isMainMaarefCourse(course: CurriculumCourse): boolean {
  const type = (course.courseType || '')
    .replace(/[ي]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return type.includes('معارف اصلی');
}

function relationCodes(course: CurriculumCourse, kind: AcademicRelation['kind']): string[] {
  return course.relations
    .filter(relation => relation.kind === kind && relation.courseCode)
    .map(relation => cleanCode(relation.courseCode))
    .filter(Boolean);
}

function equivalentComponent(profile: AcademicProfile, startCode: string): Set<string> {
  const result = new Set<string>([cleanCode(startCode)]);
  const queue = [cleanCode(startCode)];
  while (queue.length) {
    const current = queue.shift()!;
    const currentCourse = getCurriculumCourse(profile, current);
    if (!currentCourse) continue;
    for (const code of relationCodes(currentCourse, 'equivalent')) {
      if (!result.has(code)) {
        result.add(code);
        queue.push(code);
      }
    }
    for (const candidate of profile.curriculum) {
      if (relationCodes(candidate, 'equivalent').includes(current)) {
        const code = cleanCode(candidate.courseCode);
        if (!result.has(code)) {
          result.add(code);
          queue.push(code);
        }
      }
    }
  }
  return result;
}

export function isRequirementPassed(profile: AcademicProfile, code: string): boolean {
  if (hasPassed(profile, code)) return true;
  return Array.from(equivalentComponent(profile, code)).some(item => item !== cleanCode(code) && hasPassed(profile, item));
}

export function evaluateCourseEligibility(
  course: CurriculumCourse,
  profile: AcademicProfile,
  selectedCodes: Set<string> = new Set(),
  availableCodes: Set<string> = selectedCodes
): EligibilityResult {
  const reasons: string[] = [];
  const mandatoryConcurrentCodes: string[] = [];
  const courseCode = cleanCode(course.courseCode);

  if (isRequirementPassed(profile, course.courseCode)) {
    reasons.push('این درس در سوابق تحصیلی با وضعیت قبولی ثبت شده و نباید دوباره اخذ شود.');
  }

  if (isMainMaarefCourse(course)) {
    const anotherMainMaarefSelected = profile.curriculum.some(item =>
      cleanCode(item.courseCode) !== courseCode &&
      selectedCodes.has(cleanCode(item.courseCode)) &&
      isMainMaarefCourse(item)
    );
    if (anotherMainMaarefSelected) {
      reasons.push('در هر ترم فقط اخذ یک درس از گروه معارف اصلی مجاز است.');
    }
  }

  // Every prerequisite is an independent AND requirement.
  for (const prerequisiteCode of relationCodes(course, 'prerequisite')) {
    if (isRequirementPassed(profile, prerequisiteCode)) continue;

    // A prerequisite is a strict precedence relation from the curriculum:
    // it must already be passed in a previous term. Neither an unpassed/blank
    // history status nor a failed status may convert it into a corequisite.
    reasons.push(`پیش‌نیاز ${prerequisiteCode} باید در ترم‌های گذشته با موفقیت گذرانده شده باشد.`);
  }

  for (const corequisiteCode of relationCodes(course, 'corequisite')) {
    if (!isRequirementPassed(profile, corequisiteCode) && !selectedCodes.has(corequisiteCode) && !availableCodes.has(corequisiteCode)) {
      reasons.push(`هم‌نیاز ${corequisiteCode} باید قبلاً پاس شده یا در همین ترم اخذ شود.`);
    }
  }

  for (const conflictCode of relationCodes(course, 'conflict')) {
    if (selectedCodes.has(conflictCode)) {
      reasons.push(`اخذ هم‌زمان با درس متضاد ${conflictCode} مجاز نیست.`);
    }
  }

  // An equivalency group can contribute at most one unpassed course in the same term.
  const equivalentCodes = equivalentComponent(profile, course.courseCode);
  if (Array.from(equivalentCodes).some(code => code !== courseCode && selectedCodes.has(code))) {
    reasons.push('از گروه دروس معادل، یک درس دیگر در همین سناریو انتخاب شده است.');
  }

  return { eligible: reasons.length === 0, reasons, mandatoryConcurrentCodes };
}

export function validateSelectedCurriculum(
  selected: CurriculumCourse[],
  profile: AcademicProfile
): string[] {
  const codes = new Set(selected.map(course => cleanCode(course.courseCode)));
  const errors: string[] = [];
  for (const course of selected) {
    const result = evaluateCourseEligibility(course, profile, codes, codes);
    // A course is checked against the full selection, but its own code must not count as a conflict.
    errors.push(...result.reasons.map(reason => `${course.courseName}: ${reason}`));
  }
  return [...new Set(errors)];
}

export function findCourseRelations(profile: AcademicProfile, course: CurriculumCourse) {
  return {
    prerequisites: relationCodes(course, 'prerequisite'),
    corequisites: relationCodes(course, 'corequisite'),
    conflicts: relationCodes(course, 'conflict'),
    equivalents: Array.from(equivalentComponent(profile, course.courseCode))
  };
}

export function matchCatalogCourse(course: CurriculumCourse, catalog: Course[]): Course | undefined {
  const code = cleanCode(course.courseCode);
  return catalog.find(item => cleanCode(item.code) === code);
}
