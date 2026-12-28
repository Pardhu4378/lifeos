import React, { useMemo, useState } from 'react';
import { CheckCircle2, Compass, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useLifeOS } from '../../context/LifeOSContext';
import { apiPost } from '../../lib/api';
import { makeId } from '../../lib/date';
import type { CareerTrack } from '../../types';

interface CareerRecommendation {
  readinessAssessment: string;
  weeklyBudgetMinutes: number;
  recommendations: Array<{ title: string; action: string; whyNow: string }>;
}

export const CareerModule: React.FC = () => {
  const { profile, tasks, careerTracks, saveCareerTrack, deleteCareerTrack, showToast } = useLifeOS();

  const [showNew, setShowNew] = useState(false);
  const [title, setTitle] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [notes, setNotes] = useState('');
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});

  const [recLoading, setRecLoading] = useState(false);
  const [rec, setRec] = useState<CareerRecommendation | null>(null);

  const readinessScore = useMemo(() => {
    if (careerTracks.length === 0) return 0;
    const sum = careerTracks.reduce((a, t) => a + (t.progressPercent || 0), 0);
    return Math.round(sum / careerTracks.length);
  }, [careerTracks]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await saveCareerTrack({
      title: title.trim(),
      targetDate: targetDate || undefined,
      progressPercent: 0,
      problemsSolved: 0,
      projectsBuilt: 0,
      notes: notes.trim(),
      milestones: [],
    });
    setTitle('');
    setTargetDate('');
    setNotes('');
    setShowNew(false);
    showToast('Career track added.', 'success');
  };

  const addMilestone = async (track: CareerTrack) => {
    const val = (milestoneInputs[track.id] || '').trim();
    if (!val) return;
    const next = [...(track.milestones || []), { id: makeId('cm'), title: val, completed: false }].slice(0, 25);
    await saveCareerTrack(
      {
        title: track.title,
        targetDate: track.targetDate,
        progressPercent: track.progressPercent,
        problemsSolved: track.problemsSolved,
        projectsBuilt: track.projectsBuilt,
        notes: track.notes,
        milestones: next,
      },
      track.id
    );
    setMilestoneInputs((prev) => ({ ...prev, [track.id]: '' }));
  };

  const toggleMilestone = async (track: CareerTrack, mid: string) => {
    const next = (track.milestones || []).map((m) =>
      m.id === mid ? { ...m, completed: !m.completed } : m
    );
    const pct = next.length > 0 ? Math.round((next.filter((m) => m.completed).length / next.length) * 100) : track.progressPercent;
    await saveCareerTrack(
      {
        title: track.title,
        targetDate: track.targetDate,
        progressPercent: pct,
        problemsSolved: track.problemsSolved,
        projectsBuilt: track.projectsBuilt,
        notes: track.notes,
        milestones: next,
      },
      track.id
    );
  };

  const fetchRecommendations = async () => {
    setRecLoading(true);
    try {
      const openTasks = tasks.filter((t) => t.status !== 'Completed');
      const critical = openTasks.filter((t) => t.priority === 'Critical' || t.priority === 'High').length;
      const res = await apiPost<CareerRecommendation>('/api/career/recommend', {
        strictness: profile?.strictness || 'Strict',
        profileSummary: `Field: ${profile?.field || 'Not set'}, Career targets: ${profile?.careerTargets || 'Not set'}, Skills: ${profile?.targetSkills || 'Not set'}, Timeline: ${profile?.timeline || 'Not set'}`,
        tracksSummary: careerTracks.length
          ? careerTracks.map((t) => `${t.title}: ${t.progressPercent}%, ${t.problemsSolved || 0} problems, ${t.projectsBuilt || 0} projects`).join('; ')
          : 'No tracks configured yet.',
        workloadSummary: `${openTasks.length} open tasks (${critical} high/critical priority). Daily study target: ${profile?.dailyStudyTargetMinutes ?? 180}m.`,
      });
      setRec(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not fetch recommendations.', 'error');
    } finally {
      setRecLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-settle">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#9CA4BA]">
            Readiness average:{' '}
            <span className="font-mono tabular-nums text-[#F1F3F9]">
              {careerTracks.length > 0 ? `${readinessScore}%` : '—'}
            </span>
            <span className="mx-2 text-[#525B72]">·</span>
            {careerTracks.length} track{careerTracks.length === 1 ? '' : 's'}
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#F1F3F9]">
            Career Development Roadmap
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => void fetchRecommendations()}
            disabled={recLoading}
            className="inline-flex items-center gap-2 rounded-lg border border-[#232838] bg-[#12151E] px-3.5 py-2 text-xs font-medium text-[#F1F3F9] hover:border-indigo-500/60 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
            {recLoading ? 'Calibrating...' : 'AI Workload-Scaled Plan'}
          </button>
          <button
            onClick={() => setShowNew((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-400"
          >
            <Plus className="h-3.5 w-3.5" />
            New Track
          </button>
        </div>
      </div>

      {rec && (
        <div className="rounded-2xl border border-indigo-500/30 bg-[#12151E] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-indigo-400">Workload-Scaled Career Guidance</span>
            <span className="font-mono text-xs tabular-nums text-[#9CA4BA]">
              Suggested budget: {rec.weeklyBudgetMinutes}m / week
            </span>
          </div>
          <p className="text-sm text-[#F1F3F9]">{rec.readinessAssessment}</p>
          <div className="grid grid-cols-1 gap-3 pt-2 md:grid-cols-3">
            {rec.recommendations.map((item, idx) => (
              <div key={idx} className="rounded-xl border border-[#232838] bg-[#0B0D12] p-3.5">
                <p className="text-xs font-semibold text-[#F1F3F9]">{item.title}</p>
                <p className="mt-1 text-xs text-[#9CA4BA]">{item.action}</p>
                <p className="mt-1.5 text-[11px] text-[#6E7790]">{item.whyNow}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {showNew && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-[#232838] bg-[#12151E] p-5 sm:grid-cols-3"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Track title (e.g., DSA & Interview Prep)"
            required
            className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9]"
          />
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 font-mono text-xs text-[#F1F3F9]"
          />
          <div className="flex gap-2">
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes / focus"
              className="flex-1 rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9]"
            />
            <button
              type="submit"
              className="rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white"
            >
              Add
            </button>
          </div>
        </form>
      )}

      {careerTracks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#232838] bg-[#12151E] px-6 py-16 text-center">
          <Compass className="mx-auto h-8 w-8 text-[#6E7790]" />
          <h2 className="mt-4 font-display text-lg font-semibold text-[#F1F3F9]">
            Add your first skill track
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs text-[#9CA4BA]">
            Track DSA problems, portfolio projects, target dates, and milestones without losing sight
            of your academic workload.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {careerTracks.map((track) => (
            <div
              key={track.id}
              className="flex flex-col justify-between rounded-2xl border border-[#232838] bg-[#12151E] p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#F1F3F9]">
                      {track.title}
                    </h3>
                    {track.targetDate && (
                      <p className="mt-0.5 font-mono text-xs text-[#6E7790]">
                        Target: {track.targetDate}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => void deleteCareerTrack(track.id)}
                    className="text-[#6E7790] hover:text-red-400"
                    aria-label={`Delete ${track.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Progress Slider */}
                <div className="mt-4">
                  <div className="flex justify-between text-xs text-[#9CA4BA]">
                    <span>Readiness progress</span>
                    <span className="font-mono tabular-nums text-[#F1F3F9]">{track.progressPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={track.progressPercent}
                    onChange={(e) =>
                      void saveCareerTrack(
                        {
                          title: track.title,
                          targetDate: track.targetDate,
                          progressPercent: Number(e.target.value),
                          problemsSolved: track.problemsSolved,
                          projectsBuilt: track.projectsBuilt,
                          notes: track.notes,
                          milestones: track.milestones,
                        },
                        track.id
                      )
                    }
                    className="mt-1.5 w-full accent-indigo-500"
                  />
                </div>

                {/* Counters */}
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="flex items-center justify-between rounded-lg bg-[#0B0D12] px-3 py-2 text-xs">
                    <span className="text-[#9CA4BA]">Problems</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums text-[#F1F3F9]">
                        {track.problemsSolved || 0}
                      </span>
                      <button
                        onClick={() =>
                          void saveCareerTrack(
                            {
                              title: track.title,
                              targetDate: track.targetDate,
                              progressPercent: track.progressPercent,
                              problemsSolved: (track.problemsSolved || 0) + 1,
                              projectsBuilt: track.projectsBuilt,
                              notes: track.notes,
                              milestones: track.milestones,
                            },
                            track.id
                          )
                        }
                        className="rounded bg-[#181C28] px-1.5 py-0.5 text-[11px] text-indigo-300 hover:bg-[#232838]"
                      >
                        +1
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-[#0B0D12] px-3 py-2 text-xs">
                    <span className="text-[#9CA4BA]">Projects</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums text-[#F1F3F9]">
                        {track.projectsBuilt || 0}
                      </span>
                      <button
                        onClick={() =>
                          void saveCareerTrack(
                            {
                              title: track.title,
                              targetDate: track.targetDate,
                              progressPercent: track.progressPercent,
                              problemsSolved: track.problemsSolved,
                              projectsBuilt: (track.projectsBuilt || 0) + 1,
                              notes: track.notes,
                              milestones: track.milestones,
                            },
                            track.id
                          )
                        }
                        className="rounded bg-[#181C28] px-1.5 py-0.5 text-[11px] text-indigo-300 hover:bg-[#232838]"
                      >
                        +1
                      </button>
                    </div>
                  </div>
                </div>

                {/* Milestones */}
                <div className="mt-4 space-y-1.5">
                  {(track.milestones || []).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => void toggleMilestone(track, m.id)}
                      className="flex w-full items-center gap-2.5 rounded-lg bg-[#0B0D12] px-3 py-2 text-left text-xs hover:bg-[#151924]"
                    >
                      <CheckCircle2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          m.completed ? 'text-emerald-400' : 'text-[#525B72]'
                        }`}
                      />
                      <span className={m.completed ? 'text-[#6E7790] line-through' : 'text-[#F1F3F9]'}>
                        {m.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex gap-2 border-t border-[#232838] pt-3">
                <input
                  value={milestoneInputs[track.id] || ''}
                  onChange={(e) =>
                    setMilestoneInputs((prev) => ({ ...prev, [track.id]: e.target.value }))
                  }
                  placeholder="Add milestone..."
                  className="flex-1 rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-1.5 text-xs text-[#F1F3F9]"
                />
                <button
                  onClick={() => void addMilestone(track)}
                  className="rounded-lg bg-[#181C28] px-3 py-1.5 text-xs font-medium text-[#F1F3F9] hover:bg-[#232838]"
                >
                  Add
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
