import { normalizePersianText } from '../helpers';
import { directRows, directCells, cellText, numberValue } from './parserUtils';
import type { CurriculumRelation, CurriculumRelationKind, CurriculumCourse, ParsedCurriculumReport } from './types';

const UNIVERSITY_NAME = 'دانشگاه صنعتی نوشیروانی بابل';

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
    if (joined.includes('شماره درس') && joined.includes('نام درس') && labels.some(label => label.includes('پیش نیاز'))) {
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

