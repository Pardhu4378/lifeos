import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { makeId } from '../lib/date';
import type { FixedConstraint, StrictnessLevel } from '../types';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const OnboardingWizard: React.FC = () => {
  const { user, saveProfile, showToast } = useLifeOS();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [status, setStatus] = useState('');
  const [field, setField] = useState('');
  const [institution, setInstitution] = useState('');
  const [timeline, setTimeline] = useState('');
  const [goals, setGoals] = useState('');

  const [challenges, setChallenges] = useState('');
  const [behaviourPatterns, setBehaviourPatterns] = useState('');
  const [learningPreferences, setLearningPreferences] = useState('');
  const [careerTargets, setCareerTargets] = useState('');
  const [targetSkills, setTargetSkills] = useState('');

  const [sleepStart, setSleepStart] = useState('23:00');
  const [sleepEnd, setSleepEnd] = useState('07:00');
  const [constraints, setConstraints] = useState<FixedConstraint[]>([]);
  const [newLabel, setNewLabel] = useState('');
  const [newStart, setNewStart] = useState('09:00');
  const [newEnd, setNewEnd] = useState('12:00');
  const [newKind, setNewKind] = useState<FixedConstraint['kind']>('class');
  const [newDays, setNewDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);

  const [dailyStudyTargetMinutes, setDailyStudyTargetMinutes] = useState(180);
  const [sessionLengthMinutes, setSessionLengthMinutes] = useState(60);
  const [strictness, setStrictness] = useState<StrictnessLevel>('Strict');
  const [morningCheckIn, setMorningCheckIn] = useState('08:00');
  const [eveningCheckIn, setEveningCheckIn] = useState('21:30');
  const [distractionLimitMinutes, setDistractionLimitMinutes] = useState(60);

  const addConstraint = () => {
    if (!newLabel.trim()) return;
    if (constraints.length >= 24) {
      showToast('Maximum 24 fixed constraints allowed.', 'warning');
      return;
    }
    setConstraints((prev) => [
      ...prev,
      {
        id: makeId('fc'),
        label: newLabel.trim(),
        startTime: newStart,
        endTime: newEnd,
        kind: newKind,
        days: newDays.length ? newDays : [...DAYS],
      },
    ]);
    setNewLabel('');
  };

  const toggleDay = (d: string) => {
    setNewDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  const handleFinish = async () => {
    if (!displayName.trim()) {
      showToast('Please enter your name on step 1.', 'warning');
      setStep(0);
      return;
    }
    setSaving(true);
    try {
      await saveProfile({
        displayName: displayName.trim(),
        status: status.trim(),
        field: field.trim(),
        institution: institution.trim(),
        timeline: timeline.trim(),
        goals: goals.trim(),
        challenges: challenges.trim(),
        behaviourPatterns: behaviourPatterns.trim(),
        learningPreferences: learningPreferences.trim(),
        careerTargets: careerTargets.trim(),
        targetSkills: targetSkills.trim(),
        sleepStart,
        sleepEnd,
        fixedConstraints: constraints,
        dailyStudyTargetMinutes,
        sessionLengthMinutes,
        strictness,
        morningCheckIn,
        eveningCheckIn,
        distractionLimitMinutes,
        onboardingCompleted: true,
      });
      showToast('Workspace configured. Ready to execute.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const steps = ['Identity & Goals', 'Patterns & Career', 'Constraints & Sleep', 'Mentor Calibration'];

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B0D12] px-4 py-10 text-[#F1F3F9]">
      <div className="w-full max-w-2xl">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <span className="font-display text-lg font-bold tracking-tight text-[#F1F3F9]">LIFEOS</span>
            <h1 className="mt-2 font-display text-2xl font-semibold text-[#F1F3F9]">
              Configure your baseline
            </h1>
            <p className="mt-1 text-sm text-[#9CA4BA]">
              Nothing is pre-filled. You can edit every field later inside Settings.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#9CA4BA]">
            {step + 1} / {steps.length}
          </span>
        </div>

        {/* Stepper bar */}
        <div className="mb-6 grid grid-cols-4 gap-2">
          {steps.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx)}
              className="text-left"
            >
              <div
                className={`h-1 rounded-full transition-colors ${
                  idx <= step ? 'bg-indigo-500' : 'bg-[#232838]'
                }`}
              />
              <span
                className={`mt-2 block truncate text-[11px] font-medium ${
                  idx === step ? 'text-[#F1F3F9]' : 'text-[#6E7790]'
                }`}
              >
                {label}
              </span>
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-6 sm:p-8">
          {step === 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Your name</span>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Alex"
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Academic / work status</span>
                  <input
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    placeholder="e.g., Undergraduate, Working engineer"
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Degree / field</span>
                  <input
                    value={field}
                    onChange={(e) => setField(e.target.value)}
                    placeholder="e.g., Computer Science"
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Institution / organization</span>
                  <input
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    placeholder="Optional"
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-xs font-medium text-[#9CA4BA]">Key timeline / horizon</span>
                <input
                  value={timeline}
                  onChange={(e) => setTimeline(e.target.value)}
                  placeholder="e.g., Finals in 6 weeks, Placement season in August"
                  className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-[#9CA4BA]">Primary goals</span>
                <textarea
                  rows={3}
                  value={goals}
                  onChange={(e) => setGoals(e.target.value)}
                  placeholder="What concrete outcomes do you want to achieve?"
                  className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                />
              </label>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <label className="block">
                <span className="text-xs font-medium text-[#9CA4BA]">Current challenges</span>
                <textarea
                  rows={2}
                  value={challenges}
                  onChange={(e) => setChallenges(e.target.value)}
                  placeholder="Where do you lose momentum or struggle most right now?"
                  className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-[#9CA4BA]">Known behavioural patterns</span>
                <textarea
                  rows={2}
                  value={behaviourPatterns}
                  onChange={(e) => setBehaviourPatterns(e.target.value)}
                  placeholder="e.g., Late-night phone scrolling, over-planning, avoiding hard math first"
                  className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-[#9CA4BA]">Learning preferences</span>
                <input
                  value={learningPreferences}
                  onChange={(e) => setLearningPreferences(e.target.value)}
                  placeholder="e.g., First-principles examples, active recall quizzes, coding walkthroughs"
                  className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                />
              </label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Career target tracks</span>
                  <input
                    value={careerTargets}
                    onChange={(e) => setCareerTargets(e.target.value)}
                    placeholder="e.g., Backend Engineer, ML Research"
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Priority skills</span>
                  <input
                    value={targetSkills}
                    onChange={(e) => setTargetSkills(e.target.value)}
                    placeholder="e.g., TypeScript, DSA, System Design"
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                  />
                </label>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Protected sleep starts</span>
                  <input
                    type="time"
                    value={sleepStart}
                    onChange={(e) => setSleepStart(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 font-mono text-sm text-[#F1F3F9] focus:border-indigo-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Wake up time</span>
                  <input
                    type="time"
                    value={sleepEnd}
                    onChange={(e) => setSleepEnd(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 font-mono text-sm text-[#F1F3F9] focus:border-indigo-500 focus:outline-none"
                  />
                </label>
              </div>

              <div className="border-t border-[#232838] pt-5">
                <p className="text-xs font-medium text-[#F1F3F9]">
                  Fixed daily constraints (classes, work, commute, meals)
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="e.g., Morning Lectures"
                    className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9] placeholder-[#525B72] sm:col-span-4"
                  />
                  <select
                    value={newKind}
                    onChange={(e) => setNewKind(e.target.value as FixedConstraint['kind'])}
                    className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2 py-2 text-xs text-[#F1F3F9] sm:col-span-2"
                  >
                    <option value="class">Class</option>
                    <option value="work">Work</option>
                    <option value="commute">Commute</option>
                    <option value="meal">Meal</option>
                    <option value="other">Other</option>
                  </select>
                  <input
                    type="time"
                    value={newStart}
                    onChange={(e) => setNewStart(e.target.value)}
                    className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2 py-2 font-mono text-xs text-[#F1F3F9] sm:col-span-2"
                  />
                  <input
                    type="time"
                    value={newEnd}
                    onChange={(e) => setNewEnd(e.target.value)}
                    className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2 py-2 font-mono text-xs text-[#F1F3F9] sm:col-span-2"
                  />
                  <button
                    type="button"
                    onClick={addConstraint}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#181C28] px-3 py-2 text-xs font-medium text-[#F1F3F9] hover:bg-[#232838] sm:col-span-2"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {DAYS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleDay(d)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        newDays.includes(d)
                          ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                          : 'bg-[#0B0D12] text-[#6E7790] border border-[#232838]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>

                {constraints.length > 0 && (
                  <div className="mt-4 divide-y divide-[#232838] rounded-lg border border-[#232838] bg-[#0B0D12]">
                    {constraints.map((c) => (
                      <div key={c.id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <span className="font-medium text-[#F1F3F9]">{c.label}</span>
                          <span className="mx-2 text-[#525B72]">·</span>
                          <span className="font-mono tabular-nums text-[#9CA4BA]">
                            {c.startTime}–{c.endTime}
                          </span>
                          <span className="mx-2 text-[#525B72]">·</span>
                          <span className="text-[#6E7790]">{c.days.join(', ')}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setConstraints((prev) => prev.filter((x) => x.id !== c.id))}
                          className="rounded p-1 text-[#6E7790] hover:text-red-400"
                          aria-label={`Remove ${c.label}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Daily focused study target (min)</span>
                  <input
                    type="number"
                    min={15}
                    max={720}
                    step={15}
                    value={dailyStudyTargetMinutes}
                    onChange={(e) => setDailyStudyTargetMinutes(Number(e.target.value) || 180)}
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 font-mono text-sm tabular-nums text-[#F1F3F9]"
                  />
                  <span className="mt-1 block text-[11px] text-[#6E7790]">
                    Default 180 min = {Math.round(dailyStudyTargetMinutes / sessionLengthMinutes * 10) / 10} × {sessionLengthMinutes}m sessions
                  </span>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Preferred session length (min)</span>
                  <input
                    type="number"
                    min={20}
                    max={120}
                    step={5}
                    value={sessionLengthMinutes}
                    onChange={(e) => setSessionLengthMinutes(Number(e.target.value) || 60)}
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 font-mono text-sm tabular-nums text-[#F1F3F9]"
                  />
                </label>
              </div>

              <div>
                <span className="text-xs font-medium text-[#9CA4BA]">AI mentor strictness level</span>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(['Balanced', 'Strict', 'Intense'] as StrictnessLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setStrictness(lvl)}
                      className={`rounded-lg border px-3 py-3 text-left transition-colors ${
                        strictness === lvl
                          ? 'border-indigo-500 bg-indigo-500/15 text-[#F1F3F9]'
                          : 'border-[#232838] bg-[#0B0D12] text-[#9CA4BA] hover:border-[#353C54]'
                      }`}
                    >
                      <span className="block text-sm font-medium">{lvl}</span>
                      <span className="mt-0.5 block text-[11px] text-[#9CA4BA]">
                        {lvl === 'Balanced'
                          ? 'Calm & steady'
                          : lvl === 'Strict'
                            ? 'Direct & observant'
                            : 'Zero fluff on excuses'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Morning check-in</span>
                  <input
                    type="time"
                    value={morningCheckIn}
                    onChange={(e) => setMorningCheckIn(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-2 font-mono text-sm text-[#F1F3F9]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Evening review</span>
                  <input
                    type="time"
                    value={eveningCheckIn}
                    onChange={(e) => setEveningCheckIn(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-2 font-mono text-sm text-[#F1F3F9]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#9CA4BA]">Distraction limit (m)</span>
                  <input
                    type="number"
                    min={0}
                    max={480}
                    value={distractionLimitMinutes}
                    onChange={(e) => setDistractionLimitMinutes(Number(e.target.value) || 0)}
                    className="mt-1.5 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-2 font-mono text-sm tabular-nums text-[#F1F3F9]"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="mt-8 flex items-center justify-between border-t border-[#232838] pt-5">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-[#9CA4BA] transition-colors hover:text-[#F1F3F9] disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>

            {step < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-400"
              >
                Continue
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleFinish()}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-400 disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                {saving ? 'Saving workspace...' : 'Launch LIFEOS'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
