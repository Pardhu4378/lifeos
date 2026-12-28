import React, { useEffect, useState } from 'react';
import { Bell, Download, LogOut, Save, Trash2 } from 'lucide-react';
import { PWAInstallButton } from '../PWAInstallButton';
import { useLifeOS } from '../../context/LifeOSContext';
import type { StrictnessLevel } from '../../types';

export const SettingsModule: React.FC = () => {
  const {
    profile,
    user,
    saveProfile,
    exportAllDataJson,
    resetAllUserData,
    deleteAccountAndData,
    signOutUser,
    showToast,
  } = useLifeOS();

  const [displayName, setDisplayName] = useState('');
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
  const [dailyStudyTargetMinutes, setDailyStudyTargetMinutes] = useState(180);
  const [sessionLengthMinutes, setSessionLengthMinutes] = useState(60);
  const [strictness, setStrictness] = useState<StrictnessLevel>('Strict');
  const [morningCheckIn, setMorningCheckIn] = useState('08:00');
  const [eveningCheckIn, setEveningCheckIn] = useState('21:30');
  const [distractionLimitMinutes, setDistractionLimitMinutes] = useState(60);
  const [saving, setSaving] = useState(false);

  const [confirmAction, setConfirmAction] = useState<'reset' | 'delete' | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setStatus(profile.status || '');
    setField(profile.field || '');
    setInstitution(profile.institution || '');
    setTimeline(profile.timeline || '');
    setGoals(profile.goals || '');
    setChallenges(profile.challenges || '');
    setBehaviourPatterns(profile.behaviourPatterns || '');
    setLearningPreferences(profile.learningPreferences || '');
    setCareerTargets(profile.careerTargets || '');
    setTargetSkills(profile.targetSkills || '');
    setSleepStart(profile.sleepStart || '23:00');
    setSleepEnd(profile.sleepEnd || '07:00');
    setDailyStudyTargetMinutes(profile.dailyStudyTargetMinutes ?? 180);
    setSessionLengthMinutes(profile.sessionLengthMinutes ?? 60);
    setStrictness(profile.strictness || 'Strict');
    setMorningCheckIn(profile.morningCheckIn || '08:00');
    setEveningCheckIn(profile.eveningCheckIn || '21:30');
    setDistractionLimitMinutes(profile.distractionLimitMinutes ?? 60);
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveProfile({
        displayName,
        status,
        field,
        institution,
        timeline,
        goals,
        challenges,
        behaviourPatterns,
        learningPreferences,
        careerTargets,
        targetSkills,
        sleepStart,
        sleepEnd,
        dailyStudyTargetMinutes,
        sessionLengthMinutes,
        strictness,
        morningCheckIn,
        eveningCheckIn,
        distractionLimitMinutes,
      });
      showToast('Profile settings updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEnableNotifications = async () => {
    if (!('Notification' in window)) {
      showToast('Browser notifications are not supported in this browser.', 'warning');
      return;
    }
    const permission = await Notification.requestPermission();
    const granted = permission === 'granted';
    await saveProfile({ remindersEnabled: granted });
    showToast(
      granted
        ? 'Check-in reminders enabled.'
        : 'Notification permission was denied.',
      granted ? 'success' : 'warning'
    );
  };

  const handleExport = () => {
    const json = exportAllDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifeos-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported all LIFEOS records as JSON.', 'success');
  };

  return (
    <div className="space-y-6 animate-settle">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#9CA4BA]">{user?.email || 'Authenticated user'}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#F1F3F9]">
            Settings & Data Control
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <PWAInstallButton compact />
          <button
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#232838] bg-[#12151E] px-3 py-1.5 text-xs font-medium text-[#9CA4BA] hover:text-[#F1F3F9]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Editable Profile Form */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="space-y-5 rounded-2xl border border-[#232838] bg-[#12151E] p-6"
      >
        <h2 className="text-sm font-semibold text-[#F1F3F9]">Profile & Mentorship Calibration</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Name</span>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Academic / work status</span>
            <input value={status} onChange={(e) => setStatus(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Degree / field</span>
            <input value={field} onChange={(e) => setField(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Institution / org</span>
            <input value={institution} onChange={(e) => setInstitution(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Timeline</span>
            <input value={timeline} onChange={(e) => setTimeline(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Mentor strictness</span>
            <select value={strictness} onChange={(e) => setStrictness(e.target.value as StrictnessLevel)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9]">
              <option value="Balanced">Balanced</option>
              <option value="Strict">Strict</option>
              <option value="Intense">Intense</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Goals</span>
            <textarea rows={2} value={goals} onChange={(e) => setGoals(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Current challenges</span>
            <textarea rows={2} value={challenges} onChange={(e) => setChallenges(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Known behavioural patterns</span>
            <textarea rows={2} value={behaviourPatterns} onChange={(e) => setBehaviourPatterns(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Learning preferences</span>
            <textarea rows={2} value={learningPreferences} onChange={(e) => setLearningPreferences(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9]" />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Sleep start</span>
            <input type="time" value={sleepStart} onChange={(e) => setSleepStart(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-2 font-mono text-xs text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Wake up</span>
            <input type="time" value={sleepEnd} onChange={(e) => setSleepEnd(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-2 font-mono text-xs text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Study target (m)</span>
            <input type="number" min={15} max={720} value={dailyStudyTargetMinutes} onChange={(e) => setDailyStudyTargetMinutes(Number(e.target.value) || 180)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-2 font-mono text-xs text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Session len (m)</span>
            <input type="number" min={15} max={180} value={sessionLengthMinutes} onChange={(e) => setSessionLengthMinutes(Number(e.target.value) || 60)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-2 font-mono text-xs text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Morning check</span>
            <input type="time" value={morningCheckIn} onChange={(e) => setMorningCheckIn(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-2 font-mono text-xs text-[#F1F3F9]" />
          </label>
          <label className="block">
            <span className="text-xs text-[#9CA4BA]">Evening review</span>
            <input type="time" value={eveningCheckIn} onChange={(e) => setEveningCheckIn(e.target.value)} className="mt-1 w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-2 font-mono text-xs text-[#F1F3F9]" />
          </label>
        </div>

        <div className="flex justify-end border-t border-[#232838] pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-5 py-2 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Reminders & Data Export */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-5">
          <h3 className="text-sm font-semibold text-[#F1F3F9]">Browser Notifications</h3>
          <p className="mt-1 text-xs leading-relaxed text-[#9CA4BA]">
            Allow reminders for your scheduled morning briefing ({morningCheckIn}) and evening review ({eveningCheckIn}).
          </p>
          <button
            onClick={() => void handleEnableNotifications()}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#232838] bg-[#0B0D12] px-4 py-2 text-xs font-medium text-[#F1F3F9] hover:border-indigo-500/60"
          >
            <Bell className="h-3.5 w-3.5 text-indigo-400" />
            {profile?.remindersEnabled ? 'Reminders Enabled' : 'Enable Notifications'}
          </button>
        </div>

        <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-5">
          <h3 className="text-sm font-semibold text-[#F1F3F9]">Export Full Archive</h3>
          <p className="mt-1 text-xs leading-relaxed text-[#9CA4BA]">
            Download every profile setting, task, evidence artifact, schedule, screen log, and report as JSON.
          </p>
          <button
            onClick={handleExport}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#232838] bg-[#0B0D12] px-4 py-2 text-xs font-medium text-[#F1F3F9] hover:border-indigo-500/60"
          >
            <Download className="h-3.5 w-3.5 text-indigo-400" />
            Download JSON Export
          </button>
        </div>
      </div>

      {/* Danger Zone */}
      <div className="rounded-2xl border border-red-500/30 bg-[#181012] p-5">
        <h3 className="text-sm font-semibold text-red-200">Data Reset & Deletion</h3>
        <p className="mt-1 text-xs text-red-200/70">
          Permanent actions cannot be undone. Export your JSON archive first if needed.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            onClick={() => setConfirmAction('reset')}
            className="rounded-lg border border-red-500/40 bg-[#0B0D12] px-4 py-2 text-xs font-medium text-red-300 hover:bg-red-500/10"
          >
            Reset All Recorded Data
          </button>
          <button
            onClick={() => setConfirmAction('delete')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Profile & Data
          </button>
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-[#232838] bg-[#12151E] p-6">
            <h3 className="font-display text-base font-semibold text-[#F1F3F9]">
              {confirmAction === 'reset' ? 'Reset all recorded data?' : 'Permanently delete profile & data?'}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#9CA4BA]">
              {confirmAction === 'reset'
                ? 'This deletes all tasks, schedules, chat history, screen logs, subjects, tracks, and reports, and restarts onboarding.'
                : 'This permanently erases all stored LIFEOS documents and signs you out.'}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setConfirmAction(null)}
                className="rounded-lg px-4 py-2 text-xs text-[#9CA4BA]"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const action = confirmAction;
                  setConfirmAction(null);
                  void (action === 'reset' ? resetAllUserData() : deleteAccountAndData());
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-500"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
