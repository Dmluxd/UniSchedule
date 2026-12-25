import type { HTMLTableElement, HTMLTableRowElement, HTMLTableCellElement } from 'typescript';

export function normalizeNitText(value: string): string {
  return value
    .replace(/[ي]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632))
    .replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function directRows(table: HTMLTableElement): HTMLTableRowElement[] {
  return Array.from(table.rows).filter(row => row.closest('table') === table);
}

export function directCells(row: HTMLTableRowElement): HTMLTableCellElement[] {
  return Array.from(row.cells).filter(cell => cell.parentElement === row);
}

export function cellText(cell?: HTMLTableCellElement): string {
  return normalizeNitText(cell?.textContent || '');
}

export function numberValue(value: string): number | undefined {
  const raw = normalizeNitText(value).replace(/,/g, '').replace(/[٫/]/g, '.');
  if (!raw || raw === '-') return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function courseCodeValue(value: string): string {
  return normalizeNitText(value).replace(/\D/g, '');
}
