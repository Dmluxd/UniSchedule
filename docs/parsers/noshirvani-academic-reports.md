# Noshirvani Behestan academic reports (271 / 272)

This branch adds dedicated, data-model-level parsers for two reports that are distinct from the existing course-offering import (report 110).

## Report 271 — curriculum / curriculum rules

Entry point:

```ts
parseNoshirvaniCurriculumReport(html)
```

Returns `ParsedCurriculumReport`, including course code/name, theory and practical credits, course type, term/program/status fields, and relation records.

Relations are normalized to:
- `prerequisite`
- `corequisite`
- `conflict`
- `equivalent`
- `unknown`

The parser reads the main curriculum table's direct rows and cells. Relation tables nested inside the relation column are parsed independently, so their cells are not allowed to shift the main course columns. Unknown relation labels are retained as raw data and produce a warning; they are not silently discarded.

## Report 272 — student academic record

Entry point:

```ts
parseNoshirvaniStudentAcademicReport(html)
```

Returns `ParsedStudentAcademicReport`, including student identity fields, metadata, summary credit counts, and course records with state, equivalent-course data, semester, grade, and course type.

The final column of a course row contains a nested equivalency table. Its six cells are mapped independently. Grade values using a slash decimal separator (for example, `19/5`) are normalized to a JavaScript number.

## Important boundaries

- These parsers are separate from `parseBehestanHtml` / the report-110 course catalog flow. Reports 271 and 272 are not course-offering catalogs and must not be fed into that import path.
- They are data extraction only. They do not implement eligibility, prerequisite evaluation, equivalency-group policy, failed-prerequisite exceptions, or AI schedule generation.
- The student report contains direct personal identifiers and may contain an embedded photograph. Do not commit raw report-272 exports or use them as repository fixtures. Use a fully anonymized fixture for tests; remove identifying fields and embedded image data.
- The parser's student identity fields are returned because the original report contains them. Any future UI or storage integration must explicitly minimize, protect, and avoid logging this data.
- The parsers require a browser-compatible `DOMParser`. The current repository does not include a configured test runner or DOM implementation, so automated parser tests and a TypeScript build must be run in the project environment before merge.

## Suggested verification checklist

1. Run `npm run lint`.
2. Run each parser against locally held, fully anonymized copies of reports 271 and 272.
3. Confirm report 271 produces one curriculum record per main-table course and preserves every relation kind, including empty/unknown relation labels.
4. Confirm report 272 correctly maps state, equivalent course, semester, grade (including slash decimals), and category.
5. Check that neither parser reads nested relation/equivalency rows as separate course records.
6. Confirm no personal identifiers or embedded image payloads are present in fixtures, logs, screenshots, commits, or pull-request descriptions.
