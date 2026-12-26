import type { AcademicHistoryCourse, AcademicStatus } from '../../academic/types';
import { normalizeAcademicStatus } from '../../academic/rules';
import { cellText, courseCodeValue, directCells, directRows, numberValue } from './parserUtils';

export function parseNitReport272(
  html: string,
  statusOverrides: Record<string, AcademicStatus> = {}
): { courses: AcademicHistoryCourse[]; warnings: string[] } {
  if (typeof DOMParser === 'undefined') throw new Error('این گزارش باید در محیط مرورگر پردازش شود.');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const warnings: string[] = [];
  const courses: AcademicHistoryCourse[] = [];
  const seen = new Set<string>();

  for (const table of Array.from(doc.querySelectorAll('table'))) {
    const rows = directRows(table);
    if (!rows.length) continue;
    const first = directCells(rows[0]).map(cellText);
    if (first[0]?.startsWith('دروس ')) continue;

    for (const row of rows) {
      const cells = directCells(row);
      const code = courseCodeValue(cellText(cells[0]));
      const name = cellText(cells[1]);
      const credits = numberValue(cellText(cells[2]));
      if (!/^\d{5,10}$/.test(code) || !name || credits === undefined) continue;

      // The real report stores equivalency/history details in a nested table in column 5.
      const nested = cells[4]?.querySelector('table');
      const nestedRow = nested ? directRows(nested)[0] : undefined;
      const equivalency = nestedRow ? directCells(nestedRow).map(cellText) : [];
      const rawStatus = cellText(cells[3]) || undefined;
      const status = normalizeAcademicStatus(rawStatus, statusOverrides);
      const semester = equivalency[3] || undefined;
      const grade = numberValue(equivalency[4] || '');
      const key = [code, semester || '', rawStatus || '', grade ?? ''].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      courses.push({ courseCode: code, courseName: name, credits, status, rawStatus, semester, grade });
    }
  }

  if (!courses.length) warnings.push('هیچ سابقه درسی معتبری از گزارش ۲۷۲ استخراج نشد.');
  if (doc.querySelector('img')) warnings.push('گزارش دارای تصویر است؛ تصویر برای استخراج سوابق لازم نیست و در فایل‌های نمونه اشتراکی حذف شود.');
  if (courses.some(course => course.status === 'unknown')) {
    warnings.push('برخی وضعیت‌ها نامشخص باقی مانده‌اند؛ برچسب‌های تأییدنشده به‌عنوان قبولی فرض نمی‌شوند.');
  }
  return { courses, warnings };
}
