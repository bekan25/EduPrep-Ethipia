import { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, GraduationCap, Sparkles } from 'lucide-react';
import {
  GRADE_LEVELS,
  isGradeWithStreams,
} from '../shared/curriculum.ts';
import type { GradeLevel, RegionLanguage, StudyStream } from '../shared/types.ts';
import { Button, FormField, Modal, Select } from './ui/index.ts';

interface GradeSelectorModalProps {
  open: boolean;
  onClose: () => void;
  initialGrade: GradeLevel;
  initialStream: StudyStream;
  initialRegionLanguage?: RegionLanguage;
  isOnboarding?: boolean;
  onSave: (selection: {
    gradeLevel: GradeLevel;
    stream: StudyStream;
    regionLanguage?: RegionLanguage;
  }) => Promise<void>;
}

const GRADE_META: Record<
  GradeLevel,
  { title: string; subtitle: string; badge?: string }
> = {
  9: {
    title: 'Grade 9',
    subtitle: 'All 12 core subjects (no stream split).',
    badge: 'Math Pilot',
  },
  10: {
    title: 'Grade 10',
    subtitle: 'All 12 core subjects (no stream split).',
  },
  11: {
    title: 'Grade 11',
    subtitle: 'Natural or Social Science stream subjects.',
  },
  12: {
    title: 'Grade 12',
    subtitle: 'Natural or Social Science + SAT & ESSLCE.',
  },
};

export function GradeSelectorModal({
  open,
  onClose,
  initialGrade,
  initialStream,
  initialRegionLanguage = 'om',
  isOnboarding = false,
  onSave,
}: GradeSelectorModalProps) {
  const [grade, setGrade] = useState<GradeLevel>(initialGrade);
  const [stream, setStream] = useState<StudyStream>(initialStream);
  const [regionLanguage, setRegionLanguage] = useState<RegionLanguage>(initialRegionLanguage);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setGrade(initialGrade);
      setStream(initialStream);
      setRegionLanguage(initialRegionLanguage);
      setError(null);
    }
  }, [open, initialGrade, initialStream, initialRegionLanguage]);

  const showStreams = isGradeWithStreams(grade);

  const handleConfirm = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave({
        gradeLevel: grade,
        stream,
        regionLanguage: showStreams ? undefined : regionLanguage,
      });
      onClose();
    } catch {
      setError('Could not save your grade selection. Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={isOnboarding ? () => {} : onClose}
      title={isOnboarding ? 'Choose your grade level' : 'Switch grade & stream'}
      description="Your progress, quizzes, and lesson history stay separated per grade. You can change this anytime."
      size="lg"
    >
      <div className="space-y-5">
        {/* Grade grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Grade level">
          {GRADE_LEVELS.map((g) => {
            const meta = GRADE_META[g];
            const selected = grade === g;
            return (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setGrade(g)}
                className={`flex min-h-[84px] flex-col items-start justify-between rounded-[var(--radius-md)] border p-4 text-left transition-colors ${
                  selected
                    ? 'cbt-option-selected'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
                    <GraduationCap
                      className={`h-4 w-4 ${selected ? 'text-[var(--text-accent)]' : 'text-[var(--text-muted)]'}`}
                      aria-hidden="true"
                    />
                    {meta.title}
                  </span>
                  <div className="flex items-center gap-2">
                    {meta.badge && (
                      <span className="rounded-md border border-[var(--border-accent)] bg-[var(--bg-surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-accent)]">
                        {meta.badge}
                      </span>
                    )}
                    {selected && (
                      <CheckCircle2 className="h-4 w-4 text-[var(--text-accent)]" aria-hidden="true" />
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">{meta.subtitle}</p>
              </button>
            );
          })}
        </div>

        {/* Stream selection ONLY for Grades 11-12 */}
        {showStreams ? (
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Select stream (Grade {grade})
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Study stream">
              <button
                type="button"
                role="radio"
                aria-checked={stream === 'natural'}
                onClick={() => setStream('natural')}
                className={`min-h-[64px] rounded-[var(--radius-md)] border p-3.5 text-left transition-colors ${
                  stream === 'natural'
                    ? 'cbt-option-selected'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <p className="text-sm font-bold text-[var(--text-primary)]">Natural Science</p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  English, Math, Physics, Chemistry, Biology, IT, Agriculture{grade === 12 ? ', SAT' : ''}
                </p>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={stream === 'social'}
                onClick={() => setStream('social')}
                className={`min-h-[64px] rounded-[var(--radius-md)] border p-3.5 text-left transition-colors ${
                  stream === 'social'
                    ? 'cbt-option-selected'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <p className="text-sm font-bold text-[var(--text-primary)]">Social Science</p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  English, Math, Geography, History, Economics, IT{grade === 12 ? ', SAT' : ''}
                </p>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <FormField
              label="Mother Tongue & Federal Language Track (regional)"
              htmlFor="grade-region-lang"
              helperText="Grades 9–10 follow all 12 subjects with no stream split."
            >
              <Select
                id="grade-region-lang"
                value={regionLanguage}
                onChange={(e) => setRegionLanguage(e.target.value as RegionLanguage)}
              >
                <option value="om">Afaan Oromoo</option>
                <option value="am">Amharic</option>
                <option value="ti">Tigrigna</option>
                <option value="so">Somali</option>
                <option value="other">Other regional language</option>
              </Select>
            </FormField>
          </div>
        )}

        {/* Pilot honesty notice */}
        {grade === 9 ? (
          <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--bg-surface-muted)] p-3.5 text-xs text-[var(--text-secondary)]">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-accent)]" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[var(--text-primary)]">
                Grade 9 Mathematics Pilot
              </p>
              <p className="mt-0.5 text-[var(--text-muted)]">
                We are launching Grades 9–11 starting with Grade 9 Mathematics. Units and questions appear only after verified textbook material is uploaded—other subjects display &ldquo;Coming soon&rdquo; until ready.
              </p>
            </div>
          </div>
        ) : grade === 10 || grade === 11 ? (
          <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3.5 text-xs text-[var(--text-muted)]">
            <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
            <p>
              Grade {grade} subjects are ready in your catalog. Lessons and practice questions will appear as soon as textbook content is uploaded (&ldquo;Coming soon&rdquo; where not yet added).
            </p>
          </div>
        ) : null}

        {error && (
          <p className="rounded-[var(--radius-sm)] border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
          {!isOnboarding && (
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
          )}
          <Button onClick={() => void handleConfirm()} loading={saving}>
            {isOnboarding ? `Continue as Grade ${grade}` : `Switch to Grade ${grade}`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
