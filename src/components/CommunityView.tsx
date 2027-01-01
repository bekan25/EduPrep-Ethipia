import { Award } from 'lucide-react';
import { TelegramCommunityPanel } from './TelegramCommunityPanel.tsx';
import type { TranslationStrings } from '../i18n/translations.ts';
import type { LeaderboardEntry, UserProfile } from '../shared/types.ts';
import { Card, SectionHeader } from './ui/index.ts';

interface CommunityViewProps {
  profile: UserProfile;
  t: TranslationStrings;
  leaderboard: LeaderboardEntry[];
  completedLessonsCount: number;
}

export function CommunityView({
  profile,
  t,
  leaderboard,
  completedLessonsCount,
}: CommunityViewProps) {
  const milestones = [
    {
      id: 'first-exam',
      title: 'First Timed Mock',
      detail: 'Complete 1 server-graded CBT exam.',
      unlocked: profile.examsCompleted >= 1,
    },
    {
      id: 'lesson-starter',
      title: 'Consistent Reader',
      detail: 'Complete 2 structured LMS lessons.',
      unlocked: completedLessonsCount >= 2,
    },
    {
      id: 'points-200',
      title: 'Focused Scholar',
      detail: 'Earn 200 or more learning points.',
      unlocked: profile.points >= 200,
    },
    {
      id: 'streak-7',
      title: '7-Day Study Streak',
      detail: 'Maintain active study momentum for 7 days.',
      unlocked: profile.streak >= 7,
    },
  ];

  return (
    <div className="space-y-6 animate-fade-up">
      <SectionHeader
        title={t.nav.community}
        subtitle="Track achievements and privacy-safe rankings. Student emails and private data are never shown publicly."
      />

      <TelegramCommunityPanel />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {milestones.map((m) => (
          <Card
            key={m.id}
            padding="md"
            className={m.unlocked ? 'border-[var(--amber-border)]' : ''}
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] ${
                  m.unlocked
                    ? 'badge-amber'
                    : 'bg-[var(--bg-surface-muted)] text-[var(--text-muted)]'
                }`}
              >
                <Award className="h-5 w-5" aria-hidden="true" />
              </div>
              <span
                className={`text-xs font-semibold ${
                  m.unlocked ? 'text-[var(--amber-text)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {m.unlocked ? 'Unlocked' : 'Locked'}
              </span>
            </div>
            <h2 className="mt-3.5 text-sm font-semibold text-[var(--text-primary)]">{m.title}</h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{m.detail}</p>
          </Card>
        ))}
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-xs font-medium text-[var(--text-muted)]">
              <tr>
                <th className="px-5 py-3.5">Rank</th>
                <th className="px-5 py-3.5">Student</th>
                <th className="px-5 py-3.5">Stream</th>
                <th className="px-5 py-3.5 text-right">Exams</th>
                <th className="px-5 py-3.5 text-right">Streak</th>
                <th className="px-5 py-3.5 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {leaderboard.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-sm text-[var(--text-muted)]"
                  >
                    No ranking entries yet. Complete a mock exam to earn points.
                  </td>
                </tr>
              ) : (
                leaderboard.map((entry, idx) => (
                  <tr
                    key={entry.userId}
                    className={
                      entry.userId === profile.uid
                        ? 'bg-[var(--success-bg)] font-semibold'
                        : 'hover:bg-[var(--bg-surface-muted)] transition-colors'
                    }
                  >
                    <td className="px-5 py-3.5 font-mono text-xs text-[var(--text-muted)] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-5 py-3.5 text-[var(--text-primary)]">
                      {entry.displayName}
                      {entry.userId === profile.uid ? ' (You)' : ''}
                    </td>
                    <td className="px-5 py-3.5 text-xs capitalize text-[var(--text-muted)]">
                      {entry.stream}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-[var(--text-secondary)] tabular-nums">
                      {entry.examsCompleted}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-[var(--amber-text)] tabular-nums">
                      {entry.streak}d
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-bold text-[var(--text-accent)] tabular-nums">
                      {entry.points}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
