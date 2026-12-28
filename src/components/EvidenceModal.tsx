import React, { useRef, useState } from 'react';
import { CheckCircle2, Code2, FileText, Image as ImageIcon, ShieldCheck, Upload, X } from 'lucide-react';
import { useLifeOS, type EvidenceSubmissionInput } from '../context/LifeOSContext';
import type { Task } from '../types';

interface EvidenceModalProps {
  task: Task;
  onClose: () => void;
}

type EvidenceTab = 'screenshot' | 'code' | 'reflection';

async function compressImageToJpeg(file: File): Promise<{
  dataUrl: string;
  base64: string;
  mimeType: string;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        // Compress iteratively to stay safely under ~180KB for Firestore storage
        let quality = 0.72;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 220_000 && quality > 0.32) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const EvidenceModal: React.FC<EvidenceModalProps> = ({ task, onClose }) => {
  const { submitTaskEvidence, showToast } = useLifeOS();
  const [activeTab, setActiveTab] = useState<EvidenceTab>('reflection');
  const [submitting, setSubmitting] = useState(false);

  const [screenshotDataUrl, setScreenshotDataUrl] = useState(
    task.evidence?.screenshotDataUrl || ''
  );
  const [screenshotName, setScreenshotName] = useState(task.evidence?.screenshotName || '');
  const [screenshotBase64, setScreenshotBase64] = useState('');
  const [screenshotMimeType, setScreenshotMimeType] = useState('image/jpeg');

  const [codeSnippet, setCodeSnippet] = useState(task.evidence?.codeSnippet || '');
  const [codeLanguage, setCodeLanguage] = useState(task.evidence?.codeLanguage || 'typescript');
  const [reflectionSummary, setReflectionSummary] = useState(
    task.evidence?.reflectionSummary || ''
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasScreenshot = Boolean(screenshotDataUrl);
  const hasCode = codeSnippet.trim().length >= 8;
  const hasReflection = reflectionSummary.trim().length >= 20;
  const canSubmit = hasScreenshot || hasCode || hasReflection;

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a PNG, JPG, or WebP screenshot image.', 'warning');
      return;
    }
    try {
      const compressed = await compressImageToJpeg(file);
      setScreenshotDataUrl(compressed.dataUrl);
      setScreenshotBase64(compressed.base64);
      setScreenshotMimeType(compressed.mimeType);
      setScreenshotName(file.name.slice(0, 80));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to process screenshot.', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      showToast(
        'Submit at least one proof artifact: a screenshot, code snippet (8+ chars), or summary reflection (20+ chars).',
        'warning'
      );
      return;
    }
    setSubmitting(true);
    try {
      const payload: EvidenceSubmissionInput = {
        screenshotDataUrl: screenshotDataUrl || undefined,
        screenshotName: screenshotName || undefined,
        screenshotBase64: screenshotBase64 || undefined,
        screenshotMimeType: screenshotBase64 ? screenshotMimeType : undefined,
        codeSnippet: codeSnippet.trim() || undefined,
        codeLanguage: codeSnippet.trim() ? codeLanguage : undefined,
        reflectionSummary: reflectionSummary.trim() || undefined,
      };
      await submitTaskEvidence(task, payload);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit evidence.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-[#232838] bg-[#12151E] sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#232838] px-6 py-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-indigo-400">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Evidence-gated completion</span>
            </div>
            <h2
              id="evidence-modal-title"
              className="mt-1.5 truncate font-display text-lg font-semibold text-[#F1F3F9]"
            >
              {task.title}
            </h2>
            {task.proofRequirement && (
              <p className="mt-1 text-xs leading-relaxed text-[#9CA4BA]">
                Required proof: {task.proofRequirement}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-[#9CA4BA] transition-colors hover:bg-[#181C28] hover:text-[#F1F3F9]"
            aria-label="Close evidence modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col overflow-hidden">
          {/* Evidence Mode Tabs */}
          <div className="flex gap-1 border-b border-[#232838] bg-[#0D1017] px-6 py-2.5">
            {(
              [
                { id: 'reflection', label: 'Reflection', icon: FileText, ready: hasReflection },
                { id: 'screenshot', label: 'Screenshot', icon: ImageIcon, ready: hasScreenshot },
                { id: 'code', label: 'Code Snippet', icon: Code2, ready: hasCode },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#181C28] text-[#F1F3F9]'
                      : 'text-[#9CA4BA] hover:text-[#F1F3F9]'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-indigo-400' : 'text-[#6E7790]'}`} />
                  <span>{tab.label}</span>
                  {tab.ready && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                </button>
              );
            })}
          </div>

          {/* Active Input Pane */}
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {activeTab === 'reflection' && (
              <div>
                <label className="block">
                  <span className="text-xs font-medium text-[#F1F3F9]">
                    Summary reflection
                  </span>
                  <span className="mt-0.5 block text-xs text-[#6E7790]">
                    Explain what you actually completed, one key insight, and any remaining weak spot (min 20 characters).
                  </span>
                  <textarea
                    rows={6}
                    value={reflectionSummary}
                    onChange={(e) => setReflectionSummary(e.target.value)}
                    placeholder="I finished implementing... The trickiest part was... I verified it by..."
                    className="mt-3 w-full rounded-xl border border-[#232838] bg-[#0B0D12] p-3.5 text-sm leading-relaxed text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                  />
                </label>
                <div className="mt-2 flex items-center justify-between text-[11px] text-[#6E7790]">
                  <span>You can combine reflection with a screenshot or code snippet.</span>
                  <span className="font-mono tabular-nums">{reflectionSummary.trim().length} chars</span>
                </div>
              </div>
            )}

            {activeTab === 'screenshot' && (
              <div>
                <span className="text-xs font-medium text-[#F1F3F9]">Upload proof screenshot</span>
                <span className="mt-0.5 block text-xs text-[#6E7790]">
                  Output screen, accepted submission, notes photo, or test results. Automatically resized for fast AI review.
                </span>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleFile(e.target.files?.[0])}
                  className="hidden"
                />

                {!screenshotDataUrl ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void handleFile(e.dataTransfer.files?.[0]);
                    }}
                    className="mt-3 flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-[#2F364B] bg-[#0B0D12] px-6 py-10 text-center transition-colors hover:border-indigo-500/70"
                  >
                    <Upload className="h-6 w-6 text-indigo-400" />
                    <span className="mt-2.5 text-sm font-medium text-[#F1F3F9]">
                      Click to upload or drag a screenshot here
                    </span>
                    <span className="mt-1 text-xs text-[#6E7790]">PNG, JPG, or WebP</span>
                  </button>
                ) : (
                  <div className="mt-3 overflow-hidden rounded-xl border border-[#232838] bg-[#0B0D12]">
                    <img
                      src={screenshotDataUrl}
                      alt="Uploaded completion proof"
                      className="max-h-56 w-full object-contain bg-black/40"
                    />
                    <div className="flex items-center justify-between border-t border-[#232838] px-3 py-2 text-xs">
                      <span className="truncate text-[#9CA4BA]">{screenshotName || 'Screenshot attached'}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="text-indigo-400 hover:text-indigo-300"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScreenshotDataUrl('');
                            setScreenshotBase64('');
                            setScreenshotName('');
                          }}
                          className="text-red-400 hover:text-red-300"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'code' && (
              <div>
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-medium text-[#F1F3F9]">Paste code snippet</span>
                    <span className="mt-0.5 block text-xs text-[#6E7790]">
                      Paste the key function, solution, query, or test output proving it runs.
                    </span>
                  </div>
                  <select
                    value={codeLanguage}
                    onChange={(e) => setCodeLanguage(e.target.value)}
                    className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-1.5 text-xs text-[#F1F3F9]"
                  >
                    <option value="typescript">TypeScript</option>
                    <option value="javascript">JavaScript</option>
                    <option value="python">Python</option>
                    <option value="cpp">C++</option>
                    <option value="java">Java</option>
                    <option value="sql">SQL</option>
                    <option value="bash">Terminal / Output</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <textarea
                  rows={8}
                  value={codeSnippet}
                  onChange={(e) => setCodeSnippet(e.target.value)}
                  placeholder="// Paste your implementation or test output here..."
                  className="mt-3 w-full rounded-xl border border-[#232838] bg-[#0B0D12] p-3.5 font-mono text-xs leading-relaxed text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-col gap-3 border-t border-[#232838] bg-[#0D1017] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-[#6E7790]">
              {canSubmit
                ? 'Ready — AI Mentor will audit this in the background.'
                : 'Attach at least one valid artifact to unlock Completed.'}
            </span>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-2 text-xs font-medium text-[#9CA4BA] transition-colors hover:bg-[#181C28] hover:text-[#F1F3F9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canSubmit || submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {submitting ? 'Submitting...' : 'Submit Evidence & Complete'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
