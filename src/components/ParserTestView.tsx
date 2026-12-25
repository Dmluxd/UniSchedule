import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Code2, FileUp, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  parseNitBehestan,
  parseNoshirvaniCurriculumReport,
  parseNoshirvaniStudentAcademicReport
} from '../utils/parsers/nit';
import type {
  ParsedCatalog,
  ParsedCurriculumReport,
  ParsedStudentAcademicReport
} from '../utils/parsers';

type ReportCode = '110' | '271' | '272';
type SafeResult = Record<string, unknown>;

const PRIVATE_METADATA_LABELS = new Set([
  'نام پدر', 'شماره ملی', 'شناسنامه', 'محل صدور', 'تاریخ تولد'
]);

function redactResult(reportCode: ReportCode, value: ParsedCatalog | ParsedCurriculumReport | ParsedStudentAcademicReport): SafeResult {
  if (reportCode === '272') {
    const parsed = value as ParsedStudentAcademicReport;
    const safeMetadata = Object.fromEntries(
      Object.entries(parsed.metadata || {}).filter(([key]) => !PRIVATE_METADATA_LABELS.has(key))
    );
    const { studentName, studentId, metadata: _metadata, ...rest } = parsed;
    return {
      ...rest,
      metadata: safeMetadata,
      identityDetected: Boolean(studentName || studentId),
      identityValuesRedacted: true
    };
  }

  if (reportCode === '110') {
    const parsed = value as ParsedCatalog;
    const { studentName, studentId, ...rest } = parsed;
    return {
      ...rest,
      ...(studentName || studentId ? { identityDetected: true, identityValuesRedacted: true } : {})
    };
  }

  return value as unknown as SafeResult;
}

