import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations.ts';
import { GRADE_LEVELS, getEffectiveGrade, isGradeWithStreams } from '../shared/curriculum.ts';
import type { GradeLevel, Language, RegionLanguage, StudyStream, UserProfile } from '../shared/types.ts';
import { LanguageSelector } from './LanguageSelector.tsx';
import { auth } from '../lib/firebase.ts';
import {
  Button,
  Card,
  ErrorBanner,
  FormField,
  Input,
  SectionHeader,
  Select,
  useToast,
} from './ui/index.ts';

interface SettingsViewProps {
  profile: UserProfile;
  lang: Language;
  t: TranslationStrings;
  darkMode: boolean;
  onToggleTheme: () => void;
  onSave: (updates: {
    displayName: string;
    preferredLanguage: Language;
    gradeLevel: GradeLevel;
    stream: StudyStream;
    regionLanguage?: RegionLanguage;
    studyGoalHoursPerWeek: number;
    targetExamDate: string;
    notificationsEnabled: boolean;
  }) => Promise<void>;
}

export function SettingsView({
  profile,
  lang,
  t,
  darkMode,
  onToggleTheme,
  onSave,
}: SettingsViewProps) {
  const { showToast } = useToast();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [preferredLanguage, setPreferredLanguage] = useState<Language>(lang);
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>(getEffectiveGrade(profile));
  const [stream, setStream] = useState<StudyStream>(profile.stream);
  const [regionLanguage, setRegionLanguage] = useState<RegionLanguage>(
    profile.regionLanguage ?? 'om',
  );
  const [goalHours, setGoalHours] = useState(profile.studyGoalHoursPerWeek ?? 12);
  const [targetExamDate, setTargetExamDate] = useState(profile.targetExamDate || '2027-06-15');
  const [notificationsEnabled, setNotificationsEnabled] = useState(profile.notificationsEnabled);
  const [saving, setSaving] = useState(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [telegramLink, setTelegramLink] = useState<{ linked: boolean; telegram?: { firstName?: string; username?: string } } | null>(null);
  const [telegramBusy, setTelegramBusy] = useState(false);
  const [telegramError, setTelegramError] = useState<string | null>(null);

  const getTelegramInitData = () => {
    const telegram = (window as Window & { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp;
    return telegram?.initData || '';
  };

  const refreshTelegramLink = async () => {
    const user = auth.currentUser;
    if (!user) return;
    const token = await user.getIdToken();
    const response = await fetch('/api/telegram/account/link-status', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const result = await response.json() as { linked?: boolean; telegram?: { firstName?: string; username?: string }; error?: string };
    if (!response.ok) throw new Error(result.error || 'Could not load Telegram link status.');
    setTelegramLink({ linked: result.linked === true, telegram: result.telegram });
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      try { await refreshTelegramLink(); }
      catch { if (active) setTelegramError('Telegram account status could not be loaded.'); }
    })();
    return () => { active = false; };
  }, []);

  const changeTelegramLink = async (action: 'link' | 'unlink') => {
    setTelegramBusy(true);
    setTelegramError(null);
    try {
      const initData = getTelegramInitData();
      if (!initData) throw new Error('Open EthioEduPrep inside Telegram Mini App to link or unlink your Telegram account.');
      const user = auth.currentUser;
      if (!user) throw new Error('Please sign in to your student account first.');
      const token = await user.getIdToken();
      const response = await fetch(`/api/telegram/account/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ initData }),
        cache: 'no-store',
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || 'Telegram account update failed.');
      await refreshTelegramLink();
    } catch (error) {
      setTelegramError(error instanceof Error ? error.message : 'Telegram account update failed.');
    } finally {
      setTelegramBusy(false);
    }
  };
  const showStreams = isGradeWithStreams(gradeLevel);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorNotice(null);
    try {
      await onSave({
        displayName: displayName.trim() || profile.displayName,
        preferredLanguage,
        gradeLevel,
        stream,
        regionLanguage: showStreams ? undefined : regionLanguage,
        studyGoalHoursPerWeek: Math.max(1, Math.min(100, Number(goalHours) || 12)),
        targetExamDate,
        notificationsEnabled,
      });
      showToast({
        title: t.common.saved,
        description: 'Your study preferences have been updated.',
        variant: 'success',
      });
    } catch {
      setErrorNotice('Could not save your settings. Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6 animate-fade-up">
      <SectionHeader
        title={t.nav.settings}
        subtitle="Update your language preference, academic stream, study targets, and display theme."
      />

      <Card padding="lg">
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Telegram Account</h3>
            <p className="mt-1 text-sm text-[var(--text-muted)]">Link your Telegram identity to this Firebase student account. Your learning profile remains attached to one account.</p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 text-sm">
            {telegramLink?.linked
              ? <span>Linked to {telegramLink.telegram?.username ? `@${telegramLink.telegram.username}` : telegramLink.telegram?.firstName || 'Telegram account'}.</span>
              : <span>{telegramLink ? 'No Telegram account linked.' : 'Checking account link…'}</span>}
          </div>
          {telegramError && <ErrorBanner message={telegramError} />}
          <div className="flex flex-wrap gap-2">
            {telegramLink?.linked
              ? <Button type="button" variant="secondary" size="sm" loading={telegramBusy} disabled={telegramBusy} onClick={() => void changeTelegramLink('unlink')}>Unlink Telegram</Button>
              : <Button type="button" size="sm" loading={telegramBusy} disabled={telegramBusy} onClick={() => void changeTelegramLink('link')}>Link Telegram Account</Button>}
          </div>
          <p className="text-xs text-[var(--text-muted)]">For security, linking and unlinking require a recent Telegram Mini App verification and your signed-in Firebase session.</p>
        </div>
      </Card>

      <Card padding="lg">
        <form onSubmit={handleSubmit} className="space-y-5">
          <FormField label="Display Name" htmlFor="settings-name">
            <Input
              id="settings-name"
              type="text"
              required
              maxLength={120}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </FormField>

          <div>
            <span className="mb-2 block text-xs font-semibold text-[var(--text-secondary)]">
              Preferred Interface Language
            </span>
            <LanguageSelector
              value={preferredLanguage}
              onChange={setPreferredLanguage}
              compact={false}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Grade Level"
              htmlFor="settings-grade"
              helperText="Progress is kept separate per grade."
            >
              <Select
                id="settings-grade"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(Number(e.target.value) as GradeLevel)}
              >
                {GRADE_LEVELS.map((g) => (
                  <option key={g} value={g}>
                    Grade {g}{g === 9 ? ' (Math Pilot)' : ''}
                  </option>
                ))}
              </Select>
            </FormField>

            {showStreams ? (
              <FormField label="Educational Stream" htmlFor="settings-stream">
                <Select
                  id="settings-stream"
                  value={stream}
                  onChange={(e) => setStream(e.target.value as StudyStream)}
                >
                  <option value="natural">Natural Science</option>
                  <option value="social">Social Science</option>
                </Select>
              </FormField>
            ) : (
              <FormField
                label="Mother Tongue / Regional Track"
                htmlFor="settings-region-lang"
              >
                <Select
                  id="settings-region-lang"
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
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Weekly Target (hours)" htmlFor="settings-hours">
              <Input
                id="settings-hours"
                type="number"
                min={1}
                max={100}
                value={goalHours}
                onChange={(e) => setGoalHours(Number(e.target.value))}
                className="tabular-nums"
              />
            </FormField>
            <FormField label="Target Exam Date" htmlFor="settings-date">
              <Input
                id="settings-date"
                type="date"
                value={targetExamDate}
                onChange={(e) => setTargetExamDate(e.target.value)}
              />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(e) => setNotificationsEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--border-strong)] accent-emerald-500"
              />
              <span>Enable study reminder notifications</span>
            </label>

            <Button
              variant="secondary"
              size="sm"
              onClick={onToggleTheme}
              leftIcon={
                darkMode ? (
                  <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )
              }
            >
              {darkMode ? t.common.lightMode : t.common.darkMode}
            </Button>
          </div>

          {errorNotice && <ErrorBanner message={errorNotice} />}

          <div className="pt-1">
            <Button type="submit" loading={saving}>
              {saving ? 'Saving…' : t.common.save}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
