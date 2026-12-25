import { normalizePersianText } from '../helpers';

export function directRows(table: HTMLTableElement): HTMLTableRowElement[] {
  return Array.from(table.rows).filter(row => row.closest('table') === table);
}

export function directCells(row: HTMLTableRowElement): HTMLTableCellElement[] {
  return Array.from(row.cells).filter(cell => cell.parentElement === row);
}

export function cellText(cell?: HTMLTableCellElement): string {
  return normalizePersianText(cell?.textContent || '');
}

export function numberValue(value: string): number | undefined {
  const normalized = normalizePersianText(value).replace(/,/g, '');
  if (!normalized || normalized === '-' || normalized === '—') return undefined;
  const parsed = Number(normalized.replace(/[٫,/]/g, '.'));
  return Number.isFinite(parsed) ? parsed : undefined;
}