export const ParserTestView: React.FC = () => {
  const [reportCode, setReportCode] = useState<ReportCode>('110');
  const [html, setHtml] = useState('');
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<SafeResult | null>(null);
  const [error, setError] = useState('');
  const [hasRun, setHasRun] = useState(false);

  const courseRows = useMemo(() => {
    if (!result) return [];
    if (reportCode === '110') {
      return ((result.courses as Array<Record<string, unknown>>) || []).map(course => ({
        code: String(course.code || ''),
        name: String(course.name || ''),
        credits: course.credits,
        extra: [course.faculty, course.department, course.instructor].filter(Boolean).join(' · ')
      }));
    }
    if (reportCode === '271') {
      return ((result.curriculumCourses as Array<Record<string, unknown>>) || []).map(course => ({
        code: String(course.courseCode || ''),
        name: String(course.courseName || ''),
        credits: [course.theoryCredits, course.practicalCredits].filter(value => value !== undefined).join(' + '),
        extra: ((course.relations as Array<Record<string, unknown>>) || [])
          .map(relation => `${relation.rawKind}: ${relation.rawValue}`).join(' | ')
      }));
    }
    return ((result.courses as Array<Record<string, unknown>>) || []).map(course => ({
      code: String(course.courseCode || ''),
      name: String(course.courseName || ''),
      credits: course.credits,
      extra: [course.state, course.semester, course.grade !== undefined ? `نمره ${course.grade}` : '']
        .filter(Boolean).join(' · ')
    }));
  }, [result, reportCode]);

  const warnings = (result?.warnings as string[] | undefined) || [];

  const handleFile = async (file?: File) => {
    if (!file) return;
    setError('');
    setResult(null);
    setHasRun(false);
    setFileName(file.name);
    try {
      setHtml(await file.text());
    } catch {
      setError('خواندن فایل ممکن نشد. فایل را با فرمت HTML ذخیره و دوباره انتخاب کنید.');
    }
  };

  const handleParse = () => {
    setError('');
    setResult(null);
    setHasRun(true);
    if (!html.trim()) {
      setError('ابتدا فایل HTML را انتخاب کنید یا محتوای آن را در کادر قرار دهید.');
      return;
    }

    try {
      let parsed: ParsedCatalog | ParsedCurriculumReport | ParsedStudentAcademicReport;
      if (reportCode === '110') parsed = parseNitBehestan(html);
      else if (reportCode === '271') parsed = parseNoshirvaniCurriculumReport(html);
      else parsed = parseNoshirvaniStudentAcademicReport(html);
      setResult(redactResult(reportCode, parsed));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'هنگام اجرای Parser خطای ناشناخته‌ای رخ داد.');
    }
  };

  const clearAll = () => {
    setHtml('');
    setFileName('');
    setResult(null);
    setError('');
    setHasRun(false);
  };

  return (
    <section className="w-full max-w-7xl mx-auto space-y-5" dir="rtl">
      <div className="rounded-3xl border border-indigo-200 dark:border-[#2a2b30] bg-white dark:bg-[#18191d] p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
              <Code2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100">آزمایش Parser گزارش‌های نوشیروانی</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">محیط توسعه برای اجرای مستقیم Parserها و بررسی داده‌های استخراج‌شده</p>
            </div>
          </div>
          <span className="w-fit rounded-full border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
            فقط در حالت توسعه
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2">
          {([
            ['110', 'گزارش ۱۱۰', 'دروس ارائه‌شده'],
            ['271', 'گزارش ۲۷۱', 'چارت و روابط دروس'],
            ['272', 'گزارش ۲۷۲', 'سوابق تحصیلی']
          ] as const).map(([code, title, description]) => (
            <button
              key={code}
              type="button"
              onClick={() => { setReportCode(code); setResult(null); setError(''); setHasRun(false); }}
              className={`rounded-2xl border p-4 text-right transition-all cursor-pointer ${
                reportCode === code
                  ? 'border-indigo-400 bg-indigo-50 dark:border-emerald-700 dark:bg-emerald-950/30'
                  : 'border-slate-200 dark:border-[#303137] hover:bg-slate-50 dark:hover:bg-[#202126]'
              }`}
            >
              <span className="block text-sm font-black text-slate-900 dark:text-slate-100">{title}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1">{description}</span>
            </button>
          ))}
        </div>

        <div className="mt-5 rounded-2xl border border-slate-200 dark:border-[#303137] p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">ورودی HTML گزارش {reportCode}</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">فایل ذخیره‌شده از صفحه گزارش بهستان را انتخاب کنید یا HTML آن را جای‌گذاری کنید.</p>
            </div>
            <label className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-100 dark:bg-[#25262c] hover:bg-slate-200 dark:hover:bg-[#303137] px-4 py-2.5 text-xs font-bold cursor-pointer transition-colors">
              <FileUp className="w-4 h-4" />
              انتخاب فایل HTML
              <input
                type="file"
                accept=".html,.htm,text/html"
                className="hidden"
                onChange={event => handleFile(event.target.files?.[0])}
              />
            </label>
          </div>
          {fileName && <p className="text-[11px] text-emerald-700 dark:text-emerald-400">فایل انتخاب‌شده: {fileName}</p>}
          <textarea
            value={html}
            onChange={event => { setHtml(event.target.value); setFileName(''); setResult(null); setHasRun(false); }}
            rows={9}
            spellCheck={false}
            placeholder="محتوای HTML گزارش را اینجا جای‌گذاری کنید…"
            className="w-full rounded-xl border border-slate-200 dark:border-[#383a40] bg-slate-50 dark:bg-[#111214] text-slate-800 dark:text-slate-200 p-3 text-xs leading-6 font-mono outline-none focus:ring-2 focus:ring-indigo-500/30 resize-y"
          />
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleParse}
              className="flex-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-[#00B87C] dark:hover:bg-[#00d18d] text-white dark:text-black py-3 text-xs font-black transition-colors cursor-pointer"
            >
              اجرای Parser گزارش {reportCode}
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-[#383a40] px-4 py-3 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#25262c] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              پاک‌کردن
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-sky-200 dark:border-sky-900/70 bg-sky-50 dark:bg-sky-950/20 p-3 text-[11px] leading-5 text-sky-800 dark:text-sky-200">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <p>پردازش در همین مرورگر و به‌صورت محلی انجام می‌شود؛ HTML در سرور ارسال یا در حافظه دائمی ذخیره نمی‌شود. در گزارش ۲۷۲، نام، شماره دانشجویی و فیلدهای هویتی از خروجی نمایشی حذف می‌شوند. با این حال برای اشتراک‌گذاری خروجی یا اسکرین‌شات، فقط از نمونه ناشناس‌سازی‌شده استفاده کنید.</p>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/20 p-4 flex items-start gap-2 text-rose-700 dark:text-rose-300 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {hasRun && result && (
        <div className="rounded-3xl border border-slate-200 dark:border-[#2a2b30] bg-white dark:bg-[#18191d] p-5 sm:p-7 shadow-sm space-y-5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-black text-slate-900 dark:text-slate-100">نتیجه اجرای Parser</h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-xl bg-slate-50 dark:bg-[#222329] p-3">
              <span className="block text-[10px] text-slate-500">گزارش</span>
              <strong className="block mt-1 text-lg text-slate-900 dark:text-white">{reportCode}</strong>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#222329] p-3">
              <span className="block text-[10px] text-slate-500">ردیف استخراج‌شده</span>
              <strong className="block mt-1 text-lg text-slate-900 dark:text-white">{String(result.totalParsed ?? 0)}</strong>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#222329] p-3">
              <span className="block text-[10px] text-slate-500">هشدارها</span>
              <strong className="block mt-1 text-lg text-slate-900 dark:text-white">{String(warnings.length)}</strong>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#222329] p-3">
              <span className="block text-[10px] text-slate-500">وضعیت</span>
              <strong className={`block mt-1 text-sm ${Number(result.totalParsed || 0) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {Number(result.totalParsed || 0) > 0 ? 'استخراج انجام شد' : 'بدون ردیف معتبر'}
              </strong>
            </div>
          </div>

          {reportCode === '272' && result.identityDetected === true && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300 rounded-xl bg-amber-50 dark:bg-amber-950/20 p-3">اطلاعات هویتی در فایل تشخیص داده شد، اما مقادیر آن در این صفحه نمایش داده نمی‌شوند.</p>
          )}

          {warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/20 p-3 space-y-1">
              <h3 className="text-xs font-black text-amber-800 dark:text-amber-200">هشدارهای Parser</h3>
              {warnings.map((warning, index) => <p key={index} className="text-[11px] text-amber-800 dark:text-amber-200">{warning}</p>)}
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">دروس استخراج‌شده ({courseRows.length})</h3>
            {courseRows.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#303137]">
                <table className="w-full min-w-[620px] text-right text-xs">
                  <thead className="bg-slate-50 dark:bg-[#222329] text-slate-600 dark:text-slate-300">
                    <tr><th className="p-3">کد درس</th><th className="p-3">نام درس</th><th className="p-3">واحد</th><th className="p-3">جزئیات / روابط</th></tr>
                  </thead>
                  <tbody>
                    {courseRows.map((course, index) => (
                      <tr key={`${course.code}-${index}`} className="border-t border-slate-100 dark:border-[#303137]">
                        <td className="p-3 font-mono">{course.code || '—'}</td>
                        <td className="p-3 font-bold">{course.name || '—'}</td>
                        <td className="p-3">{String(course.credits ?? '—')}</td>
                        <td className="p-3 whitespace-normal max-w-xl">{course.extra || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-500 rounded-xl bg-slate-50 dark:bg-[#222329] p-4">هیچ ردیف درسی استخراج نشد. ساختار HTML یا نسخه گزارش را بررسی کن.</p>
            )}
          </div>

          <details className="rounded-xl border border-slate-200 dark:border-[#303137]">
            <summary className="cursor-pointer p-3 text-xs font-bold text-slate-700 dark:text-slate-200">مشاهده خروجی ساختاریافته JSON (اطلاعات هویتی حذف شده)</summary>
            <pre className="overflow-auto max-h-[520px] p-4 text-[11px] leading-5 text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#111214] rounded-b-xl" dir="ltr">{JSON.stringify(result, null, 2)}</pre>
          </details>
        </div>
      )}
    </section>
  );
};
