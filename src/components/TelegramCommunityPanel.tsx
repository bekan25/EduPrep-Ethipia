import { useEffect, useState } from 'react';
import { ExternalLink, MessageCircle, Send, Users, Smartphone, LoaderCircle } from 'lucide-react';
import { Card } from './ui/index.ts';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData: string;
        ready: () => void;
        expand: () => void;
      };
    };
  }
}

interface TelegramConfig {
  botUrl: string | null;
  channelUrl: string | null;
  groupUrl: string | null;
  miniAppUrl: string | null;
  configured: boolean;
}

const emptyConfig: TelegramConfig = {
  botUrl: null,
  channelUrl: null,
  groupUrl: null,
  miniAppUrl: null,
  configured: false,
};

const items = [
  {
    key: 'botUrl' as const,
    title: 'Telegram Bot',
    description: 'Get study links, commands, and quick help directly in Telegram.',
    action: 'Open bot',
    icon: MessageCircle,
    accent: 'from-sky-500/20 to-cyan-500/5',
  },
  {
    key: 'channelUrl' as const,
    title: 'Official Channel',
    description: 'Receive exam notices, new materials, and platform announcements.',
    action: 'Join channel',
    icon: Send,
    accent: 'from-blue-500/20 to-indigo-500/5',
  },
  {
    key: 'groupUrl' as const,
    title: 'Student Group',
    description: 'Discuss lessons and ask questions with the student community.',
    action: 'Join group',
    icon: Users,
    accent: 'from-emerald-500/20 to-teal-500/5',
  },
  {
    key: 'miniAppUrl' as const,
    title: 'EthioEduPrep Mini App',
    description: 'Open the learning platform inside Telegram without switching apps.',
    action: 'Open Mini App',
    icon: Smartphone,
    accent: 'from-violet-500/20 to-fuchsia-500/5',
  },
];

export function TelegramCommunityPanel() {
  const [config, setConfig] = useState<TelegramConfig>(emptyConfig);
  const [loading, setLoading] = useState(true);
  const [miniAppVerified, setMiniAppVerified] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/telegram/config')
      .then(async (response) => {
        if (!response.ok) throw new Error('Telegram settings are unavailable.');
        return (await response.json()) as TelegramConfig;
      })
      .then((data) => {
        if (active) setConfig(data);
      })
      .catch(() => {
        if (active) setConfig(emptyConfig);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const open = (url: string | null) => {
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-accent)]">Stay connected</p>
          <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">EthioEduPrep on Telegram</h2>
          <p className="mt-1 max-w-2xl text-sm text-[var(--text-muted)]">
            Learn together, get important updates, and open your learning space inside Telegram.
          </p>
        </div>
        {loading && <LoaderCircle className="h-4 w-4 animate-spin text-[var(--text-muted)]" aria-label="Loading Telegram links" />}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => {
          const Icon = item.icon;
          const url = config[item.key];
          return (
            <Card key={item.key} padding="md" className={`relative overflow-hidden border border-[var(--border-subtle)] bg-gradient-to-br ${item.accent}`}>
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-surface)] text-[var(--text-accent)] shadow-sm">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-[var(--text-primary)]">{item.title}</h3>
                  <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{item.description}</p>
                  <button
                    type="button"
                    disabled={!url}
                    onClick={() => open(url)}
                    className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)] shadow-sm transition hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {item.action}
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {miniAppVerified === true && (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">Telegram Mini App launch verified securely.</p>
      )}
      {miniAppVerified === false && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">Telegram launch could not be verified. Sign in normally and reopen from the official bot.</p>
      )}

      {!config.configured && (
        <p className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-3 text-xs leading-5 text-[var(--text-muted)]">
          Telegram links will appear here after the bot username, channel URL, group URL, and Mini App URL are configured in the server environment. No placeholder links are shown.
        </p>
      )}
    </section>
  );
}
