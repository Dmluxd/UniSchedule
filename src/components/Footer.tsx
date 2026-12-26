import React from 'react';
import { Mail, Github, Send, Star, Code2, Sparkles, MessageCircle, Coffee, Heart } from 'lucide-react';
import { LATEST_ANNOUNCEMENT } from '../data/announcementData';
import { CREATOR_INFO } from '../config/creator';

interface FooterProps {
  onOpenAnnouncement?: () => void;
  onOpenDonation?: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenAnnouncement, onOpenDonation }) => {
  return (
    <footer className="mt-12 mb-6 w-full print:hidden" dir="rtl">
      <div className="bg-slate-100/60 dark:bg-[#131416]/60 border border-slate-200 dark:border-[#2a2b30] rounded-3xl p-6 md:p-8 flex flex-col items-center justify-center text-center space-y-6 transition-colors duration-200">
        
        {/* Upstream project credit */}
        <div className="w-full max-w-2xl bg-gradient-to-r from-slate-500/10 via-indigo-500/10 to-sky-500/10 dark:from-slate-900/60 dark:via-indigo-950/50 dark:to-sky-950/50 border border-slate-200 dark:border-slate-700/60 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-right">
            <div className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-slate-100">قدردانی از سازنده پروژه پایه</div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              این نسخه توسعه‌یافته بر پایه پروژه ارزشمند UniSchedule ساخته شده است. از Ali Mohamadi بابت انتشار و توسعه نسخه اصلی صمیمانه سپاسگزاریم.
            </p>
          </div>
          <a
            href={CREATOR_INFO.upstreamRepositoryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto px-5 py-2.5 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Github className="w-4 h-4" />
            <span>مخزن سازنده اصلی</span>
          </a>
        </div>

        {/* Donation Callout Card */}
        {onOpenDonation && (
          <div className="w-full max-w-2xl bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-rose-500/20 dark:from-amber-950/50 dark:via-orange-950/40 dark:to-rose-950/40 animate-gradient border border-amber-300/80 dark:border-amber-700/60 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3.5 text-right">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-md">
                <Coffee className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-slate-100">
                    حمایت از توسعه UniSchedule
                  </span>
                  <span className="text-[10px] bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 font-black px-2 py-0.5 rounded-full flex items-center gap-1">
                    <Heart className="w-2.5 h-2.5 fill-current text-rose-500" />
                    <span>دونیت</span>
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  یونی‌اسکجول همواره رایگان و بدون تبلیغات است. با یه فنجون قهوه به تداوم و توسعه پروژه کمک کنید.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenDonation}
              className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl text-xs font-black transition-all shadow-xs flex items-center justify-center gap-2 whitespace-nowrap active:scale-95 cursor-pointer"
            >
              <Coffee className="w-4 h-4" />
              <span>یه قهوه مهمونم کن ☕</span>
            </button>
          </div>
        )}

        {/* Contact info and message */}
        <div className="space-y-3 max-w-2xl mx-auto">
          <div className="flex items-center justify-center gap-2 text-indigo-600 dark:text-emerald-400 mb-2">
            <Code2 className="w-6 h-6" />
          </div>
          <p className="text-sm md:text-base text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
            من، {CREATOR_INFO.displayName}، برای بهبود مستمر این ابزار صمیمانه پذیرای نظرات، پیشنهادات و گزارش مشکلات شما هستم.
            <br className="hidden md:block" />
            اگر این پروژه برایتان مفید واقع شد، با دادن ستاره در گیت‌هاب (<Star className="inline w-4 h-4 text-amber-500 fill-amber-500 mx-1 mb-1" />) از آن حمایت کنید.
          </p>
        </div>

        {/* Links & Actions */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5 w-full">
          
          {/* Donation Action Button */}
          {onOpenDonation && (
            <button
              type="button"
              onClick={onOpenDonation}
              className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 rounded-xl text-xs sm:text-sm font-bold transition-all hover:shadow-xs cursor-pointer"
            >
              <Coffee className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>یه قهوه مهمونم کن ☕</span>
            </button>
          )}

          {/* Changelog / Release Notes Button */}
          {onOpenAnnouncement && (
            <button
              type="button"
              onClick={onOpenAnnouncement}
              className="flex items-center gap-2 px-4 py-2.5 bg-indigo-50 dark:bg-emerald-950/40 border border-indigo-200 dark:border-emerald-800/50 hover:bg-indigo-100 dark:hover:bg-emerald-900/50 text-indigo-700 dark:text-emerald-300 rounded-xl text-xs sm:text-sm font-bold transition-all hover:shadow-xs cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>تغییرات آخرین نسخه ({LATEST_ANNOUNCEMENT.version})</span>
            </button>
          )}

          <a
            href={`mailto:${CREATOR_INFO.contactEmail}`}
            className="flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#1c1d21] border border-slate-200 dark:border-[#2a2b30] hover:border-indigo-300 dark:hover:border-emerald-600 text-slate-700 dark:text-slate-300 rounded-xl text-xs sm:text-sm font-bold transition-all hover:shadow-xs"
          >
            <Mail className="w-4 h-4 text-rose-500" />
            <span dir="ltr">{CREATOR_INFO.contactEmail}</span>
          </a>
          
          <a
            href={CREATOR_INFO.telegramContactUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#1c1d21] border border-slate-200 dark:border-[#2a2b30] hover:border-indigo-300 dark:hover:border-emerald-600 text-slate-700 dark:text-slate-300 rounded-xl text-xs sm:text-sm font-bold transition-all hover:shadow-xs"
          >
            <MessageCircle className="w-4 h-4 text-blue-500" />
            <span dir="ltr">ارتباط مستقیم ({CREATOR_INFO.telegramContactHandle})</span>
          </a>

          <a
            href={CREATOR_INFO.githubProfileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#1c1d21] border border-slate-200 dark:border-[#2a2b30] hover:border-indigo-300 dark:hover:border-emerald-600 text-slate-700 dark:text-slate-300 rounded-xl text-xs sm:text-sm font-bold transition-all hover:shadow-xs"
          >
            <Github className="w-4 h-4 text-slate-800 dark:text-slate-200" />
            <span>{CREATOR_INFO.githubProfileLabel}</span>
          </a>

          <a
            href={CREATOR_INFO.githubRepositoryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#1c1d21] border border-slate-200 dark:border-[#2a2b30] hover:border-indigo-300 dark:hover:border-emerald-600 text-slate-700 dark:text-slate-300 rounded-xl text-xs sm:text-sm font-bold transition-all hover:shadow-xs"
          >
            <Star className="w-4 h-4 text-amber-500" />
            <span dir="ltr">UniSchedule Repository</span>
          </a>
        </div>

      </div>
    </footer>
  );
};
