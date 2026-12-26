// Regression coverage for authoritative NIT report statuses and chart-defined precedence.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Course } from '../src/types/schedule';
import type { AcademicHistoryCourse, AcademicProfile, CurriculumCourse } from '../src/utils/academic/types';
import { evaluateCourseEligibility, isRequirementPassed, normalizeAcademicStatus } from '../src/utils/academic/rules';
import { generateValidScenarios } from '../src/utils/academic/planner';

const curriculumCourse = (courseCode: string, relations: CurriculumCourse['relations'] = []): CurriculumCourse => ({
  courseCode, courseName: `درس ${courseCode}`, credits: 3, relations
});
const historyCourse = (courseCode: string, status: AcademicHistoryCourse['status']): AcademicHistoryCourse => ({
  courseCode, courseName: `درس ${courseCode}`, credits: 3, status
});
const profile = (universityId: string, curriculum: CurriculumCourse[], history: AcademicHistoryCourse[] = []): AcademicProfile => ({
  universityId, curriculum, history
});
const offering = (code: string, sessions: Course['sessions'] = []): Course => ({
  id: `course-${code}`, code, name: `درس ${code}`, credits: 3, color: 'blue',
  sessions, createdAt: 1
});

test('مصوب means passed, while a blank status remains unknown', () => {
  assert.equal(normalizeAcademicStatus('مصوب'), 'passed');
  assert.equal(normalizeAcademicStatus('مصوب', { مصوب: 'failed' }), 'passed');
  assert.equal(normalizeAcademicStatus(''), 'unknown');
  assert.equal(normalizeAcademicStatus('', { '': 'passed' }), 'unknown');
  assert.equal(normalizeAcademicStatus('مردود'), 'failed');
  assert.equal(normalizeAcademicStatus('حذف'), 'dropped');
  assert.equal(normalizeAcademicStatus('مصوب', { مصوب: 'passed' }), 'passed');
});

test('all prerequisites are independent AND requirements', () => {
  const dependent = curriculumCourse('33333', [
    { kind: 'prerequisite', courseCode: '11111' },
    { kind: 'prerequisite', courseCode: '22222' }
  ]);
  const data = profile('nit', [dependent], [historyCourse('11111', 'passed')]);
  const result = evaluateCourseEligibility(dependent, data);
  assert.equal(result.eligible, false);
  assert.equal(result.reasons.length, 1);
});

test('a corequisite may be passed previously or selected in the same term', () => {
  const dependent = curriculumCourse('33333', [{ kind: 'corequisite', courseCode: '11111' }]);
  const data = profile('nit', [dependent]);
  assert.equal(evaluateCourseEligibility(dependent, data).eligible, false);
  assert.equal(evaluateCourseEligibility(dependent, data, new Set(['11111'])).eligible, true);
});

test('an unpassed prerequisite never becomes a corequisite, even for NIT or when selected concurrently', () => {
  const prerequisite = curriculumCourse('11111');
  const dependent = curriculumCourse('22222', [{ kind: 'prerequisite', courseCode: '11111' }]);
  for (const status of ['unknown', 'failed'] as const) {
    const data = profile('nit', [prerequisite, dependent], [historyCourse('11111', status)]);
    const withoutRetake = evaluateCourseEligibility(dependent, data);
    assert.equal(withoutRetake.eligible, false);
    assert.deepEqual(withoutRetake.mandatoryConcurrentCodes, []);
    const withConcurrentSelection = evaluateCourseEligibility(dependent, data, new Set(['11111']));
    assert.equal(withConcurrentSelection.eligible, false);
    assert.equal(evaluateCourseEligibility(prerequisite, data).eligible, true);
  }
});

test('a chart-defined corequisite may be selected in the same term', () => {
  const corequisite = curriculumCourse('11111');
  const dependent = curriculumCourse('22222', [{ kind: 'corequisite', courseCode: '11111' }]);
  const data = profile('nit', [corequisite, dependent]);
  assert.equal(evaluateCourseEligibility(dependent, data, new Set(['11111'])).eligible, true);
  assert.equal(evaluateCourseEligibility(dependent, data).eligible, false);
});

test('a dropped prerequisite does not activate the NIT failed-prerequisite exception', () => {
  const dependent = curriculumCourse('22222', [{ kind: 'prerequisite', courseCode: '11111' }]);
  const data = profile('nit', [dependent], [historyCourse('11111', 'dropped')]);
  const result = evaluateCourseEligibility(dependent, data);
  assert.equal(result.eligible, false);
  assert.deepEqual(result.mandatoryConcurrentCodes, []);
});

test('a passed course cannot be retaken even if an earlier attempt was failed', () => {
  const target = curriculumCourse('11111');
  const data = profile('nit', [target], [
    historyCourse('11111', 'failed'),
    historyCourse('11111', 'passed')
  ]);
  assert.equal(evaluateCourseEligibility(target, data).eligible, false);
});

test('a passed equivalent course satisfies the equivalency group and prevents duplicate retake', () => {
  const a = curriculumCourse('11111', [{ kind: 'equivalent', courseCode: '22222' }]);
  const b = curriculumCourse('22222');
  const data = profile('nit', [a, b], [historyCourse('11111', 'passed')]);
  assert.equal(isRequirementPassed(data, '22222'), true);
  assert.equal(evaluateCourseEligibility(b, data).eligible, false);
});

