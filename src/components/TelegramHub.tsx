import { useEffect, useState } from 'react';
import { ExternalLink, LoaderCircle, MessageCircle, Send, Smartphone, Users } from 'lucide-react';
import { Card } from './ui/index.ts';

interface TelegramConfig {
  botUrl: string | null;
  channelUrl: string | null;
  groupUrl: string | null;
  miniAppUrl: string | null;
  configured: boolean;
}
const empty: TelegramConfig = { botUrl: null, channelUrl: null, groupUrl: null, miniAppUrl: null, configured: false };
const links = [
  { key: 'botUrl' as const, title: 'Telegram Bot', detail: 'Quick help, commands, and study shortcuts.', action: 'Open bot', Icon: MessageCircle, tint: 'from-sky-500/20 to-cyan-500/5' },
  { key: 'channelUrl' as const, title: 'Official Channel', detail: 'Exam notices, new resources, and announcements.', action: 'Join channel', Icon: Send, tint: 'from-blue-500/20 to-indigo-500/5' },
  { key: 'groupUrl' as const, title: 'Student Group', detail: 'Discuss lessons with the learning community.', action: 'Join group', Icon: Users, tint: 'from-emerald-500/20 to-teal-500/5' },
  { key: 'miniAppUrl' as const, title: 'EthioEduPrep Mini App', detail: 'Open the learning platform inside Telegram.', action: 'Open Mini App', Icon: Smartphone, tint: 'from-violet-500/20 to-fuchsia-500/5' },
];

export function TelegramHub() {
  const [config, setConfig] = useState<TelegramConfig>(empty);
  const [loading, setLoading] = useState(true);
  const [launchStatus, setLaunchStatus] = useState<'idle' | 'verified' | 'invalid'>('idle');

  useEffect(() => {
    let active = true;
    const webApp = window.Telegram?.WebApp;
    if (webApp) {
      webApp.ready();
      webApp.expand();
      if (webApp.initData) {
        fetch('/api/telegram/mini-app/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ initData: webApp.initData }),
        }).then((response) => {
          if (active) setLaunchStatus(response.ok ? 'verified' : 'invalid');
        }).catch(() => {
          if (active) setLaunchStatus('invalid');
        });
      }
    }
    fetch('/api/telegram/config')
      .then(async (response) => {
        if (!response.ok) throw new Error('Telegram config unavailable');
        return await response.json() as TelegramConfig;
      })
      .then((data) => { if (active) setConfig(data); })
      .catch(() => { if (active) setConfig(empty); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const open = (url: string | null) => {
    if (!url) return;
    if (window.Telegram?.WebApp && url.startsWith('https://t.me/')) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <section className="telegram-hub space-y-5">
      <div className="telegram-hub__hero flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-accent)]">Stay connected</p>
          <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">EthioEduPrep on Telegram</h2>
          <p className="mt-1 max-w-2xl text-sm text-[var(--text-muted)]">Learning, announcements, and student community — together in Telegram.</p>
        </div>
        {loading && <LoaderCircle className="h-4 w-4 animate-spin text-[var(--text-muted)]" aria-label="Loading Telegram links" />}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {links.map(({ key, title, detail, action, Icon, tint }) => {
          const url = config[key];
          return (
            <Card key={key} padding="md" className={`telegram-hub__card h-full border border-[var(--border-subtle)] bg-gradient-to-br ${tint}`}>
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-accent)] shadow-sm">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-[var(--text-primary)]">{title}</h3>
                  <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{detail}</p>
                  <button type="button" disabled={!url} onClick={() => open(url)}
                    className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)] shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-accent)] disabled:cursor-not-allowed disabled:opacity-40">
                    {action}<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {launchStatus === 'verified' && <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">Telegram Mini App launch verified.</p>}
      {launchStatus === 'invalid' && <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">Telegram launch verification failed. Please reopen this app from the official bot.</p>}
      {!config.configured && <p className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-3 text-xs leading-5 text-[var(--text-muted)]">Telegram links will become available after the bot, channel, group, and Mini App settings are added to the server environment. No fake links are displayed.</p>}
    </section>
  );
}
