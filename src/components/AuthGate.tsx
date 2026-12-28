import React, { useState } from 'react';
import { CalendarClock, CheckCircle2, LineChart, MessageSquareText, ShieldCheck } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { PWAInstallButton } from './PWAInstallButton';

export const AuthGate: React.FC = () => {
  const { signInGoogle } = useLifeOS();
  const [signingIn, setSigningIn] = useState(false);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-[#0B0D12] text-[#F1F3F9]">
      {/* Subtle architectural grid backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.035]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #9CA4BA 1px, transparent 1px), linear-gradient(to bottom, #9CA4BA 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <header className="relative z-10 flex items-center justify-between gap-8 border-b border-[#232838] px-6 py-4 md:px-10">
        <span className="font-display text-lg font-bold tracking-tight text-[#F1F3F9] whitespace-nowrap shrink-0">
          LIFEOS
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton compact />
          <button
            onClick={() => void handleSignIn()}
            disabled={signingIn}
            className="whitespace-nowrap shrink-0 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-400 disabled:opacity-60"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-12 px-6 py-12 md:px-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="text-xs font-medium text-indigo-400">
            Personal accountability · Adaptive mentorship · Evidence-gated progress
          </p>
          <h1 className="mt-4 max-w-2xl font-display text-4xl font-semibold leading-[1.08] tracking-tight text-[#F1F3F9] sm:text-5xl lg:text-6xl">
            Stop collecting plans. Execute with proof.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#9CA4BA]">
            LIFEOS is a proactive AI mentor, autonomous daily schedule strategist, tutor, and
            behavioural analyst. It respects your real sleep and classes, demands evidence before
            marking tasks complete, and calls out repeated procrastination without shame.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              onClick={() => void handleSignIn()}
              disabled={signingIn}
              className="inline-flex h-11 items-center gap-3 rounded-lg bg-[#F1F3F9] px-5 text-sm font-medium text-[#0B0D12] transition-colors hover:bg-white disabled:opacity-60"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              {signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}
            </button>
            <span className="text-xs text-[#6E7790]">
              Private per-user cloud workspace · Zero pre-filled sample data
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-6 lg:col-span-5">
          <p className="text-xs font-medium text-[#9CA4BA]">Inside your workspace</p>
          <div className="mt-5 divide-y divide-[#232838]">
            <div className="flex items-start gap-3 pb-4">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
              <div>
                <h2 className="text-sm font-medium text-[#F1F3F9]">Autonomous Daily Schedule</h2>
                <p className="mt-1 text-xs leading-relaxed text-[#9CA4BA]">
                  Generates realistic time blocks around classes, meals, and protected sleep with reasoning for every slot.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 py-4">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <h2 className="text-sm font-medium text-[#F1F3F9]">Evidence-Gated Tasks</h2>
                <p className="mt-1 text-xs leading-relaxed text-[#9CA4BA]">
                  Submit screenshots, code snippets, or summary reflections audited in the background by your AI mentor.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 py-4">
              <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
              <div>
                <h2 className="text-sm font-medium text-[#F1F3F9]">Context-Aware Mentor & Tutor</h2>
                <p className="mt-1 text-xs leading-relaxed text-[#9CA4BA]">
                  Six teaching modes from fundamentals to viva prep, plus direct accountability check-ins grounded in your logs.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 pt-4">
              <LineChart className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <h2 className="text-sm font-medium text-[#F1F3F9]">Behavioural Analytics</h2>
                <p className="mt-1 text-xs leading-relaxed text-[#9CA4BA]">
                  Tracks missed-block patterns, recovery rate, and focus consistency strictly from recorded data.
                </p>
              </div>
            </div>
          </div>
          <div className="mt-5 flex items-center gap-2 border-t border-[#232838] pt-4 text-xs text-[#6E7790]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
            <span>Safe, reversible recovery sprints. Never punitive or covert.</span>
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-[#232838] px-6 py-4 text-xs text-[#6E7790] md:px-10">
        LIFEOS — Every record stays isolated to your authenticated Google account.
      </footer>
    </div>
  );
};
