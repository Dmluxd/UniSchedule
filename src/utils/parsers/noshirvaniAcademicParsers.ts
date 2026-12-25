import { normalizePersianText } from './helpers';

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

const UNIVERSITY_NAME = 'دانشگاه صنعتی نوشیروانی بابل';

function directRows(table: HTMLTableElement): HTMLTableRowElement[] {
  return Array.from(table.rows).filter(row => row.closest('table') === table);
}

function directCells(row: HTMLTableRowElement): HTMLTableCellElement[] {
  return Array.from(row.cells).filter(cell => cell.parentElement === row);
}

function cellText(cell?: HTMLTableCellElement): string {
  return normalizePersianText(cell?.textContent || '');
}

function numberValue(value: string): number | undefined {
  const normalized = normalizePersianText(value).replace(/,/g, '');
  if (!normalized || normalized === '-' || normalized === '—') return undefined;
  const parsed = Number(normalized.replace(/٫/g, '.').replace(/,/g, '.'));
  return Number.isFinite(parsed) ? parsed : undefined;
}

function classifyRelation(value: string): CurriculumRelationKind {
  const kind = normalizePersianText(value).replace(/[\s‌]/g, '');
  if (kind.includes('پیشنیاز')) return 'prerequisite';
  if (kind.includes('همنیاز')) return 'corequisite';
  if (kind.includes('متضاد')) return 'conflict';
  if (kind.includes('معادل')) return 'equivalent';
  return 'unknown';
}

function parseRelationCell(cell: HTMLTableCellElement): CurriculumRelation[] {
  const result: CurriculumRelation[] = [];
  const nestedRows = Array.from(cell.querySelectorAll('tr'));
  for (const row of nestedRows) {
    const cells = directCells(row);
    if (!cells.length) continue;
    const rawKind = cellText(cells[0]);
    const rawValue = cellText(cells[1]);
    if (!rawKind && !rawValue) continue;
    const courseMatch = rawValue.match(/(\d{5,10})\s*(.*)/);
    result.push({
      kind: classifyRelation(rawKind),
      rawKind,
      courseCode: courseMatch?.[1],
      courseName: courseMatch?.[2]?.trim() || undefined,
      rawValue
    });
  }

  if (!result.length) {
    const rawValue = cellText(cell);
    if (rawValue) {
      result.push({ kind: 'unknown', rawKind: 'نامشخص', rawValue });
    }
  }
  return result;
}

function parseMetadataPairs(doc: Document): Record<string, string> {
  const metadata: Record<string, string> = {};
  const labels = ['مقطع', 'دوره', 'دانشکده', 'گروه آموزشی', 'رشته', 'ترم ورود', 'ترم اعمال قانون', 'نوع برنامه'];
  const bodyText = normalizePersianText(doc.body?.textContent || '');
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = bodyText.match(new RegExp(escaped + '\\s*:?\\s*([^:]{1,80}?)(?=\\s+(?:' + labels.join('|') + ')\\s*:?|$)'));
    if (match?.[1]) metadata[label] = match[1].trim();
  }
  return metadata;
}

/**
 * Parses Behestan report 271 (curriculum / course-plan rules).
 * It deliberately reads only direct rows/cells of each table so nested relation
 * tables cannot be mistaken for top-level curriculum rows.
 */
export function parseNoshirvaniCurriculumReport(html: string): ParsedCurriculumReport {
  if (typeof DOMParser === 'undefined') {
    throw new Error('Curriculum report parsing requires a browser DOMParser environment.');
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const tables = Array.from(doc.querySelectorAll('table'));
  const warnings: string[] = [];
  const curriculumCourses: CurriculumCourse[] = [];
  let headerTable: HTMLTableElement | undefined;

  for (const table of tables) {
    const rows = directRows(table);
    const header = rows[0];
    if (!header) continue;
    const labels = directCells(header).map(cellText);
    const joined = labels.join(' ');
    if (joined.includes('شماره درس') && joined.includes('نام درس') && joined.some(label => label.includes('پیش نیاز'))) {
      headerTable = table;
      break;
    }
  }

  if (!headerTable) {
    return {
      reportCode: '271',
      universityId: 'nit',
      universityName: UNIVERSITY_NAME,
      curriculumCourses,
      metadata: parseMetadataPairs(doc),
      warnings: ['ساختار جدول اصلی گزارش ۲۷۱ شناسایی نشد؛ فایل یا نسخه گزارش را بررسی کنید.'],
      totalParsed: 0
    };
  }

  const rows = directRows(headerTable);
  const headerCells = directCells(rows[0]);
  const headerLabels = headerCells.map(cellText);
  const findColumn = (pattern: RegExp) => headerLabels.findIndex(label => pattern.test(label));
  const codeIndex = findColumn(/شماره\s*درس/);
  const nameIndex = findColumn(/نام\s*درس/);
  const theoryIndex = findColumn(/تئوری/);
  const practicalIndex = findColumn(/عملی/);
  const typeIndex = findColumn(/نوع\s*درس/);
  const relationIndex = findColumn(/پیش\s*نیاز|هم\s*نیاز|متضاد|معادل/);
  const mandatoryIndex = findColumn(/اجبار\s*در\s*اخذ/);
  const statusIndex = findColumn(/وضعیت\s*درس/);
  const termIndex = findColumn(/^ترم$/);
  const programIndex = findColumn(/نوع\s*برنامه/);

  for (const row of rows.slice(1)) {
    const cells = directCells(row);
    const courseCode = cellText(cells[codeIndex]);
    const courseName = cellText(cells[nameIndex]);
    if (!/^\d{5,10}$/.test(courseCode) || !courseName) continue;
    const relationCell = cells[relationIndex];
    const relations = relationCell ? parseRelationCell(relationCell) : [];
    const rawRelationText = cellText(relationCell);
    curriculumCourses.push({
      courseCode,
      courseName,
      theoryCredits: numberValue(cellText(cells[theoryIndex])),
      practicalCredits: numberValue(cellText(cells[practicalIndex])),
      courseType: cellText(cells[typeIndex]) || undefined,
      term: cellText(cells[termIndex]) || undefined,
      programType: cellText(cells[programIndex]) || undefined,
      mandatoryEnrollment: cellText(cells[mandatoryIndex]) || undefined,
      enrollmentStatus: cellText(cells[statusIndex]) || undefined,
      relations,
      rawRelationText: rawRelationText || undefined
    });
  }

  if (!curriculumCourses.length) {
    warnings.push('جدول اصلی پیدا شد، اما هیچ ردیف درس معتبری از آن استخراج نشد.');
  }
  if (curriculumCourses.some(course => course.relations.some(relation => relation.kind === 'unknown'))) {
    warnings.push('برخی روابط درسی با نوع ناشناخته حفظ شده‌اند؛ پیش از استفاده در موتور شرایط آموزشی باید بررسی شوند.');
  }

  return {
    reportCode: '271',
    universityId: 'nit',
    universityName: UNIVERSITY_NAME,
    curriculumCourses,
    metadata: parseMetadataPairs(doc),
    warnings,
    totalParsed: curriculumCourses.length
  };
}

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
