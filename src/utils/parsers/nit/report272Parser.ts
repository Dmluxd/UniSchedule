import { normalizePersianText } from '../helpers';
import { directRows, directCells, cellText, numberValue } from './parserUtils';
import type { StudentAcademicSummary, StudentAcademicCourse, ParsedStudentAcademicReport } from './types';

const UNIVERSITY_NAME = 'دانشگاه صنعتی نوشیروانی بابل';

function parseStudentMetadata(doc: Document): { studentName?: string; studentId?: string; metadata: Record<string, string> } {
  const metadata: Record<string, string> = {};
  const labels = new Set(['دانشکده', 'نام پدر', 'گروه آموزشی', 'شماره ملی', 'رشته', 'شناسنامه', 'مقطع', 'محل صدور', 'دوره', 'تاریخ تولد', 'معدل کل', 'ترم ورود', 'ترم اجرا']);
  let studentName: string | undefined;
  let studentId: string | undefined;

  for (const table of Array.from(doc.querySelectorAll('table'))) {
    for (const row of directRows(table)) {
      const values = directCells(row).map(cellText);
      if (!studentId && /^\\d{7,12}$/.test(values[0] || '') && values[1]) {
        studentId = values[0];
        studentName = values[1];
      }
      for (let i = 0; i < values.length; i++) {
        const label = values[i].replace(/[:：]/g, '').trim();
        if (!labels.has(label)) continue;
        let valueIndex = i + 1;
        while (valueIndex < values.length && (!values[valueIndex] || /^[:：]$/.test(values[valueIndex]))) valueIndex++;
        if (valueIndex < values.length) metadata[label] = values[valueIndex];
      }
    }
  }
  return { studentName, studentId, metadata };
}

function parseSummary(doc: Document): StudentAcademicSummary | undefined {
  const text = normalizePersianText(doc.body?.textContent || '');
  const completed = text.match(/واحد\\s*تطبیقی\\s*:\\s*([\\d.]+)/);
  const unfinished = text.match(/واحد\\s*ناتمام\\s*:\\s*([\\d.]+)/);
  const remaining = text.match(/واحد\\s*باقیمانده\\s*:\\s*([\\d.]+)/);
  if (!completed && !unfinished && !remaining) return undefined;
  return {
    completedCredits: numberValue(completed?.[1] || ''),
    unfinishedCredits: numberValue(unfinished?.[1] || ''),
    remainingCredits: numberValue(remaining?.[1] || ''),
    rawText: [completed?.[0], unfinished?.[0], remaining?.[0]].filter(Boolean).join(' | ')
  };
}

/**
 * Parses Behestan report 272 (student academic record).
 * Each course row contains a nested equivalency table in its final cell.
 * Values from that nested table are mapped separately instead of flattening
 * all descendant cells (which shifts semester, grade and course-type columns).
 */
export function parseNoshirvaniStudentAcademicReport(html: string): ParsedStudentAcademicReport {
  if (typeof DOMParser === 'undefined') {
    throw new Error('Student academic report parsing requires a browser DOMParser environment.');
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const identity = parseStudentMetadata(doc);
  const summary = parseSummary(doc);
  const warnings: string[] = [];
  const courses: StudentAcademicCourse[] = [];
  const tables = Array.from(doc.querySelectorAll('table'));
  let currentCategory: string | undefined;

  for (const table of tables) {
    const rows = directRows(table);
    if (!rows.length) continue;
    const firstRowCells = directCells(rows[0]);
    const firstValues = firstRowCells.map(cellText);
    if (firstValues[0]?.startsWith('دروس ')) {
      currentCategory = firstValues[0];
      continue;
    }

    for (const row of rows) {
      const cells = directCells(row);
      const code = cellText(cells[0]);
      const name = cellText(cells[1]);
      const credits = numberValue(cellText(cells[2]));
      if (!/^\\d{5,10}$/.test(code) || !name || credits === undefined) continue;

      const nested = cells[4]?.querySelector('table');
      const nestedRow = nested ? directRows(nested)[0] : undefined;
      const equivalentCells = nestedRow ? directCells(nestedRow).map(cellText) : [];
      const state = cellText(cells[3]) || undefined;

      courses.push({
        courseCode: code,
        courseName: name,
        credits,
        state,
        equivalentCourseCode: /^\\d{5,10}$/.test(equivalentCells[0] || '') ? equivalentCells[0] : undefined,
        equivalentCourseName: equivalentCells[1] || undefined,
        equivalentCredits: numberValue(equivalentCells[2] || ''),
        semester: equivalentCells[3] || undefined,
        grade: numberValue(equivalentCells[4] || ''),
        courseType: equivalentCells[5] || undefined,
        category: currentCategory,
        rawCells: [code, name, String(credits), state || '', ...equivalentCells]
      });
    }
  }

  const unique = new Map<string, StudentAcademicCourse>();
  for (const course of courses) {
    const key = [course.courseCode, course.semester || '', course.grade ?? '', course.state || ''].join('|');
    if (!unique.has(key)) unique.set(key, course);
  }

  if (!unique.size) warnings.push('هیچ ردیف درسی شناسایی نشد؛ ساختار گزارش یا نسخه HTML را بررسی کنید.');
  if (doc.querySelector('img')) warnings.push('فایل شامل تصویر جاسازی‌شده است؛ تصویر برای استخراج سوابق لازم نیست و باید از نمونه‌های اشتراکی حذف شود.');

  const result = Array.from(unique.values());
  return {
    reportCode: '272',
    universityId: 'nit',
    universityName: UNIVERSITY_NAME,
    ...identity,
    summary,
    courses: result,
    warnings,
    totalParsed: result.length
  };
}