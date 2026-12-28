import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Pause,
  Play,
  RotateCcw,
  Square,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProgressRing } from '../ProgressRing';
import { useLifeOS } from '../../context/LifeOSContext';
import { apiPost } from '../../lib/api';
import { formatDateReadable, getGreeting, getTodayKey, isOverdue, minutesToDuration } from '../../lib/date';
import { isDistractingCategory, isProductiveCategory } from '../../lib/metrics';

interface BriefingResult {
  headline: string;
  message: string;
  nextAction: string;
  watchOut: string;
}

export const CommandCentre: React.FC = () => {
  const {
    profile,
    tasks,
    todaySchedule,
    studySessions,
    screenLogs,
    accountability,
    setActiveSection,
    logStudySession,
    buildLiveContextSummary,
    showToast,
  } = useLifeOS();

  const [briefing, setBriefing] = useState<BriefingResult | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);

  // Live focus timer state
  const defaultSessionMin = profile?.sessionLengthMinutes ?? 60;
  const [timerMode, setTimerMode] = useState<'focus' | 'recovery'>('focus');
  const [timerMinutes, setTimerMinutes] = useState(defaultSessionMin);
  const [secondsLeft, setSecondsLeft] = useState(defaultSessionMin * 60);
  const [running, setRunning] = useState(false);
  const [sessionLabel, setSessionLabel] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) {
      const targetMin = timerMode === 'recovery' ? 25 : profile?.sessionLengthMinutes ?? 60;
      setTimerMinutes(targetMin);
      setSecondsLeft(targetMin * 60);
    }
  }, [timerMode, profile?.sessionLengthMinutes, running]);

  useEffect(() => {
    if (!running) {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
      return;
    }
    intervalRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(intervalRef.current!);
          setRunning(false);
          const mins = timerMode === 'recovery' ? 25 : timerMinutes;
          void logStudySession({
            label: sessionLabel.trim() || (timerMode === 'recovery' ? 'Recovery Sprint' : 'Focus Session'),
            type: timerMode,
            durationMinutes: mins,
            taskId: selectedTaskId || undefined,
            date: getTodayKey(),
            hourOfDay: new Date().getHours(),
          }).then(() => {
            showToast(`Logged ${mins}m ${timerMode === 'recovery' ? 'recovery sprint' : 'focus session'}.`, 'success');
            setSessionLabel('');
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [running, timerMode, timerMinutes, sessionLabel, selectedTaskId, logStudySession, showToast]);

  const handleSavePartial = async () => {
    const elapsedSec = timerMinutes * 60 - secondsLeft;
    const elapsedMin = Math.floor(elapsedSec / 60);
    setRunning(false);
    if (elapsedMin >= 1) {
      await logStudySession({
        label: sessionLabel.trim() || (timerMode === 'recovery' ? 'Recovery Sprint' : 'Focus Session'),
        type: timerMode,
        durationMinutes: elapsedMin,
        taskId: selectedTaskId || undefined,
        date: getTodayKey(),
        hourOfDay: new Date().getHours(),
      });
      showToast(`Saved ${elapsedMin}m focused session.`, 'success');
      setSessionLabel('');
    }
    setSecondsLeft(timerMinutes * 60);
  };

  const generateBriefing = async (kind: 'Morning Briefing' | 'Mid-day Check' | 'Evening Review') => {
    setBriefingLoading(true);
    try {
      const res = await apiPost<BriefingResult>('/api/mentor/briefing', {
        strictness: profile?.strictness || 'Strict',
        contextSummary: buildLiveContextSummary(),
        kind,
      });
      setBriefing(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not generate briefing.', 'error');
    } finally {
      setBriefingLoading(false);
    }
  };

  const targetStudyMin = profile?.dailyStudyTargetMinutes ?? 180;
  const studyPct = Math.min(100, Math.round((accountability.todayStudyMinutes / targetStudyMin) * 100));
  const upcomingTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== 'Completed')
        .slice(0, 5),
    [tasks]
  );

  // Study vs distraction 7-day chart strictly from real DB records
  const balanceChartData = useMemo(() => {
    const days: Array<{ day: string; date: string; Study: number; Productive: number; Distraction: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date();
      dt.setDate(dt.getDate() - i);
      const key = getTodayKey(dt);
      const label = dt.toLocaleDateString('en-US', { weekday: 'short' });
      const study = studySessions
        .filter((s) => s.date === key)
        .reduce((a, b) => a + b.durationMinutes, 0);
      const prod = screenLogs
        .filter((l) => l.date === key && isProductiveCategory(l.category))
        .reduce((a, b) => a + b.minutes, 0);
      const dist = screenLogs
        .filter((l) => l.date === key && isDistractingCategory(l.category))
        .reduce((a, b) => a + b.minutes, 0);
      days.push({ day: label, date: key, Study: study, Productive: prod, Distraction: dist });
    }
    return days;
  }, [studySessions, screenLogs]);

  const hasChartData = balanceChartData.some((d) => d.Study > 0 || d.Productive > 0 || d.Distraction > 0);
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const todayBlockCount = todaySchedule?.blocks?.length ?? 0;

  return (
    <div className="space-y-8 animate-settle">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#9CA4BA]">
            {formatDateReadable(getTodayKey())}
            <span className="mx-2 text-[#525B72]">·</span>
            <span>{profile?.strictness || 'Strict'} mode</span>
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#F1F3F9]">
            {getGreeting()}, {profile?.displayName || 'there'}.
          </h1>
        </div>
        <button
          onClick={() => setActiveSection('schedule')}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-400 whitespace-nowrap shrink-0 sm:self-auto"
        >
          <CalendarClock className="h-3.5 w-3.5" />
          {todayBlockCount > 0 ? 'Open Today’s Schedule' : 'Generate Today’s Schedule'}
        </button>
      </div>

      {/* Top Metrics Row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
        {/* Study Progress Ring */}
        <div className="flex items-center gap-5 rounded-2xl border border-[#232838] bg-[#12151E] p-6 lg:col-span-4">
          <ProgressRing
            value={studyPct}
            color="#6366F1"
            label={`${studyPct}%`}
            sublabel="target"
          />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#F1F3F9]">Focused Study</h2>
            <p className="mt-1 font-mono text-lg tabular-nums text-[#F1F3F9]">
              {minutesToDuration(accountability.todayStudyMinutes)}{' '}
              <span className="text-xs text-[#6E7790]">/ {minutesToDuration(targetStudyMin)}</span>
            </p>
            <p className="mt-1 text-xs text-[#9CA4BA]">
              Target: {Math.round((targetStudyMin / (profile?.sessionLengthMinutes || 60)) * 10) / 10} ×{' '}
              {profile?.sessionLengthMinutes || 60}m sessions
            </p>
          </div>
        </div>

        {/* Accountability Index Ring */}
        <div className="flex items-center gap-5 rounded-2xl border border-[#232838] bg-[#12151E] p-6 lg:col-span-4">
          <ProgressRing
            value={accountability.hasData ? accountability.overall : 0}
            color={
              !accountability.hasData
                ? '#353C54'
                : accountability.overall >= 75
                  ? '#10B981'
                  : accountability.overall >= 45
                    ? '#F59E0B'
                    : '#EF4444'
            }
            label={accountability.hasData ? `${accountability.overall}` : '—'}
            sublabel="habit index"
          />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#F1F3F9]">Accountability Index</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#9CA4BA]">
              {accountability.hasData
                ? `Evidence verified: ${accountability.verifiedEvidenceCount} · Recovery: ${accountability.recoveryRate}%`
                : 'Log your first task or focus session to calculate your habit metric.'}
            </p>
            <button
              onClick={() => setActiveSection('analytics')}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              View breakdown <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Screen Balance Summary */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#232838] bg-[#12151E] p-6 lg:col-span-4">
          <div>
            <h2 className="text-sm font-semibold text-[#F1F3F9]">Today’s Screen Balance</h2>
            <div className="mt-3 flex items-baseline justify-between">
              <div>
                <span className="font-mono text-2xl font-semibold tabular-nums text-[#F1F3F9]">
                  {minutesToDuration(accountability.todayProductiveScreenMinutes)}
                </span>
                <span className="ml-2 text-xs text-emerald-400">Productive</span>
              </div>
              <div className="text-right">
                <span className="font-mono text-2xl font-semibold tabular-nums text-[#F1F3F9]">
                  {minutesToDuration(accountability.todayDistractionScreenMinutes)}
                </span>
                <span
                  className={`ml-2 text-xs ${
                    accountability.todayDistractionScreenMinutes >
                    (profile?.distractionLimitMinutes ?? 60)
                      ? 'text-red-400'
                      : 'text-amber-400'
                  }`}
                >
                  Distracting
                </span>
              </div>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[#232838] pt-3 text-xs text-[#6E7790]">
            <span>Limit: {profile?.distractionLimitMinutes ?? 60}m / day</span>
            <button
              onClick={() => setActiveSection('screentime')}
              className="font-medium text-indigo-400 hover:text-indigo-300"
            >
              Log time
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Live Focus Timer & Proactive AI Check-in */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Live Focus Timer */}
        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#F1F3F9]">Live Focus Timer</h2>
            <div className="flex items-center gap-1 rounded-lg bg-[#0B0D12] p-0.5">
              <button
                onClick={() => setTimerMode('focus')}
                disabled={running}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  timerMode === 'focus' ? 'bg-[#181C28] text-[#F1F3F9]' : 'text-[#6E7790]'
                }`}
              >
                {profile?.sessionLengthMinutes ?? 60}m Focus
              </button>
              <button
                onClick={() => setTimerMode('recovery')}
                disabled={running}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  timerMode === 'recovery' ? 'bg-[#181C28] text-amber-300' : 'text-[#6E7790]'
                }`}
              >
                25m Recovery
              </button>
            </div>
          </div>

          <div className="my-6 text-center">
            <div className="font-mono text-5xl font-semibold tabular-nums tracking-tight text-[#F1F3F9]">
              {mm}:{ss}
            </div>
            <p className="mt-2 text-xs text-[#6E7790]">
              {timerMode === 'recovery'
                ? 'Safe, reversible sprint to regain momentum.'
                : 'Deep focused session logged automatically on finish.'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              value={sessionLabel}
              onChange={(e) => setSessionLabel(e.target.value)}
              placeholder="Session focus label..."
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9] placeholder-[#525B72]"
            />
            <select
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9]"
            >
              <option value="">No linked task</option>
              {tasks
                .filter((t) => t.status !== 'Completed')
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
            </select>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={() => setRunning((r) => !r)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-500 py-2.5 text-xs font-medium text-white transition-colors hover:bg-indigo-400"
            >
              {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {running ? 'Pause' : 'Start Timer'}
            </button>
            <button
              onClick={() => void handleSavePartial()}
              title="Stop & log elapsed minutes"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#232838] bg-[#181C28] px-3 py-2.5 text-xs text-[#F1F3F9] hover:border-[#353C54]"
            >
              <Square className="h-3.5 w-3.5" />
              Log
            </button>
            <button
              onClick={() => {
                setRunning(false);
                setSecondsLeft(timerMinutes * 60);
              }}
              title="Reset timer"
              className="inline-flex items-center justify-center rounded-lg border border-[#232838] bg-[#181C28] p-2.5 text-[#9CA4BA] hover:text-[#F1F3F9]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Proactive AI Check-in Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#232838] bg-[#12151E] p-6 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F1F3F9]">Proactive Mentor Briefing</h2>
              <div className="flex flex-wrap gap-1.5">
                {(['Morning Briefing', 'Mid-day Check', 'Evening Review'] as const).map((kind) => (
                  <button
                    key={kind}
                    onClick={() => void generateBriefing(kind)}
                    disabled={briefingLoading}
                    className="whitespace-nowrap shrink-0 rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-1.5 text-[11px] font-medium text-[#9CA4BA] transition-colors hover:border-indigo-500/50 hover:text-[#F1F3F9] disabled:opacity-50"
                  >
                    {kind}
                  </button>
                ))}
              </div>
            </div>

            {briefingLoading ? (
              <div className="mt-6 space-y-3">
                <div className="h-5 w-2/3 animate-pulse rounded bg-[#181C28]" />
                <div className="h-4 w-full animate-pulse rounded bg-[#181C28]" />
                <div className="h-4 w-5/6 animate-pulse rounded bg-[#181C28]" />
              </div>
            ) : briefing ? (
              <div className="mt-5 space-y-4">
                <h3 className="font-display text-xl font-semibold text-[#F1F3F9]">
                  {briefing.headline}
                </h3>
                <p className="text-sm leading-relaxed text-[#9CA4BA]">{briefing.message}</p>
                <div className="grid grid-cols-1 gap-3 border-t border-[#232838] pt-4 sm:grid-cols-2">
                  <div>
                    <span className="text-[11px] font-medium text-indigo-400">Next immediate step</span>
                    <p className="mt-1 text-xs leading-relaxed text-[#F1F3F9]">{briefing.nextAction}</p>
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-amber-400">Watch out for</span>
                    <p className="mt-1 text-xs leading-relaxed text-[#9CA4BA]">{briefing.watchOut}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-6 rounded-xl border border-dashed border-[#232838] bg-[#0B0D12] p-5">
                <p className="text-sm text-[#9CA4BA]">
                  Request a live briefing grounded strictly in your profile, open deadlines, today’s schedule, and logged screen time.
                </p>
                <button
                  onClick={() => void generateBriefing('Morning Briefing')}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#181C28] px-4 py-2 text-xs font-medium text-[#F1F3F9] transition-colors hover:bg-[#232838]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                  Generate Briefing
                </button>
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-[#232838] pt-3 text-xs text-[#6E7790]">
            <span>
              Check-ins: {profile?.morningCheckIn || '08:00'} / {profile?.eveningCheckIn || '21:30'}
            </span>
            <button
              onClick={() => setActiveSection('mentor')}
              className="font-medium text-indigo-400 hover:text-indigo-300"
            >
              Open Mentor Chat
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Split: Deadlines Strip & Study-vs-Distraction Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Upcoming / Overdue Deadlines */}
        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F1F3F9]">Upcoming Deadlines</h2>
            <button
              onClick={() => setActiveSection('tasks')}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              All tasks
            </button>
          </div>
          {upcomingTasks.length === 0 ? (
            <div className="mt-6 text-center">
              <p className="text-xs text-[#9CA4BA]">No open tasks yet.</p>
              <button
                onClick={() => setActiveSection('tasks')}
                className="mt-3 rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-1.5 text-xs font-medium text-[#F1F3F9] hover:border-indigo-500/60"
              >
                Add first task
              </button>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[#232838]">
              {upcomingTasks.map((task) => {
                const overdue = isOverdue(task.dueDate, task.status);
                return (
                  <li key={task.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#F1F3F9]">{task.title}</p>
                      <p className="mt-0.5 text-xs text-[#6E7790]">
                        {task.category}
                        <span className="mx-1.5">·</span>
                        {task.priority}
                        <span className="mx-1.5">·</span>
                        <span className="font-mono tabular-nums">{minutesToDuration(task.estimatedMinutes)}</span>
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-xs tabular-nums ${
                        overdue ? 'text-red-400' : 'text-[#9CA4BA]'
                      }`}
                    >
                      {overdue ? 'Overdue' : task.dueDate || 'No date'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* 7-day Study vs Distraction Chart */}
        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F1F3F9]">7-Day Study vs Distraction (min)</h2>
            <span className="text-xs text-[#6E7790]">Recorded entries only</span>
          </div>
          {!hasChartData ? (
            <div className="flex h-52 flex-col items-center justify-center text-center">
              <p className="text-xs text-[#9CA4BA]">
                Start a focus timer or log screen time to populate your 7-day balance chart.
              </p>
            </div>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={balanceChartData} barGap={4}>
                  <CartesianGrid stroke="#232838" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: '#9CA4BA', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#6E7790', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D1017',
                      border: '1px solid #232838',
                      borderRadius: '10px',
                      color: '#F1F3F9',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="Study" fill="#6366F1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Productive" fill="#10B981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Distraction" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
