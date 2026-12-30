import React, {useState} from 'react';
import {ArrowRight, FileSearch, Languages, ShieldCheck, Sparkles} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {IndiaFlagAccent, LogoMark} from '../layout/Logo';

const MASCOT_SRC = '/src/assets/images/purple_ai_mascot_1798563495860.jpg';

export const OnboardingScreen: React.FC = () => {
  const {t, language, setLanguage, completeOnboarding} = useApp();
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-gradient-to-b from-[#F8F6FF] via-white to-[#F8F6FF] dark:from-[#0E0B1A] dark:via-[#141026] dark:to-[#0E0B1A] text-[#17132B] dark:text-[#F5F3FF] flex flex-col">
      {/* Compact Top Header */}
      <header className="w-full max-w-5xl mx-auto px-5 pt-5 pb-2 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <LogoMark size={34} />
          <span className="text-lg font-extrabold tracking-tight text-[#17132B] dark:text-white whitespace-nowrap">
            PDFSmart <span className="text-[#5B3DF5] dark:text-[#A78BFA]">India</span>
          </span>
          <IndiaFlagAccent />
        </div>

        <div
          role="group"
          aria-label={t.settings.language}
          className="inline-flex items-center p-1 rounded-full bg-[#EFEAFF] dark:bg-[#1B1636] border border-[#E4DCFF] dark:border-[#2C2552]"
        >
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`min-h-[34px] px-3 rounded-full text-xs font-bold transition whitespace-nowrap ${
              language === 'en' ? 'bg-[#5B3DF5] text-white shadow-sm' : 'text-[#544B7A] dark:text-[#C4B5FD]'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLanguage('hi')}
            className={`min-h-[34px] px-3 rounded-full text-xs font-bold transition whitespace-nowrap ${
              language === 'hi' ? 'bg-[#5B3DF5] text-white shadow-sm' : 'text-[#544B7A] dark:text-[#C4B5FD]'
            }`}
          >
            हिन्दी
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-5 py-6 flex flex-col lg:grid lg:grid-cols-12 lg:items-center gap-7 lg:gap-12">
        {/* Visual Stage */}
        <div className="lg:col-span-6 flex justify-center">
          <div className="relative w-full max-w-[320px] sm:max-w-[380px] aspect-square rounded-[32px] bg-gradient-to-br from-[#EFEAFF] via-white to-[#E6DEFF] dark:from-[#1E183D] dark:via-[#1B1636] dark:to-[#241C4C] border border-[#DFD5FF] dark:border-[#342B63] shadow-lavender-lg overflow-hidden flex items-center justify-center p-4">
            {!imgFailed ? (
              <img
                src={MASCOT_SRC}
                alt="PDFSmart India AI Assistant"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover rounded-[24px]"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 rounded-[24px] bg-[#5B3DF5] text-white gap-4">
                <FileSearch className="w-16 h-16" />
                <span className="text-base font-bold">PDFSmart AI Workspace</span>
              </div>
            )}
          </div>
        </div>

        {/* Copy & Highlights */}
        <div className="lg:col-span-6 flex flex-col space-y-5">
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-[#5B3DF5] dark:text-[#A78BFA] tracking-wide">
              {t.onboarding.kicker}
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#17132B] dark:text-white leading-[1.15] text-balance">
              {t.onboarding.title}
            </h1>
            <p className="text-base text-[#544B7A] dark:text-[#C4B5FD] leading-relaxed">{t.onboarding.subtitle}</p>
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] p-4 flex items-start gap-3.5 shadow-lavender">
              <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] dark:bg-[#0B2E24] text-[#10B981] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#17132B] dark:text-white">{t.onboarding.feature1Title}</h2>
                <p className="mt-0.5 text-sm text-[#6B638C] dark:text-[#A69DC9]">{t.onboarding.feature1Desc}</p>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] p-4 flex items-start gap-3.5 shadow-lavender">
              <div className="w-10 h-10 rounded-xl bg-[#EFEAFF] dark:bg-[#28204F] text-[#5B3DF5] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#17132B] dark:text-white">{t.onboarding.feature2Title}</h2>
                <p className="mt-0.5 text-sm text-[#6B638C] dark:text-[#A69DC9]">{t.onboarding.feature2Desc}</p>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#1B1636] border border-[#EDE8FF] dark:border-[#2C2552] p-4 flex items-start gap-3.5 shadow-lavender">
              <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] dark:bg-[#2D1B4E] text-[#7C3AED] dark:text-[#C084FC] flex items-center justify-center shrink-0">
                <Languages className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#17132B] dark:text-white">{t.onboarding.feature3Title}</h2>
                <p className="mt-0.5 text-sm text-[#6B638C] dark:text-[#A69DC9]">{t.onboarding.feature3Desc}</p>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={completeOnboarding}
              className="w-full min-h-[54px] px-6 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-base font-bold shadow-lg shadow-[#5B3DF5]/30 active:scale-[0.99] transition flex items-center justify-center gap-2.5"
            >
              <span>{t.onboarding.getStarted}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
