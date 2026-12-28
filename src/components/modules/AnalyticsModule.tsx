import React, { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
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
import { getTodayKey } from '../../lib/date';

export const AnalyticsModule: React.FC = () => {
  const {
    profile,
    tasks,
    studySessions,
    screenLogs,
    behaviourEvents,
    weeklyReports,
    accountability,
    saveWeeklyReport,
    showToast,
  } = useLifeOS();

  const [generating, setGenerating] = useState(false);

  const hourChartData = useMemo(() => {
    const buckets = new Map<number, number>();
    studySessions.forEach((s) => {
      if (typeof s.hourOfDay === 'number') {
        buckets.set(s.hourOfDay, (buckets.get(s.hourOfDay) || 0) + s.durationMinutes);
      }
    });
    return Array.from(buckets.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([h, minutes]) => ({
        hour: `${String(h).padStart(2, '0')}:00`,
        Minutes: minutes,
      }));
  }, [studySessions]);

  const missReasonsData = useMemo(() => {
    const map = new Map<string, number>();
    behaviourEvents
      .filter((e) => e.eventType === 'missed_block')
      .forEach((e) => {
        const key = e.classification || 'Unclassified';
        map.set(key, (map.get(key) || 0) + 1);
      });
    return Array.from(map.entries()).map(([Reason, Count]) => ({ Reason, Count }));
  }, [behaviourEvents]);

  const handleGenerateWeeklyReport = async () => {
    setGenerating(true);
    try {
      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - 6);
      const weekRange = `${getTodayKey(start)} to ${getTodayKey(end)}`;

      const metricsJson = JSON.stringify({
        accountability,
        totalTasks: tasks.length,
        completedTasks: tasks.filter((t) => t.status === 'Completed').length,
        verifiedEvidence: tasks.filter((t) => t.evidence?.aiVerdict === 'Verified').length,
        weakOrNeedsWorkEvidence: tasks.filter(
          (t) => t.evidence?.aiVerdict === 'Weak Evidence' || t.evidence?.aiVerdict === 'Needs Improvement'
        ).length,
        studySessionsLogged: studySessions.length,
        totalStudyMinutes: studySessions.reduce((a, s) => a + s.durationMinutes, 0),
        screenLogsCount: screenLogs.length,
        missedBlockEvents: behaviourEvents.filter((e) => e.eventType === 'missed_block').map((e) => ({
          date: e.date,
          title: e.title,
          classification: e.classification,
        })),
        recoveriesCompleted: behaviourEvents.filter((e) => e.eventType === 'recovery_completed').length,
      });

      const res = await apiPost<{
        headline: string;
        summary: string;
        wins: string[];
        gaps: string[];
        nextWeekFocus: string[];
      }>('/api/analytics/weekly-report', {
        strictness: profile?.strictness || 'Strict',
        weekRange,
        accountabilityScore: accountability.overall,
        metricsJson,
      });

      await saveWeeklyReport({
        weekRange,
        headline: res.headline,
        summary: res.summary,
        wins: res.wins?.slice(0, 8) || [],
        gaps: res.gaps?.slice(0, 8) || [],
        nextWeekFocus: res.nextWeekFocus?.slice(0, 8) || [],
        accountabilityScore: accountability.overall,
      });

      showToast('AI Weekly Behaviour Review generated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate review.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const latestReport = weeklyReports[0] || null;

  const breakdownItems = [
    { label: 'Tasks Completed', val: accountability.tasksCompleted },
    { label: 'Deadlines Respected', val: accountability.deadlinesRespected },
    { label: 'Daily Study Target', val: accountability.studyTarget },
    { label: 'Focus Consistency (7d)', val: accountability.focusConsistency },
    { label: 'Recovery Rate', val: accountability.recoveryRate },
  ];

  return (
    <div className="space-y-6 animate-settle">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#9CA4BA]">
            Habit metric only — never a measure of personal worth
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#F1F3F9]">
            Behavioural Analytics
          </h1>
        </div>
        <button
          onClick={() => void handleGenerateWeeklyReport()}
          disabled={generating}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-60 sm:self-auto"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {generating ? 'Reviewing Logs...' : 'Generate Weekly Behaviour Review'}
        </button>
      </div>

      {/* Accountability Score Breakdown */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#232838] bg-[#12151E] p-6 lg:grid-cols-12">
        <div className="flex items-center gap-5 lg:col-span-4">
          <ProgressRing
            size={128}
            stroke={10}
            value={accountability.hasData ? accountability.overall : 0}
            color="#6366F1"
            label={accountability.hasData ? `${accountability.overall}` : '—'}
            sublabel="out of 100"
          />
          <div>
            <h2 className="font-display text-base font-semibold text-[#F1F3F9]">
              Habit Accountability Index
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#9CA4BA]">
              Calculated live from your tasks, deadlines, focus sessions, and recoveries.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-8 lg:grid-cols-5">
          {breakdownItems.map((item) => (
            <div key={item.label} className="rounded-xl border border-[#232838] bg-[#0B0D12] p-3.5">
              <p className="text-[11px] text-[#9CA4BA]">{item.label}</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F1F3F9]">
                {accountability.hasData ? `${item.val}%` : '—'}
              </p>
              <div className="mt-2 h-1 rounded-full bg-[#181C28]">
                <div
                  className="h-1 rounded-full bg-indigo-500 transition-all"
                  style={{ width: `${accountability.hasData ? item.val : 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Latest AI Weekly Behaviour Review */}
      {latestReport && (
        <div className="rounded-2xl border border-indigo-500/30 bg-[#12151E] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-indigo-400">
              Latest Weekly Review · {latestReport.weekRange}
            </span>
            <span className="font-mono text-xs tabular-nums text-[#9CA4BA]">
              Habit Index: {latestReport.accountabilityScore}/100
            </span>
          </div>
          <h2 className="font-display text-xl font-semibold text-[#F1F3F9]">
            {latestReport.headline}
          </h2>
          <p className="text-sm leading-relaxed text-[#9CA4BA]">{latestReport.summary}</p>
          <div className="grid grid-cols-1 gap-4 border-t border-[#232838] pt-4 md:grid-cols-3">
            <div>
              <p className="text-xs font-medium text-emerald-400">Wins</p>
              <ul className="mt-2 space-y-1.5 text-xs text-[#CBD2E4]">
                {(latestReport.wins || []).map((w, i) => <li key={i}>• {w}</li>)}
              </ul>
            </div>
            <div>
              <p className="text-xs font-medium text-amber-400">Observed Gaps</p>
              <ul className="mt-2 space-y-1.5 text-xs text-[#CBD2E4]">
                {(latestReport.gaps || []).map((g, i) => <li key={i}>• {g}</li>)}
              </ul>
            </div>
            <div>
              <p className="text-xs font-medium text-indigo-400">Next Week Focus</p>
              <ul className="mt-2 space-y-1.5 text-xs text-[#CBD2E4]">
                {(latestReport.nextWeekFocus || []).map((n, i) => <li key={i}>• {n}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-5">
          <h2 className="text-sm font-semibold text-[#F1F3F9]">Most Productive Hours</h2>
          {hourChartData.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-[#6E7790]">
              Complete a focus session to discover peak hours.
            </div>
          ) : (
            <div className="mt-4 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourChartData}>
                  <CartesianGrid stroke="#232838" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="hour" tick={{ fill: '#9CA4BA', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#6E7790', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1017', border: '1px solid #232838', borderRadius: '10px', fontSize: '12px' }} />
                  <Bar dataKey="Minutes" fill="#6366F1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-5">
          <h2 className="text-sm font-semibold text-[#F1F3F9]">Missed-Block Classifications</h2>
          {missReasonsData.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-[#6E7790]">
              No missed blocks recorded yet.
            </div>
          ) : (
            <div className="mt-4 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={missReasonsData}>
                  <CartesianGrid stroke="#232838" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="Reason" tick={{ fill: '#9CA4BA', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#6E7790', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1017', border: '1px solid #232838', borderRadius: '10px', fontSize: '12px' }} />
                  <Bar dataKey="Count" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Behaviour Event Timeline */}
      <div className="overflow-hidden rounded-2xl border border-[#232838] bg-[#12151E]">
        <div className="border-b border-[#232838] px-5 py-3.5 text-sm font-semibold text-[#F1F3F9]">
          Behaviour Event Timeline ({behaviourEvents.length})
        </div>
        {behaviourEvents.length === 0 ? (
          <p className="px-5 py-10 text-center text-xs text-[#6E7790]">
            Events appear automatically when you generate schedules, submit evidence, miss blocks, or complete recovery sprints.
          </p>
        ) : (
          <ul className="divide-y divide-[#232838]">
            {behaviourEvents.slice(0, 40).map((evt) => (
              <li key={evt.id} className="px-5 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#F1F3F9]">{evt.title}</span>
                  <span className="font-mono tabular-nums text-[#6E7790]">{evt.date}</span>
                </div>
                {evt.detail && <p className="mt-1 text-xs text-[#9CA4BA]">{evt.detail}</p>}
                {evt.mentorResponse && (
                  <p className="mt-1 text-xs text-indigo-300">Mentor: {evt.mentorResponse}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
