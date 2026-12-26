import type { AcademicRelation, CurriculumCourse } from '../../academic/types';
import { cellText, courseCodeValue, directCells, directRows, numberValue } from './parserUtils';

export function parseNitReport271(html: string): { courses: CurriculumCourse[]; warnings: string[] } {
  if (typeof DOMParser === 'undefined') throw new Error('این گزارش باید در محیط مرورگر پردازش شود.');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const warnings: string[] = [];
  let target: HTMLTableElement | undefined;
  let headerLabels: string[] = [];

  for (const table of Array.from(doc.querySelectorAll('table'))) {
    const header = directRows(table)[0];
    if (!header) continue;
    const labels = directCells(header).map(cellText);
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
    const courseCode = courseCodeValue(cellText(cells[codeIndex]));
    const courseName = cellText(cells[nameIndex]);
    if (!/^\d{5,10}$/.test(courseCode) || !courseName) continue;

    const relationCell = cells[relationIndex];
    const relations: AcademicRelation[] = [];
    if (relationCell) {
      for (const relationRow of Array.from(relationCell.querySelectorAll('tr'))) {
        const relationCells = directCells(relationRow);
        const rawKind = cellText(relationCells[0]);
        const rawValue = cellText(relationCells[1]);
        const relationKind = rawKind.replace(/[\s‌]/g, '');
        const match = rawValue.match(/(\d{5,10})/);
        if (!rawKind && !rawValue) continue;
        relations.push({
          kind: relationKind.includes('پیشنیاز') ? 'prerequisite'
            : relationKind.includes('همنیاز') ? 'corequisite'
            : relationKind.includes('متضاد') ? 'conflict'
            : relationKind.includes('معادل') ? 'equivalent'
            : 'unknown',
          rawKind,
          rawValue,
          courseCode: match?.[1]
        });
      }
      if (!relations.length) {
        const rawValue = cellText(relationCell);
        if (rawValue) relations.push({ kind: 'unknown', rawKind: 'نامشخص', rawValue });
      }
    }

    const theory = numberValue(cellText(cells[theoryIndex])) || 0;
    const practical = numberValue(cellText(cells[practicalIndex])) || 0;
    courses.push({
      courseCode,
      courseName,
      credits: theory + practical,
      relations,
      courseType: cellText(cells[typeIndex]) || undefined,
      term: cellText(cells[termIndex]) || undefined
    });
  }

  if (!courses.length) warnings.push('جدول گزارش ۲۷۱ پیدا شد، اما هیچ درس معتبری استخراج نشد.');
  if (courses.some(course => course.relations.some(relation => relation.kind === 'unknown'))) {
    warnings.push('بعضی روابط درسی ناشناخته‌اند و نباید بدون بازبینی به‌عنوان قانون قطعی استفاده شوند.');
  }
  return { courses, warnings };
}
