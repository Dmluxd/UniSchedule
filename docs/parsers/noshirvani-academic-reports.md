# Noshirvani (NIT) Behestan report parsers

All Noshirvani-specific report parsers live under `src/utils/parsers/nit/`.
Each report has an independent parser module and a consistent public entry point.
Shared DOM/table helpers are kept in `parserUtils.ts`; university-neutral catalog
types and helpers remain in the parent parser package.

## Report 110 — course offerings

Entry point: `parseNitBehestan(html)` from `nit/report110Parser.ts`.

This is the existing catalog parser. It returns the application's `ParsedCatalog`
model and remains the parser registered for NIT in the university catalog registry.

## Report 271 — curriculum / curriculum rules

Entry point: `parseNoshirvaniCurriculumReport(html)` from `nit/report271Parser.ts`.

Returns curriculum courses and normalized relation records: prerequisite,
corequisite, conflict, equivalent, or unknown. Nested relation tables are parsed
separately from the parent course row.

## Report 272 — student academic record

Entry point: `parseNoshirvaniStudentAcademicReport(html)` from
`nit/report272Parser.ts`.

Returns course history, state, equivalency information, semester, grade, and
summary credits. The report can contain personal identifiers and an embedded
photograph. Do not commit raw exports, fixtures, logs, or screenshots containing
student identity or image data. Test only with fully anonymized local copies.

## Shared contract and boundaries

- Report-specific result types are declared in `nit/types.ts`.
- DOM row/cell and numeric parsing primitives are in `nit/parserUtils.ts`.
- `nit/index.ts` is the university-level public barrel; the root parser index
  re-exports it and keeps the existing NIT catalog registry entry intact.
- These parsers extract data only. They do not implement eligibility,
  prerequisite evaluation, failed-prerequisite exceptions, or AI scheduling.
- Run `npm run lint` and `npm run build`, then verify each report against
  anonymized local samples before merging.