test('conflicting courses cannot be selected together', () => {
  const a = curriculumCourse('11111', [{ kind: 'conflict', courseCode: '22222' }]);
  const b = curriculumCourse('22222');
  const data = profile('nit', [a, b]);
  assert.equal(evaluateCourseEligibility(a, data, new Set(['22222'])).eligible, false);
});

test('catalog section codes are matched to their base curriculum course code', () => {
  const data = profile('nit', [curriculumCourse('12345'), curriculumCourse('67890')]);
  const result = generateValidScenarios(
    [offering('12345_01'), offering('67890_02')],
    data,
    { minCredits: 6, maxCredits: 6, maxScenarios: 2 }
  );
  assert.equal(result.scenarios.length, 1);
  assert.equal(result.scenarios[0].totalCredits, 6);
});

test('planner rejects a combination with overlapping class sessions', () => {
  const data = profile('nit', [curriculumCourse('12345'), curriculumCourse('67890')]);
  const result = generateValidScenarios([
    offering('12345_01', [{ id: 'a', day: 'saturday', startTime: '08:00', endTime: '10:00' }]),
    offering('67890_01', [{ id: 'b', day: 'saturday', startTime: '09:00', endTime: '11:00' }])
  ], data, { minCredits: 6, maxCredits: 6, maxScenarios: 2 });
  assert.equal(result.scenarios.length, 0);
});


test('only one main Maaref course may be selected in a term', () => {
  const maarefA = { ...curriculumCourse('11111'), courseType: 'معارف اصلی' };
  const maarefB = { ...curriculumCourse('22222'), courseType: 'معارف اصلی' };
  const ordinary = { ...curriculumCourse('33333'), courseType: 'تخصصی' };
  const data = profile('nit', [maarefA, maarefB, ordinary]);
  assert.equal(evaluateCourseEligibility(maarefA, data, new Set(['22222'])).eligible, false);
  assert.equal(evaluateCourseEligibility(maarefA, data, new Set(['33333'])).eligible, true);
  assert.equal(evaluateCourseEligibility(maarefA, data).eligible, true);
});

test('planner allows at most one course from the Maaref faculty based on report 110 faculty', () => {
  const data = profile('nit', [
    curriculumCourse('11111'), curriculumCourse('22222'), curriculumCourse('33333')
  ]);
  const result = generateValidScenarios([
    { ...offering('11111'), faculty: 'دانشکده معارف اسلامی' },
    { ...offering('22222'), faculty: 'دانشكده معارف اسلامی' },
    { ...offering('33333'), faculty: 'دانشکده مهندسی برق و کامپیوتر' }
  ], data, { minCredits: 6, maxCredits: 6, maxScenarios: 20 });
  assert.ok(result.scenarios.length > 0);
  for (const scenario of result.scenarios) {
    const maarefCount = scenario.courses.filter(course => (course.faculty || '').replace(/[ي]/g, 'ی').replace(/[ك]/g, 'ک').includes('معارف')).length;
    assert.ok(maarefCount <= 1, 'a scenario must not contain more than one Maaref faculty course');
  }
});



test('women students can select women and mixed groups, excluding men and unknown groups', () => {
  const data = profile('nit', [
    curriculumCourse('11111'), curriculumCourse('22222'),
    curriculumCourse('33333'), curriculumCourse('44444')
  ]);
  const result = generateValidScenarios([
    { ...offering('11111'), id: 'women', gender: 'women' },
    { ...offering('22222'), id: 'men', gender: 'men' },
    { ...offering('33333'), id: 'mixed', gender: 'mixed' },
    { ...offering('44444'), id: 'unknown' }
  ], data, { minCredits: 6, maxCredits: 6, maxScenarios: 10, studentGender: 'women' });
  const selectedIds = result.scenarios.flatMap(item => item.courses.map(course => course.id));
  assert.ok(selectedIds.includes('women'));
  assert.ok(selectedIds.includes('mixed'));
  assert.ok(!selectedIds.includes('men'));
  assert.ok(!selectedIds.includes('unknown'));
  assert.ok(result.warnings.some(warning => warning.includes('گروه')));
});

test('men students can select men and mixed groups, excluding women and unknown groups', () => {
  const data = profile('nit', [
    curriculumCourse('11111'), curriculumCourse('22222'),
    curriculumCourse('33333'), curriculumCourse('44444')
  ]);
  const result = generateValidScenarios([
    { ...offering('11111'), id: 'women', gender: 'women' },
    { ...offering('22222'), id: 'men', gender: 'men' },
    { ...offering('33333'), id: 'mixed', gender: 'mixed' },
    { ...offering('44444'), id: 'unknown' }
  ], data, { minCredits: 6, maxCredits: 6, maxScenarios: 10, studentGender: 'men' });
  const selectedIds = result.scenarios.flatMap(item => item.courses.map(course => course.id));
  assert.ok(selectedIds.includes('men'));
  assert.ok(selectedIds.includes('mixed'));
  assert.ok(!selectedIds.includes('women'));
  assert.ok(!selectedIds.includes('unknown'));
});

test('gender eligibility is enforced before scenario generation', () => {
  const data = profile('nit', [curriculumCourse('11111')]);
  const result = generateValidScenarios([
    { ...offering('11111'), gender: 'men' }
  ], data, { minCredits: 3, maxCredits: 3, studentGender: 'women' });
  assert.equal(result.scenarios.length, 0);
  assert.ok(result.warnings.some(warning => warning.includes('دسته جنسیتی')));
});
