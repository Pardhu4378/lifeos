import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Info, Plus, Trash2, Upload } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLifeOS } from '../../context/LifeOSContext';
import { getTodayKey, minutesToDuration, sanitizeCsvCell } from '../../lib/date';
import { isDistractingCategory, isProductiveCategory } from '../../lib/metrics';
import type { ScreenCategory } from '../../types';

const CATEGORIES: ScreenCategory[] = [
  'Academic',
  'Coding',
  'Career',
  'Social Media',
  'Gaming',
  'Entertainment',
  'Other',
];

const CAT_COLORS: Record<ScreenCategory, string> = {
  Academic: '#6366F1',
  Coding: '#3B82F6',
  Career: '#10B981',
  'Social Media': '#EF4444',
  Gaming: '#F97316',
  Entertainment: '#F59E0B',
  Other: '#6E7790',
};

export const ScreenTimeModule: React.FC = () => {
  const {
    profile,
    screenLogs,
    todaySchedule,
    addScreenLog,
    addScreenLogsBulk,
    deleteScreenLog,
    saveProfile,
    logBehaviourEvent,
    showToast,
  } = useLifeOS();

  const today = getTodayKey();
  const [appOrSite, setAppOrSite] = useState('');
  const [category, setCategory] = useState<ScreenCategory>('Coding');
  const [minutes, setMinutes] = useState(30);
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const distractionLimit = profile?.distractionLimitMinutes ?? 60;
  const todayLogs = screenLogs.filter((l) => l.date === today);
  const todayDistraction = todayLogs
    .filter((l) => isDistractingCategory(l.category))
    .reduce((a, b) => a + b.minutes, 0);
  const todayProductive = todayLogs
    .filter((l) => isProductiveCategory(l.category))
    .reduce((a, b) => a + b.minutes, 0);
  const overLimit = todayDistraction > distractionLimit;

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appOrSite.trim() || minutes < 1) return;
    await addScreenLog({
      appOrSite: appOrSite.trim(),
      category,
      minutes: Math.min(1440, Math.round(minutes)),
      date,
      source: 'manual',
      notes: notes.trim() || undefined,
    });
    if (date === today && isDistractingCategory(category) && todayDistraction + minutes > distractionLimit) {
      await logBehaviourEvent({
        eventType: 'distraction_alert',
        title: `Daily distraction limit crossed (${todayDistraction + minutes}m / ${distractionLimit}m)`,
        detail: `Triggered by ${appOrSite.trim()} (${minutes}m, ${category}).`,
        date: today,
      });
    }
    setAppOrSite('');
    setNotes('');
    showToast('Screen-time entry logged.', 'success');
  };

  const handleImportFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const imported: Array<{
        appOrSite: string;
        category: ScreenCategory;
        minutes: number;
        date: string;
        source: 'csv' | 'json';
      }> = [];

      if (file.name.endsWith('.json')) {
        const raw = JSON.parse(text) as Array<Record<string, unknown>>;
        if (!Array.isArray(raw)) throw new Error('JSON must be an array of entries.');
        for (const item of raw.slice(0, 100)) {
          const catRaw = String(item.category || 'Other');
          const cat = (CATEGORIES.includes(catRaw as ScreenCategory) ? catRaw : 'Other') as ScreenCategory;
          const mins = Math.round(Number(item.minutes || 0));
          const app = sanitizeCsvCell(String(item.appOrSite || item.app || 'Unknown'));
          const d = /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || '')) ? String(item.date) : today;
          if (mins >= 1 && mins <= 1440 && app) {
            imported.push({ appOrSite: app, category: cat, minutes: mins, date: d, source: 'json' });
          }
        }
      } else {
        // CSV: appOrSite,category,minutes,date
        const lines = text.split(/\r?\n/).filter((l) => l.trim());
        for (const line of lines.slice(0, 101)) {
          if (line.toLowerCase().startsWith('app')) continue;
          const [appRaw, catRaw, minRaw, dateRaw] = line.split(',');
          const app = sanitizeCsvCell(appRaw || '');
          const cat = (
            CATEGORIES.includes((catRaw || '').trim() as ScreenCategory)
              ? (catRaw || '').trim()
              : 'Other'
          ) as ScreenCategory;
          const mins = Math.round(Number((minRaw || '').trim()));
          const d = /^\d{4}-\d{2}-\d{2}$/.test((dateRaw || '').trim())
            ? (dateRaw || '').trim()
            : today;
          if (mins >= 1 && mins <= 1440 && app) {
            imported.push({ appOrSite: app, category: cat, minutes: mins, date: d, source: 'csv' });
          }
        }
      }

      if (imported.length === 0) {
        showToast('No valid entries found. CSV format: app,category,minutes,YYYY-MM-DD', 'warning');
        return;
      }
      await addScreenLogsBulk(imported);
      showToast(`Imported ${imported.length} screen-time entries.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import failed.', 'error');
    }
  };

  const categoryData = useMemo(() => {
    const map = new Map<ScreenCategory, number>();
    screenLogs.forEach((l) => map.set(l.category, (map.get(l.category) || 0) + l.minutes));
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [screenLogs]);

  const weeklyComparison = useMemo(() => {
    const out: Array<{ day: string; Productive: number; Distracting: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date();
      dt.setDate(dt.getDate() - i);
      const key = getTodayKey(dt);
      const dayLogs = screenLogs.filter((l) => l.date === key);
      out.push({
        day: dt.toLocaleDateString('en-US', { weekday: 'short' }),
        Productive: dayLogs
          .filter((l) => isProductiveCategory(l.category))
          .reduce((a, b) => a + b.minutes, 0),
        Distracting: dayLogs
          .filter((l) => isDistractingCategory(l.category))
          .reduce((a, b) => a + b.minutes, 0),
      });
    }
    return out;
  }, [screenLogs]);

  return (
    <div className="space-y-6 animate-settle">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#9CA4BA]">
            Honest browser-first logging · Manual entry & CSV/JSON import
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#F1F3F9]">
            Screen-Time Supervisor
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.json"
            onChange={(e) => void handleImportFile(e.target.files?.[0])}
            className="hidden"
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-[#232838] bg-[#12151E] px-3.5 py-2 text-xs font-medium text-[#F1F3F9] hover:border-indigo-500/60"
          >
            <Upload className="h-3.5 w-3.5 text-indigo-400" />
            Import CSV / JSON
          </button>
        </div>
      </div>

      {/* Transparent OS/browser limitation notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-[#232838] bg-[#12151E] p-4 text-xs leading-relaxed text-[#9CA4BA]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
        <p>
          Web browsers cannot read other apps or OS-level screen time without explicit user consent
          or companion exports. LIFEOS never uses covert surveillance—log entries manually or import
          CSV/JSON exports (<span className="font-mono text-[#F1F3F9]">app,category,minutes,YYYY-MM-DD</span>).
        </p>
      </div>

      {overLimit && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <div>
            <span className="font-medium">Distraction limit exceeded today:</span>{' '}
            {minutesToDuration(todayDistraction)} logged against your {minutesToDuration(distractionLimit)} daily limit.
          </div>
        </div>
      )}

      {/* Summary & Limit */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-5">
          <p className="text-xs text-[#9CA4BA]">Scheduled study today</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F1F3F9]">
            {minutesToDuration(todaySchedule?.focusMinutesPlanned || 0)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-5">
          <p className="text-xs text-emerald-400">Productive screen time today</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F1F3F9]">
            {minutesToDuration(todayProductive)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-red-400">Distracting today</p>
            <label className="text-[11px] text-[#6E7790]">
              Limit:{' '}
              <input
                type="number"
                min={0}
                max={480}
                value={distractionLimit}
                onChange={(e) =>
                  void saveProfile({ distractionLimitMinutes: Number(e.target.value) || 0 })
                }
                className="w-12 rounded border border-[#232838] bg-[#0B0D12] px-1 py-0.5 text-center font-mono text-[#F1F3F9]"
              />
              m
            </label>
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F1F3F9]">
            {minutesToDuration(todayDistraction)}
          </p>
        </div>
      </div>

      {/* Add Manual Log Form */}
      <form
        onSubmit={(e) => void handleLog(e)}
        className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[#232838] bg-[#12151E] p-5 sm:grid-cols-12"
      >
        <input
          value={appOrSite}
          onChange={(e) => setAppOrSite(e.target.value)}
          placeholder="App or website (e.g., VS Code, YouTube)"
          required
          className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9] sm:col-span-4"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as ScreenCategory)}
          className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-2 text-xs text-[#F1F3F9] sm:col-span-3"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <input
          type="number"
          min={1}
          max={1440}
          value={minutes}
          onChange={(e) => setMinutes(Number(e.target.value) || 1)}
          placeholder="Minutes"
          className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 font-mono text-xs tabular-nums text-[#F1F3F9] sm:col-span-2"
        />
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2 py-2 font-mono text-xs text-[#F1F3F9] sm:col-span-2"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-500 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-400 sm:col-span-1"
        >
          <Plus className="h-3.5 w-3.5" />
          Log
        </button>
      </form>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-5 lg:col-span-7">
          <h2 className="text-sm font-semibold text-[#F1F3F9]">Weekly Productive vs Distracting</h2>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyComparison}>
                <CartesianGrid stroke="#232838" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: '#9CA4BA', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#6E7790', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0D1017', border: '1px solid #232838', borderRadius: '10px', fontSize: '12px' }}
                />
                <Bar dataKey="Productive" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Distracting" fill="#EF4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-5 lg:col-span-5">
          <h2 className="text-sm font-semibold text-[#F1F3F9]">Category Breakdown</h2>
          {categoryData.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-[#6E7790]">
              No logs recorded yet.
            </div>
          ) : (
            <div className="mt-4 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={2}>
                    {categoryData.map((entry) => (
                      <Cell key={entry.name} fill={CAT_COLORS[entry.name]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0D1017', border: '1px solid #232838', borderRadius: '10px', fontSize: '12px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Logs Table */}
      <div className="overflow-hidden rounded-2xl border border-[#232838] bg-[#12151E]">
        <div className="border-b border-[#232838] px-5 py-3.5 text-sm font-semibold text-[#F1F3F9]">
          Recorded Entries ({screenLogs.length})
        </div>
        {screenLogs.length === 0 ? (
          <p className="px-5 py-10 text-center text-xs text-[#6E7790]">
            Log your first entry above or import a CSV/JSON file.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#232838] text-[#6E7790]">
                <tr>
                  <th className="px-5 py-2.5 font-medium">App / Site</th>
                  <th className="px-5 py-2.5 font-medium">Category</th>
                  <th className="px-5 py-2.5 font-medium">Date</th>
                  <th className="px-5 py-2.5 font-medium">Source</th>
                  <th className="px-5 py-2.5 text-right font-medium">Minutes</th>
                  <th className="px-5 py-2.5 text-right font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232838]">
                {screenLogs.slice(0, 40).map((log) => (
                  <tr key={log.id} className="hover:bg-[#151924]">
                    <td className="px-5 py-3 font-medium text-[#F1F3F9]">{log.appOrSite}</td>
                    <td className="px-5 py-3" style={{ color: CAT_COLORS[log.category] }}>
                      {log.category}
                    </td>
                    <td className="px-5 py-3 font-mono tabular-nums text-[#9CA4BA]">{log.date}</td>
                    <td className="px-5 py-3 text-[#6E7790]">{log.source}</td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-[#F1F3F9]">
                      {log.minutes}m
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => void deleteScreenLog(log.id)}
                        className="text-[#6E7790] hover:text-red-400"
                        aria-label={`Delete ${log.appOrSite}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
