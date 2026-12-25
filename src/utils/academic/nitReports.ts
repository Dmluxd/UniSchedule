import type { AcademicHistoryCourse, AcademicRelation, AcademicStatus, CurriculumCourse } from './types';
import { normalizeAcademicStatus } from './rules';

const UNIVERSITY_ID = 'nit';
const normalize = (value: string) => value
  .replace(/[ي]/g, 'ی').replace(/[ك]/g, 'ک')
  .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776))
  .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632))
  .replace(/[\u200b-\u200f\ufeff]/g, '')
  .replace(/\s+/g, ' ').trim();

const text = (cell?: HTMLTableCellElement) => normalize(cell?.textContent || '');
const directRows = (table: HTMLTableElement) => Array.from(table.rows).filter(row => row.closest('table') === table);
const directCells = (row: HTMLTableRowElement) => Array.from(row.cells).filter(cell => cell.parentElement === row);
const numberValue = (value: string): number | undefined => {
  const raw = normalize(value).replace(/,/g, '').replace(/[٫/]/g, '.');
  if (!raw || raw === '-') return undefined;
  const number = Number(raw);
  return Number.isFinite(number) ? number : undefined;
};
const codeValue = (value: string) => normalize(value).replace(/\D/g, '');

function classifyRelation(raw: string): AcademicRelation['kind'] {
  const value = raw.replace(/[\s‌]/g, '');
  if (value.includes('پیشنیاز')) return 'prerequisite';
  if (value.includes('همنیاز')) return 'corequisite';
  if (value.includes('متضاد')) return 'conflict';
  if (value.includes('معادل')) return 'equivalent';
  return 'unknown';
}

function parseRelations(cell?: HTMLTableCellElement): AcademicRelation[] {
  if (!cell) return [];
  const result: AcademicRelation[] = [];
  for (const row of Array.from(cell.querySelectorAll('tr'))) {
    const cells = directCells(row);
    if (cells.length < 2) continue;
    const rawKind = text(cells[0]);
    const rawValue = text(cells[1]);
    const match = rawValue.match(/(\d{5,10})/);
    if (rawKind || rawValue) result.push({
      kind: classifyRelation(rawKind),
      rawKind,
      rawValue,
      courseCode: match?.[1]
    });
  }
  return result;
}

export interface ParsedNitAcademicReports {
  curriculum: CurriculumCourse[];
  history: AcademicHistoryCourse[];
  warnings: string[];
  report271Count: number;
  report272Count: number;
}

export function parseNitReport271(html: string): { courses: CurriculumCourse[]; warnings: string[] } {
  if (typeof DOMParser === 'undefined') throw new Error('این گزارش باید در محیط مرورگر پردازش شود.');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const warnings: string[] = [];
  let target: HTMLTableElement | undefined;
  let headerLabels: string[] = [];

  for (const table of Array.from(doc.querySelectorAll('table'))) {
    const header = directRows(table)[0];
    if (!header) continue;
    const labels = directCells(header).map(text);
    const joined = labels.join(' ');
    if (joined.includes('شماره درس') && joined.includes('نام درس') && joined.includes('پیش')) {
      target = table;
      headerLabels = labels;
      break;
    }
  }
  if (!target) return { courses: [], warnings: ['ساختار جدول دروس گزارش ۲۷۱ شناسایی نشد.'] };

  const find = (pattern: RegExp) => headerLabels.findIndex(label => pattern.test(label));
  const codeIndex = find(/شماره\s*درس/);
  const nameIndex = find(/نام\s*درس/);
  const theoryIndex = find(/تئوری/);
  const practicalIndex = find(/عملی/);
  const typeIndex = find(/نوع\s*درس/);
  const relationIndex = find(/پیش\s*نیاز|هم\s*نیاز|متضاد|معادل/);
  const termIndex = find(/^ترم$/);
  const courses: CurriculumCourse[] = [];

  for (const row of directRows(target).slice(1)) {
    const cells = directCells(row);
    const courseCode = codeValue(text(cells[codeIndex]));
    const courseName = text(cells[nameIndex]);
    if (!/^\d{5,10}$/.test(courseCode) || !courseName) continue;
    const theory = numberValue(text(cells[theoryIndex])) || 0;
    const practical = numberValue(text(cells[practicalIndex])) || 0;
    const relations = parseRelations(cells[relationIndex]);
    courses.push({
      courseCode, courseName, credits: theory + practical, relations,
      courseType: text(cells[typeIndex]) || undefined,
      term: text(cells[termIndex]) || undefined
    });
  }
  if (!courses.length) warnings.push('جدول گزارش ۲۷۱ پیدا شد، اما هیچ درس معتبری استخراج نشد.');
  if (courses.some(course => course.relations.some(relation => relation.kind === 'unknown'))) {
    warnings.push('بعضی روابط درسی ناشناخته‌اند و نباید بدون بازبینی به‌عنوان قانون قطعی استفاده شوند.');
  }
  return { courses, warnings };
}

export function parseNitReport272(html: string, statusOverrides: Record<string, AcademicStatus> = {}): { courses: AcademicHistoryCourse[]; warnings: string[] } {
  if (typeof DOMParser === 'undefined') throw new Error('این گزارش باید در محیط مرورگر پردازش شود.');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const warnings: string[] = [];
  const courses: AcademicHistoryCourse[] = [];
  let currentCategory: string | undefined;

  for (const table of Array.from(doc.querySelectorAll('table'))) {
    const rows = directRows(table);
    if (!rows.length) continue;
    const first = directCells(rows[0]).map(text);
    if (first[0]?.startsWith('دروس ')) {
      currentCategory = first[0];
      continue;
    }
    for (const row of rows) {
      const cells = directCells(row);
      const code = codeValue(text(cells[0]));
      const name = text(cells[1]);
      const credits = numberValue(text(cells[2]));
      if (!/^\d{5,10}$/.test(code) || !name || credits === undefined) continue;

      const nested = cells[4]?.querySelector('table');
      const nestedRow = nested ? directRows(nested)[0] : undefined;
      const equivalency = nestedRow ? directCells(nestedRow).map(text) : [];
      const rawStatus = text(cells[3]) || undefined;
      const status: AcademicStatus = normalizeAcademicStatus(rawStatus, statusOverrides);
      const semester = equivalency[3] || undefined;
      const grade = numberValue(equivalency[4] || '');
      const key = [code, semester || '', rawStatus || '', grade ?? ''].join('|');
      if (courses.some(item => [item.courseCode, item.semester || '', item.rawStatus || '', item.grade ?? ''].join('|') === key)) continue;
      courses.push({ courseCode: code, courseName: name, credits, status, rawStatus, semester, grade });
    }
  }

  if (!courses.length) warnings.push('هیچ سابقه درسی معتبری از گزارش ۲۷۲ استخراج نشد.');
  if (doc.querySelector('img')) warnings.push('گزارش دارای تصویر است؛ تصویر برای استخراج سوابق لازم نیست و در فایل‌های نمونه اشتراکی حذف شود.');
  if (courses.some(course => course.status === 'unknown')) {
    warnings.push('برخی وضعیت‌ها نامشخص باقی مانده‌اند؛ از جمله برچسب‌هایی که معنای آموزشی آن‌ها تأیید نشده است. این موارد به‌عنوان قبولی فرض نمی‌شوند.');
  }
  return { courses, warnings };
}

export function parseNitAcademicReports(report271Html: string, report272Html: string, statusOverrides: Record<string, AcademicStatus> = {}): ParsedNitAcademicReports {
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

export const NIT_UNIVERSITY_ID = UNIVERSITY_ID;
