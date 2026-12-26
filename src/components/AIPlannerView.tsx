import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, FileUp, KeyRound, Loader2, LockKeyhole, Sparkles, Trash2, GraduationCap, FileText } from 'lucide-react';
import type { Course, SchedulePlan } from '../types/schedule';
import { generateValidScenarios, parseNitAcademicReports, normalizeAcademicStatus, type AcademicProfile, type AcademicStatus, type GeneratedScenario } from '../utils/academic';
import { toPersianDigits } from '../utils/timeUtils';
import { getAcademicReports, saveAcademicReports } from '../utils/academicReportsStorage';
import type { UniversityId } from '../utils/parsers';

interface AIPlannerViewProps {
  catalogCourses: Course[];
  universityId?: string;
  onAppendPlans: (plans: SchedulePlan[]) => void;
}

type Notice = { type: 'success' | 'error' | 'info'; message: string };

export const AIPlannerView: React.FC<AIPlannerViewProps> = ({ catalogCourses, universityId, onAppendPlans }) => {
  const [minCredits, setMinCredits] = useState(12);
  const [maxCredits, setMaxCredits] = useState(24);
  const [studentGender, setStudentGender] = useState<'women' | 'men' | ''>('');
  const selectedUniversity = universityId as UniversityId | undefined;
  const [baseUrl, setBaseUrl] = useState('');
  const [report271, setReport271] = useState('');
  const [report272, setReport272] = useState('');
  const [report271Name, setReport271Name] = useState('');
  const [report272Name, setReport272Name] = useState('');
  const [draggingReport, setDraggingReport] = useState<'271' | '272' | null>(null);
  const report271InputRef = React.useRef<HTMLInputElement>(null);
  const report272InputRef = React.useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<AcademicProfile | null>(null);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [detectedStatusLabels, setDetectedStatusLabels] = useState<string[]>([]);
  const [statusOverrides, setStatusOverrides] = useState<Record<string, AcademicStatus>>({});
  const [scenarios, setScenarios] = useState<GeneratedScenario[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [keyConfigured, setKeyConfigured] = useState(false);
  const [secureStorageAvailable, setSecureStorageAvailable] = useState(false);
  const [modelName, setModelName] = useState('');
  const [busy, setBusy] = useState(false);
  const [reportsStorageReady, setReportsStorageReady] = useState(false);

  const isElectron = typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron);
  const canGenerate = Boolean(selectedUniversity === 'nit' && profile && catalogCourses.length && studentGender && minCredits >= 12 && maxCredits <= 24 && minCredits <= maxCredits);
  const totalCurriculumCredits = useMemo(() => profile?.curriculum.reduce((sum, item) => sum + item.credits, 0) || 0, [profile]);

  React.useEffect(() => {
    if (selectedUniversity !== 'nit') {
      setProfile(null);
      setScenarios([]);
    }
  }, [selectedUniversity]);

  React.useEffect(() => {
    let cancelled = false;
    getAcademicReports().then(saved => {
      if (cancelled) return;
      if (saved) {
        setReport271(saved.report271 || '');
        setReport272(saved.report272 || '');
        setReport271Name(saved.report271Name || '');
        setReport272Name(saved.report272Name || '');
        setStatusOverrides(saved.statusOverrides || {});
        if (selectedUniversity === 'nit' && saved.report271?.trim() && saved.report272?.trim()) {
          try {
            const parsed = parseNitAcademicReports(saved.report271, saved.report272, saved.statusOverrides || {});
            setDetectedStatusLabels(Array.from(new Set(parsed.history.map(item => item.rawStatus).filter((value): value is string => Boolean(value)))));
            setParseWarnings(parsed.warnings);
            if (parsed.curriculum.length && parsed.history.length) {
              setProfile({ universityId: 'nit', curriculum: parsed.curriculum, history: parsed.history });
              setNotice({ type: 'success', message: 'گزارش‌های ذخیره‌شده ۲۷۱ و ۲۷۲ بازیابی و دوباره پردازش شدند.' });
            } else {
              setNotice({ type: 'info', message: 'گزارش‌های قبلی بازیابی شدند؛ برای استفاده، آن‌ها را دوباره پردازش و بررسی کن.' });
            }
          } catch {
            setNotice({ type: 'error', message: 'گزارش‌های ذخیره‌شده بازیابی شدند، اما پردازش خودکار آن‌ها ناموفق بود.' });
          }
        }
      }
      setReportsStorageReady(true);
    }).catch(() => { if (!cancelled) setReportsStorageReady(true); });
    return () => { cancelled = true; };
  }, []);

  React.useEffect(() => {
    if (!reportsStorageReady || selectedUniversity !== 'nit') return;
    saveAcademicReports({ report271, report272, report271Name, report272Name, statusOverrides })
      .catch(() => setNotice({ type: 'error', message: 'ذخیره گزارش‌های تحصیلی روی دستگاه انجام نشد.' }));
  }, [reportsStorageReady, selectedUniversity, report271, report272, report271Name, report272Name, statusOverrides]);

  React.useEffect(() => {
    if (!window.electronAPI?.isElectron) return;
    window.electronAPI.getAiKeyStatus().then(status => {
      setKeyConfigured(status.configured);
      setSecureStorageAvailable(status.secureStorageAvailable);
      setModelName(status.model);
      setBaseUrl(status.baseUrl || '');
    }).catch(() => setNotice({ type: 'error', message: 'وضعیت تنظیمات اتصال هوش مصنوعی دریافت نشد.' }));
  }, []);

  const readFile = async (file: File | undefined, report: '271' | '272') => {
    if (!file) return;
    const value = await file.text();
    if (report === '271') { setReport271(value); setReport271Name(file.name); }
    else { setReport272(value); setReport272Name(file.name); }
    setProfile(null);
    setScenarios([]);
    setNotice({ type: 'info', message: 'محتوای گزارش دریافت شد؛ برای تحلیل، هر دو گزارش را پردازش کن.' });
  };

  const handleReportDrop = (event: React.DragEvent<HTMLDivElement>, report: '271' | '272') => {
    event.preventDefault();
    event.stopPropagation();
    setDraggingReport(null);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    const isHtml = /\.(html|htm)$/i.test(file.name) || file.type.includes('html') || file.type === 'text/plain';
    if (!isHtml) {
      setNotice({ type: 'error', message: 'فرمت فایل نامعتبر است. لطفاً فایل HTML با پسوند html یا htm انتخاب کن.' });
      return;
    }
    void readFile(file, report);
  };

  const handleReportFileChange = (event: React.ChangeEvent<HTMLInputElement>, report: '271' | '272') => {
    void readFile(event.target.files?.[0], report);
    event.target.value = '';
  };

  const renderReportUpload = (report: '271' | '272') => {
    const is271 = report === '271';
    const name = is271 ? report271Name : report272Name;
    const dragging = draggingReport === report;
    const inputRef = is271 ? report271InputRef : report272InputRef;
    return (
      <div className="space-y-2">
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); inputRef.current?.click(); } }}
          onDragOver={event => { event.preventDefault(); event.stopPropagation(); setDraggingReport(report); }}
          onDragEnter={event => { event.preventDefault(); event.stopPropagation(); setDraggingReport(report); }}
          onDragLeave={event => { event.preventDefault(); event.stopPropagation(); if (!event.currentTarget.contains(event.relatedTarget as Node)) setDraggingReport(null); }}
          onDrop={event => handleReportDrop(event, report)}
          className={`w-full min-h-44 flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-3xl transition-all cursor-pointer select-none group ${dragging
            ? 'border-indigo-500 dark:border-emerald-400 bg-indigo-50/90 dark:bg-emerald-950/60 ring-4 ring-indigo-500/20 dark:ring-emerald-500/20 scale-[1.01]'
            : 'border-indigo-200 dark:border-emerald-800/40 bg-white dark:bg-[#131416] hover:bg-indigo-50/50 dark:hover:bg-emerald-950/20 hover:border-indigo-300 dark:hover:border-emerald-700/60'}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".html,.htm,text/html"
            className="hidden"
            onChange={event => handleReportFileChange(event, report)}
            onClick={event => event.stopPropagation()}
          />
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-3 transition-transform ${dragging
            ? 'bg-indigo-600 dark:bg-[#00B87C] text-white dark:text-black scale-110 animate-bounce shadow-md'
            : 'bg-indigo-50 dark:bg-emerald-950/40 text-indigo-600 dark:text-emerald-400 border border-indigo-100 dark:border-emerald-800/40 group-hover:scale-110'}`}>
            <FileUp className="w-7 h-7" />
          </div>
          <span className={`font-extrabold text-sm text-center ${dragging ? 'text-indigo-700 dark:text-emerald-300' : 'text-slate-800 dark:text-slate-100'}`}>
            {dragging ? 'فایل HTML را همینجا رها کن...' : 'انتخاب یا رها کردن (Drag & Drop) فایل HTML'}
          </span>
          <span className="text-slate-400 dark:text-slate-500 text-[11px] mt-1.5 text-center">
            {dragging ? 'برای بارگذاری، فایل را رها کن' : 'فایل گزارش را اینجا بکش و رها کن یا برای انتخاب کلیک کن'}
          </span>
          {name && <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="w-3.5 h-3.5" />{name}</span>}
        </div>
      </div>
    );
  };

  const parseReports = () => {
    setNotice(null);
    if (selectedUniversity !== 'nit') {
      setNotice({ type: 'error', message: 'ابتدا گزارش ۱۱۰ دانشگاه صنعتی نوشیروانی بابل را از بخش بانک دروس وارد کن؛ همه گزارش‌ها باید متعلق به همین دانشگاه باشند.' });
      return;
    }
    setScenarios([]);
    if (!report271.trim() || !report272.trim()) {
      setNotice({ type: 'error', message: 'برای رعایت پیش‌نیازها و وضعیت قبولی/مردودی، هر دو گزارش ۲۷۱ و ۲۷۲ لازم هستند.' });
      return;
    }
    try {
      const parsed = parseNitAcademicReports(report271, report272, statusOverrides);
      setDetectedStatusLabels(Array.from(new Set(parsed.history.map(item => item.rawStatus).filter((value): value is string => Boolean(value)))));
      if (!parsed.curriculum.length || !parsed.history.length) {
        setProfile(null);
        setNotice({ type: 'error', message: 'استخراج کامل انجام نشد. نسخه HTML هر دو گزارش و ساختار آن‌ها را بررسی کن.' });
        setParseWarnings(parsed.warnings);
        return;
      }
      setProfile({ universityId: 'nit', curriculum: parsed.curriculum, history: parsed.history });
      setParseWarnings(parsed.warnings);
      setNotice({
        type: 'success',
        message: `پردازش شد: ${toPersianDigits(parsed.report271Count)} درس در چارت و ${toPersianDigits(parsed.report272Count)} ردیف سابقه تحصیلی.`
      });
    } catch {
      setProfile(null);
      setNotice({ type: 'error', message: 'پردازش گزارش‌ها با خطا مواجه شد. فایل‌ها را دوباره از سامانه بهستان دریافت کن.' });
    }
  };

  const saveApiKey = async () => {
    if (!window.electronAPI?.isElectron) return;
    if (!apiKey.trim() && !keyConfigured) {
      setNotice({ type: 'error', message: 'کلید API را وارد کن.' });
      return;
    }
    setBusy(true);
    try {
      const result = await window.electronAPI.saveAiSettings({ baseUrl, model: modelName, apiKey: apiKey.trim() });
      if (!result.success) throw new Error(result.error || 'ذخیره کلید انجام نشد.');
      setApiKey('');
      setKeyConfigured(true);
      setNotice({ type: 'success', message: 'کلید در فضای امن سیستم‌عامل ذخیره شد؛ مقدار آن در برنامه یا مخزن نگهداری نمی‌شود.' });
    } catch (error) {
      setNotice({ type: 'error', message: error instanceof Error ? error.message : 'ذخیره کلید ناموفق بود.' });
    } finally { setBusy(false); }
  };

  const testApi = async () => {
    if (!window.electronAPI?.isElectron) return;
    setBusy(true);
    try {
      const result = await window.electronAPI.testAiConnection();
      setNotice(result.success
        ? { type: 'success', message: `اتصال به سرویس هوش مصنوعی و مدل ${result.model} موفق بود.` }
        : { type: 'error', message: result.error || 'اتصال ناموفق بود.' });
    } catch { setNotice({ type: 'error', message: 'آزمون اتصال ناموفق بود.' }); }
    finally { setBusy(false); }
  };

  const removeApiKey = async () => {
    if (!window.electronAPI?.isElectron) return;
    const result = await window.electronAPI.removeAiKey();
    if (result.success) {
      setKeyConfigured(false);
      setNotice({ type: 'success', message: 'کلید ذخیره‌شده از دستگاه حذف شد.' });
    } else setNotice({ type: 'error', message: result.error || 'حذف کلید ناموفق بود.' });
  };

  const generate = async () => {
    if (selectedUniversity !== 'nit') {
      setNotice({ type: 'error', message: 'سناریوی هوشمند فعلاً فقط برای دانشگاه صنعتی نوشیروانی بابل فعال است. ابتدا بانک دروس همین دانشگاه را انتخاب کن.' });
      return;
    }
    if (!profile) {
      setNotice({ type: 'error', message: 'ابتدا گزارش‌های ۲۷۱ و ۲۷۲ را پردازش کن.' });
      return;
    }
    if (!catalogCourses.length) {
      setNotice({ type: 'error', message: 'ابتدا گزارش ۱۱۰ را از بخش بانک دروس وارد کن.' });
      return;
    }
    if (!studentGender) {
      setNotice({ type: 'error', message: 'برای فیلتر گروه‌های مجاز، جنسیت دانشجو را انتخاب کن.' });
      return;
    }
    if (!Number.isInteger(minCredits) || !Number.isInteger(maxCredits) || minCredits < 12 || maxCredits > 24 || minCredits > maxCredits) {
      setNotice({ type: 'error', message: 'بازه واحد باید بین ۱۲ تا ۲۴ باشد و حداقل از حداکثر بیشتر نباشد.' });
      return;
    }
    setBusy(true);
    setNotice({ type: 'info', message: 'در حال ساخت سناریوهای معتبر با بررسی قوانین آموزشی و تداخل‌ها…' });
    try {
      const result = generateValidScenarios(catalogCourses, profile, {
        minCredits, maxCredits, maxScenarios: 8, maxSearchNodes: 16000, studentGender
      });
      if (!result.scenarios.length) {
        setScenarios([]);
        setNotice({ type: 'error', message: result.warnings.join(' ') || 'سناریوی معتبری پیدا نشد.' });
        return;
      }
      let ranked = result.scenarios;
      if (isElectron && keyConfigured && window.electronAPI) {
        const payload = {
          scenarios: result.scenarios.map((scenario, index) => ({
            id: String(index),
            credits: scenario.totalCredits,
            courses: scenario.courses.map(course => ({
              code: course.code || '',
              name: course.name,
              credits: course.credits,
              preferred: Boolean(course.isStarred)
            }))
          }))
        };
        const aiResult = await window.electronAPI.rankAiScenarios(payload);
        if (aiResult.success && aiResult.rankedScenarioIds?.length) {
          // Apply the model's ordering without accepting any course changes.
          const order = new Map(aiResult.rankedScenarioIds.map((id, index) => [Number(id), index]));
          ranked = [...result.scenarios].sort((a, b) => {
            const ai = result.scenarios.indexOf(a);
            const bi = result.scenarios.indexOf(b);
            return (order.get(ai) ?? 999) - (order.get(bi) ?? 999);
          }).map(item => ({
            ...item,
            source: order.has(result.scenarios.indexOf(item)) ? 'ai-ranked' as const : 'deterministic' as const
          }));
        } else {
          setNotice({ type: 'info', message: 'سناریوها با موتور قوانین تولید شدند؛ رتبه‌بندی AI در دسترس نبود و از ترتیب قطعی استفاده شد.' });
        }
      } else if (!isElectron && import.meta.env.VITE_AI_RANKING_ENDPOINT) {
        try {
          const response = await fetch(import.meta.env.VITE_AI_RANKING_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ scenarios: result.scenarios.map((scenario, index) => ({ id: String(index), credits: scenario.totalCredits, courses: scenario.courses.map(course => ({ code: course.code || '', name: course.name, credits: course.credits, preferred: Boolean(course.isStarred) })) })) }),
          });
          if (!response.ok) throw new Error('HTTP ' + response.status);
          const webResult = await response.json() as { success?: boolean; rankedScenarioIds?: string[]; model?: string };
          if (webResult.success && webResult.rankedScenarioIds?.length) {
            const order = new Map(webResult.rankedScenarioIds.map((id, index) => [Number(id), index]));
            ranked = [...result.scenarios].sort((a, b) => {
              const ai = result.scenarios.indexOf(a);
              const bi = result.scenarios.indexOf(b);
              return (order.get(ai) ?? 999) - (order.get(bi) ?? 999);
            }).map(item => ({
              ...item,
              source: order.has(result.scenarios.indexOf(item)) ? 'ai-ranked' as const : 'deterministic' as const
            }));
          } else {
            setNotice({ type: 'info', message: 'سناریوها با موتور قوانین ساخته شدند؛ سرویس مشترک رتبه‌بندی قابل استفاده نبود.' });
          }
        } catch {
          setNotice({ type: 'info', message: 'سناریوها با موتور قوانین ساخته شدند؛ اتصال سرویس مشترک AI در دسترس نبود.' });
        }
      } else if (!isElectron) {
        setNotice({ type: 'info', message: 'موتور قوانین محلی فعال است. سرویس مشترک رتبه‌بندی AI هنوز برای این نسخه وب تنظیم نشده است.' });
      } else {
        setNotice({ type: 'info', message: 'سناریوها با موتور قوانین محلی تولید شدند. برای رتبه‌بندی AI، تنظیمات ارائه‌دهنده را تکمیل کن.' });
      }
      setScenarios(ranked);
      if (result.warnings.length) setParseWarnings(previous => [...previous, ...result.warnings]);
    } catch {
      setNotice({ type: 'error', message: 'تولید سناریو با خطای غیرمنتظره مواجه شد.' });
    } finally { setBusy(false); }
  };

  const appendScenarios = () => {
    if (!scenarios.length) return;
    const now = Date.now();
    const newPlans: SchedulePlan[] = scenarios.map((scenario, index) => ({
      id: `ai-plan-${now}-${index}`,
      name: `سناریوی هوشمند ${toPersianDigits(index + 1)}`,
      courses: scenario.courses.map((course, courseIndex) => ({
        ...course,
        id: `ai-course-${now}-${index}-${courseIndex}`,
        sessions: (course.sessions || []).map((session, sessionIndex) => ({
          ...session, id: `ai-session-${now}-${index}-${courseIndex}-${sessionIndex}`
        })),
        createdAt: now
      })),
      createdAt: now,
      source: 'ai'
    }));
    onAppendPlans(newPlans);
    setNotice({ type: 'success', message: `${toPersianDigits(newPlans.length)} سناریوی جدید به فهرست سناریوها اضافه شد؛ سناریوهای قبلی حفظ شدند.` });
  };

  return (
    <section className="max-w-6xl mx-auto space-y-5" dir="rtl">
      <div className="rounded-3xl border border-indigo-200 dark:border-[#2a2b30] bg-white dark:bg-[#18191d] p-5 sm:p-7 shadow-sm space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-emerald-950/30 text-indigo-600 dark:text-emerald-400 flex items-center justify-center shrink-0"><Sparkles className="w-6 h-6" /></div>
          <div>
            <h1 className="text-lg font-black text-slate-900 dark:text-slate-100">تولید هوشمند سناریوهای انتخاب واحد</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-6">گزارش‌های ۲۷۱ و ۲۷۲ را با آپلود فایل HTML یا Paste کردن OuterHTML وارد کن، بازه واحد را تعیین کن و سناریوهای قابل اخذ را بساز. دانشجو با مدل گفتگو نمی‌کند؛ مدل فقط سناریوهای از قبل اعتبارسنجی‌شده را رتبه‌بندی می‌کند.</p>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-200 dark:border-emerald-900/50 bg-indigo-50/60 dark:bg-emerald-950/15 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-indigo-600 dark:text-emerald-400" />
            <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">دانشگاه انتخاب‌شده برای همه گزارش‌ها</h2>
          </div>
          {selectedUniversity === 'nit' ? (
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">دانشگاه صنعتی نوشیروانی بابل — گزارش ۱۱۰ بانک دروس و گزارش‌های ۲۷۱ و ۲۷۲ همگی باید متعلق به همین دانشگاه باشند.</p>
          ) : selectedUniversity ? (
            <p className="text-xs text-amber-700 dark:text-amber-300">دانشگاه فعلی در بانک دروس پشتیبانی می‌شود، اما سناریوی هوشمند آن هنوز فعال نشده است. فعلاً فقط نوشیروانی بابل پشتیبانی می‌شود.</p>
          ) : (
            <p className="text-xs text-amber-700 dark:text-amber-300">ابتدا از بخش بانک دروس، گزارش ۱۱۰ را وارد و دانشگاه را انتخاب کن. انتخاب همان‌جا برای تمام گزارش‌های این بخش اعمال می‌شود.</p>
          )}
        </div>

        {selectedUniversity === 'nit' ? <>
        <div className="rounded-2xl border border-sky-200 dark:border-sky-900/50 bg-sky-50/70 dark:bg-sky-950/20 overflow-hidden">
          <details>
            <summary className="cursor-pointer list-none p-4 flex items-center justify-between gap-3 text-xs font-bold text-sky-900 dark:text-sky-200">
              <span className="flex items-center gap-2"><FileText className="w-4 h-4" /> راهنمای دریافت گزارش‌های ۲۷۱ و ۲۷۲ از سامانه بهستان</span>
              <span className="text-sky-600">⌄</span>
            </summary>
            <div className="border-t border-sky-200 dark:border-sky-900/50 p-4 space-y-3 text-[11px] leading-6 text-sky-950 dark:text-sky-100">
              <p className="font-bold">گزارش ۲۷۱ — چارت دروس و روابط آموزشی</p>
              <ol className="list-decimal pr-5 space-y-1">
                <li>در سامانه بهستان دانشگاه صنعتی نوشیروانی بابل، گزارش شماره ۲۷۱ را باز کن.</li>
                <li>خروجی کامل گزارش را در حالت جدولی نمایش بده.</li>
                <li>در ابزار توسعه‌دهنده مرورگر، عنصر اصلی صفحه را انتخاب و از مسیر Copy، گزینه Copy outerHTML را بزن.</li>
              </ol>
              <p className="font-bold pt-2">گزارش ۲۷۲ — سوابق تحصیلی</p>
              <ol className="list-decimal pr-5 space-y-1">
                <li>گزارش شماره ۲۷۲ را در همان سامانه باز کن و همه سوابق را در خروجی جدولی نمایش بده.</li>
                <li>مانند گزارش ۲۷۱، کد کامل صفحه را با Copy outerHTML کپی کن.</li>
              </ol>
              <p className="rounded-xl bg-white/70 dark:bg-black/20 p-3">برای هر گزارش می‌توانی کد کپی‌شده را مستقیماً در کادر مربوط Paste کنی؛ یا آن را در فایل متنی قرار بدهی، با پسوند HTML ذخیره و آپلود کنی. هر دو روش پذیرفته می‌شوند.</p>
              <p className="text-amber-700 dark:text-amber-300 font-bold">توجه: هر دو گزارش باید متعلق به یک دانشجو و یک دانشگاه باشند. برای جلوگیری از تشخیص اشتباه روابط، فایل ناقص یا فقط بخشی از جدول را وارد نکن.</p>
            </div>
          </details>
        </div>

        <div className="flex items-center gap-2">
          <FileUp className="w-4 h-4 text-indigo-600 dark:text-emerald-400" />
          <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">۲. فایل گزارش‌ها را بارگذاری یا کد HTML را وارد کنید</h2>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          <div className="rounded-2xl border border-slate-200 dark:border-[#303137] p-4 space-y-3">
            <div>
              <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">گزارش ۲۷۱ — چارت و روابط دروس</span>
              <span className="block text-[11px] text-slate-500 mt-1">پیش‌نیاز، هم‌نیاز، متضاد و معادل</span>
            </div>
            {renderReportUpload('271')}
            <div className="border-t border-slate-200 dark:border-[#303137] pt-3 space-y-2">
              <p className="text-[11px] font-bold text-slate-500">یا کد کامل HTML گزارش ۲۷۱ (OuterHTML) را مستقیماً اینجا Paste کن:</p>
              <textarea value={report271} onChange={event => { setReport271(event.target.value); setReport271Name(''); setProfile(null); setScenarios([]); }} placeholder="<!DOCTYPE html> ... یا <html> ... </html>" dir="ltr" spellCheck={false} className="w-full h-28 rounded-xl border border-slate-200 dark:border-[#383a40] bg-slate-50 dark:bg-[#111214] p-3 text-left text-[11px] font-mono resize-y" />
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-[#303137] p-4 space-y-3">
            <div>
              <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">گزارش ۲۷۲ — سوابق تحصیلی</span>
              <span className="block text-[11px] text-slate-500 mt-1">وضعیت درس، ترم اخذ و نمره</span>
            </div>
            {renderReportUpload('272')}
            <div className="border-t border-slate-200 dark:border-[#303137] pt-3 space-y-2">
              <p className="text-[11px] font-bold text-slate-500">یا کد کامل HTML گزارش ۲۷۲ (OuterHTML) را مستقیماً اینجا Paste کن:</p>
              <textarea value={report272} onChange={event => { setReport272(event.target.value); setReport272Name(''); setProfile(null); setScenarios([]); }} placeholder="<!DOCTYPE html> ... یا <html> ... </html>" dir="ltr" spellCheck={false} className="w-full h-28 rounded-xl border border-slate-200 dark:border-[#383a40] bg-slate-50 dark:bg-[#111214] p-3 text-left text-[11px] font-mono resize-y" />
            </div>
          </div>
        </div>
        </> : <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/20 p-4 text-xs leading-6 text-amber-800 dark:text-amber-200">
          در حال حاضر Parser گزارش‌های چارت و سوابق تحصیلی فقط برای دانشگاه صنعتی نوشیروانی بابل پیاده‌سازی شده است. انتخاب دانشگاه‌های دیگر تا زمان آماده‌شدن Parser و قواعد اختصاصی آن‌ها غیرفعال است.
        </div>}

        <div className="flex flex-col sm:flex-row gap-3">
          <button type="button" onClick={parseReports} disabled={selectedUniversity !== 'nit'} className="rounded-xl border border-indigo-200 dark:border-indigo-900 px-4 py-3 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 disabled:opacity-40">پردازش و اعتبارسنجی گزارش‌ها</button>
          <div className="flex-1 flex items-center gap-2 text-[11px] text-slate-500">
            {profile ? <><CheckCircle2 className="w-4 h-4 text-emerald-500" /> {toPersianDigits(profile.curriculum.length)} درس چارت، {toPersianDigits(profile.history.length)} سابقه؛ مجموع واحدهای چارت {toPersianDigits(totalCurriculumCredits)}</> : 'هنوز گزارش‌ها پردازش نشده‌اند.'}
          </div>
        </div>

        {parseWarnings.length > 0 && <div className="rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 p-3 space-y-1 text-[11px] text-amber-800 dark:text-amber-200">{parseWarnings.map((warning, index) => <p key={index}>• {warning}</p>)}</div>}

        {detectedStatusLabels.length > 0 && <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 p-4 space-y-3">
          <div>
            <h3 className="text-xs font-extrabold text-amber-800 dark:text-amber-200">بازبینی برچسب‌های وضعیت کارنامه</h3>
            <p className="text-[11px] text-slate-500 mt-1">وضعیت‌هایی که معنای آن‌ها قطعی نیست، خودکار به قبولی تبدیل نمی‌شوند. وضعیت «مصوب» به معنی پاس‌شدن درس است؛ وضعیت خالی فقط یعنی پاس‌شدن آن در گزارش ثبت نشده و لزوماً به معنی مردودی نیست.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {detectedStatusLabels.map(label => <label key={label} className="flex items-center justify-between gap-3 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-200">{label}</span>
              <select value={statusOverrides[label] || normalizeAcademicStatus(label)} onChange={event => {
                setStatusOverrides(previous => ({ ...previous, [label]: event.target.value as AcademicStatus }));
                setProfile(null);
                setScenarios([]);
              }} className="rounded-lg border border-slate-200 dark:border-[#383a40] bg-slate-50 dark:bg-[#111214] px-2 py-2 text-xs">
                <option value="passed">قبول‌شده</option>
                <option value="failed">مردود</option>
                <option value="dropped">حذف‌شده</option>
                <option value="in_progress">در حال اخذ</option>
                <option value="unknown">نامشخص / تأییدنشده</option>
              </select>
            </label>)}
          </div>
          <button type="button" onClick={parseReports} className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-4 py-2.5 text-xs font-bold">اعمال وضعیت‌ها و پردازش مجدد</button>
        </div>}

        <div className="rounded-2xl border border-slate-200 dark:border-[#303137] p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">جنسیت دانشجو</h2>
          <p className="text-[11px] text-slate-500">این انتخاب فقط روی همین دستگاه برای فیلتر گروه‌های مجاز استفاده می‌شود و به سرویس هوش مصنوعی ارسال نخواهد شد.</p>
          <div className="grid grid-cols-2 gap-3">
            <label className={`flex items-center gap-2 rounded-xl border p-3 text-xs cursor-pointer ${studentGender === 'women' ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/30' : 'border-slate-200 dark:border-[#383a40]'}`}>
              <input type="radio" name="student-gender" value="women" checked={studentGender === 'women'} onChange={() => { setStudentGender('women'); setScenarios([]); }} /> بانوان
            </label>
            <label className={`flex items-center gap-2 rounded-xl border p-3 text-xs cursor-pointer ${studentGender === 'men' ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/30' : 'border-slate-200 dark:border-[#383a40]'}`}>
              <input type="radio" name="student-gender" value="men" checked={studentGender === 'men'} onChange={() => { setStudentGender('men'); setScenarios([]); }} /> آقایان
            </label>
          </div>
          <p className="text-[11px] text-slate-500">بانوان: گروه‌های بانوان و مختلط؛ آقایان: گروه‌های آقایان و مختلط. گروه‌های با دسته نامشخص انتخاب نمی‌شوند.</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-[#303137] p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">محدوده انتخاب واحد</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-slate-600 dark:text-slate-300">حداقل واحد
              <input type="number" min={12} max={24} value={minCredits} onChange={event => setMinCredits(Number(event.target.value))} className="w-full rounded-xl border border-slate-200 dark:border-[#383a40] bg-slate-50 dark:bg-[#111214] p-3 text-sm font-bold" />
            </label>
            <label className="space-y-1 text-xs text-slate-600 dark:text-slate-300">حداکثر واحد
              <input type="number" min={12} max={24} value={maxCredits} onChange={event => setMaxCredits(Number(event.target.value))} className="w-full rounded-xl border border-slate-200 dark:border-[#383a40] bg-slate-50 dark:bg-[#111214] p-3 text-sm font-bold" />
            </label>
          </div>
          <p className="text-[11px] text-slate-500">اگر حداقل و حداکثر برابر باشند، فقط سناریوهایی با دقیقاً همان تعداد واحد ساخته می‌شوند.</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-[#303137] p-4 space-y-3">
          <div className="flex items-center gap-2"><LockKeyhole className="w-4 h-4 text-emerald-600" /><h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">تنظیمات اتصال هوش مصنوعی</h2></div>
          {!isElectron ? <p className="text-xs text-amber-700 dark:text-amber-300">در نسخه وب، رتبه‌بندی AI از طریق سرویس امن مشترک Cloudflare انجام می‌شود؛ کلید ارائه‌دهنده داخل مرورگر قرار نمی‌گیرد. تا زمان تنظیم آدرس سرویس، موتور قطعی قوانین فعال است.</p> : <>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">Base URL
              <input dir="ltr" value={baseUrl} onChange={event => setBaseUrl(event.target.value)} placeholder="https://api.example.com/v1" className="mt-1 w-full rounded-xl border border-slate-200 dark:border-[#383a40] bg-slate-50 dark:bg-[#111214] p-2.5 text-xs" />
            </label>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">کلید API
              <input type="password" dir="ltr" value={apiKey} onChange={event => setApiKey(event.target.value)} placeholder={keyConfigured ? 'برای حفظ کلید قبلی خالی بگذار' : 'کلید API را وارد کن'} autoComplete="off" className="mt-1 w-full rounded-xl border border-slate-200 dark:border-[#383a40] bg-slate-50 dark:bg-[#111214] px-3 py-2.5 text-xs text-left placeholder:text-left" />
            </label>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">Model
              <input dir="ltr" value={modelName} onChange={event => setModelName(event.target.value)} placeholder="model-name" className="mt-1 w-full rounded-xl border border-slate-200 dark:border-[#383a40] bg-slate-50 dark:bg-[#111214] p-2.5 text-xs" />
            </label>
            <p className="text-[11px] text-slate-500">هر سرویس سازگار با OpenAI Chat Completions با واردکردن Base URL، کلید API و نام مدل قابل استفاده است. کلید فقط با رمزنگاری امن سیستم‌عامل ذخیره می‌شود؛ Base URL و مدل به‌صورت تنظیمات محلی نگهداری می‌شوند.</p>
            {!secureStorageAvailable && <p className="text-xs text-rose-600">ذخیره‌سازی امن سیستم‌عامل در دسترس نیست؛ کلید ذخیره نخواهد شد.</p>}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={busy || !secureStorageAvailable || !baseUrl.trim() || !modelName.trim()} onClick={saveApiKey} className="rounded-xl bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 px-4 py-2.5 text-xs font-bold disabled:opacity-50"><KeyRound className="w-3.5 h-3.5 inline ml-1" />ذخیره تنظیمات</button>
              <span className="text-[11px] text-slate-500">{keyConfigured ? 'کلید روی این دستگاه ذخیره شده است.' : 'کلیدی ذخیره نشده است.'}</span>
              <button type="button" disabled={busy || !keyConfigured} onClick={testApi} className="text-xs font-bold text-indigo-600 dark:text-emerald-400 disabled:opacity-40">آزمون اتصال</button>
              <button type="button" disabled={busy || !keyConfigured} onClick={removeApiKey} className="text-xs font-bold text-rose-600 disabled:opacity-40"><Trash2 className="w-3 h-3 inline ml-1" />حذف کلید</button>
            </div>
          </>}
        </div>

        {notice && <div className={`rounded-xl border p-3 flex items-start gap-2 text-xs leading-6 ${notice.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700 dark:bg-rose-950/20 dark:text-rose-300' : notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-300' : 'border-sky-200 bg-sky-50 text-sky-700 dark:bg-sky-950/20 dark:text-sky-300'}`}>
          {notice.type === 'error' ? <AlertCircle className="w-4 h-4 mt-1 shrink-0" /> : <CheckCircle2 className="w-4 h-4 mt-1 shrink-0" />}{notice.message}
        </div>}

        <button type="button" disabled={busy || !canGenerate} onClick={generate} className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-[#00B87C] dark:hover:bg-[#00d18d] disabled:opacity-40 text-white dark:text-black py-3.5 text-sm font-black transition-colors">
          {busy ? <><Loader2 className="w-4 h-4 inline ml-2 animate-spin" />در حال پردازش…</> : <><Sparkles className="w-4 h-4 inline ml-2" />تولید سناریوهای هوشمند</>}
        </button>
        <p className="text-[11px] text-slate-500 leading-5">گزارش‌های HTML فقط روی دستگاه خودت ذخیره و پردازش می‌شوند. نام، شماره دانشجویی، تصویر، نمرات و سوابق خام به مدل ارسال نمی‌شوند؛ فقط مشخصات دروسِ سناریوهای معتبر برای رتبه‌بندی ارسال می‌شود. مدل فقط برای مرتب‌سازی سناریوهای معتبر استفاده می‌شود؛ قوانین آموزشی توسط کد برنامه اعمال می‌شوند.</p>
      </div>

      {scenarios.length > 0 && <div className="rounded-3xl border border-slate-200 dark:border-[#2a2b30] bg-white dark:bg-[#18191d] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div><h2 className="text-base font-black text-slate-900 dark:text-slate-100">سناریوهای پیشنهادی ({toPersianDigits(scenarios.length)})</h2><p className="text-[11px] text-slate-500 mt-1">هر سناریو از نظر قوانین آموزشی و تداخل زمانی اعتبارسنجی شده است.</p></div>
          <button type="button" onClick={appendScenarios} className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-bold">افزودن همه به فهرست سناریوها</button>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          {scenarios.map((scenario, index) => <article key={index} className="rounded-2xl border border-slate-200 dark:border-[#303137] p-4 space-y-3">
            <div className="flex items-center justify-between"><strong className="text-sm">سناریوی {toPersianDigits(index + 1)}</strong><span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">{toPersianDigits(scenario.totalCredits)} واحد</span></div>
            <div className="space-y-1.5">{scenario.courses.map(course => <div key={course.id} className="flex items-center justify-between gap-2 text-xs"><span className="truncate">{course.name}</span><span className="text-slate-500 shrink-0">{toPersianDigits(course.credits)} واحد</span></div>)}</div>
            <div className="text-[10px] text-slate-500">{scenario.source === 'ai-ranked' ? 'رتبه‌بندی‌شده با هوش مصنوعی' : 'تولیدشده با موتور قطعی قوانین'}</div>
          </article>)}
        </div>
      </div>}
    </section>
  );
};
