import { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA.ts';

const BANNER_DISMISS_KEY = 'eduprep-install-banner-dismissed-at';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function wasBannerRecentlyDismissed(): boolean {
  try {
    const raw = localStorage.getItem(BANNER_DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function PWAInstallButton({ label }: { label: string }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="btn-neu-secondary inline-flex min-h-[36px] items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
        <span>{label}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="btn-neu-secondary inline-flex min-h-[36px] items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
          <span>{label}</span>
        </button>
        {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} />}
      </>
    );
  }

  return null;
}

function IOSInstallModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Install EduPrep Ethiopia on iPhone or iPad"
    >
      <div className="glass-popover animate-slide-up w-full max-w-sm rounded-t-3xl p-6 sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
              Install EduPrep App (iOS)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94A3B8]">
              Study offline from your Home Screen
            </p>
          </div>
          <button
            type="button"
            aria-label="Close guide"
            onClick={onClose}
            className="btn-neu-secondary rounded-xl p-2"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ol className="mt-4 space-y-3 text-sm text-slate-700 dark:text-[#CBD5E1]">
          <li className="neu-well flex items-center gap-3 rounded-2xl p-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#10B981]/15 text-xs font-bold text-[#059669] dark:text-[#34D399]">
              1
            </span>
            <span>
              Tap the <Share className="mx-1 inline h-4 w-4 text-[#06B6D4]" aria-hidden="true" />
              <strong>Share</strong> button in Safari.
            </span>
          </li>
          <li className="neu-well flex items-center gap-3 rounded-2xl p-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#10B981]/15 text-xs font-bold text-[#059669] dark:text-[#34D399]">
              2
            </span>
            <span>
              Scroll down and tap <strong>Add to Home Screen</strong>.
            </span>
          </li>
          <li className="neu-well flex items-center gap-3 rounded-2xl p-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#10B981]/15 text-xs font-bold text-[#059669] dark:text-[#34D399]">
              3
            </span>
            <span>
              Tap <strong>Add</strong> — EduPrepET launches full-screen offline.
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="btn-neu-primary mt-5 min-h-[44px] w-full rounded-2xl py-2.5 text-sm font-semibold"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

export function PWAInstallBanner({
  hasBottomNav = false,
}: {
  hasBottomNav?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(wasBannerRecentlyDismissed);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(BANNER_DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  };

  return (
    <>
      <div
        role="region"
        aria-label="Install EduPrep App"
        className={`glass-popover fixed left-3 right-3 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border-[#10B981]/35 p-3 shadow-2xl animate-slide-up ${
          hasBottomNav ? 'bottom-[74px] lg:bottom-4 lg:right-4 lg:left-auto' : 'bottom-4'
        }`}
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#10B981] to-[#06B6D4] text-white shadow-md">
          <Smartphone className="h-5 w-5" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-slate-950 dark:text-[#F8FAFC]">
            Install EduPrep App
          </p>
          <p className="truncate text-[11px] text-slate-600 dark:text-[#94A3B8]">
            {isIOS ? 'Add to Home Screen for offline study' : 'Fast, free & works offline on Android'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isInstallable) {
              void install();
            } else {
              setShowIOSGuide(true);
            }
          }}
          className="btn-neu-primary shrink-0 min-h-[38px] rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
        >
          Install
        </button>

        <button
          type="button"
          aria-label="Dismiss install banner"
          onClick={handleDismiss}
          className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} />}
    </>
  );
}

export function OfflineIndicator({ message }: { message: string }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="glass-popover fixed bottom-20 lg:bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-50 flex items-center gap-2.5 rounded-2xl border-amber-400/40 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-400/35 dark:text-amber-200"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
