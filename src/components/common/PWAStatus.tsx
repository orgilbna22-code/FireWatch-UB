import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, WifiOff, X } from 'lucide-react';
import { useLastLiveMs } from '../../utils/lastLive';
import { applyUpdate, pendingUpdate, SW_UPDATE_EVENT } from '../../utils/swUpdate';
import { Language } from '../../types';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  language: Language;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ language }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-[#FF633C] text-white text-[11px] font-mono font-bold transition-colors border border-white/15"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        {language === 'mn' ? 'Апп суулгах' : 'Install App'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-mono font-bold transition-colors border border-white/15"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          {language === 'mn' ? 'iPhone дээр суулгах' : 'Install on iOS'}
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[1300] flex items-center justify-center bg-[#0B124D]/75 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label={language === 'mn' ? 'iPhone дээр суулгах заавар' : 'Install on iPhone / iPad'}
          >
            <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-[#0B124D] shadow-2xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">
                  {language === 'mn' ? 'Дэлгэцэнд нэмэх (iOS Safari)' : 'Add to Home Screen (iOS Safari)'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={language === 'mn' ? 'Хаах' : 'Close'}
                  className="p-1 rounded-full hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#4A5068] leading-relaxed">
                {language === 'mn'
                  ? '1. Safari хөтчийн доод хэсгийн Share товчийг дарна уу. 2. "Add to Home Screen" сонголтыг дарна уу.'
                  : '1. Tap the Share button in Safari. 2. Scroll down and tap Add to Home Screen.'}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-xl bg-[#0B124D] text-white text-xs font-bold"
              >
                {language === 'mn' ? 'Ойлголоо' : 'Got it'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

/** Minutes since `ms`, re-rendered every 30 s (for "updated N min ago"). */
export function useMinutesAgo(ms: number | null | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);
  if (!ms) return null;
  return Math.max(0, Math.round((now - ms) / 60000));
}

export function agoText(min: number | null, isMn: boolean): string {
  if (min == null) return isMn ? 'хугацаа тодорхойгүй' : 'time unknown';
  if (min < 1) return isMn ? 'дөнгөж сая' : 'just now';
  if (min < 60) return isMn ? `${min} мин өмнө` : `${min} min ago`;
  const h = Math.round(min / 60);
  return isMn ? `${h} цагийн өмнө` : `${h} h ago`;
}

export const OfflineIndicator: React.FC<{ language: Language }> = ({ language }) => {
  const isOnline = useOnlineStatus();
  const lastMs = useLastLiveMs();
  const ago = useMinutesAgo(lastMs);
  if (isOnline) return null;
  const isMn = language === 'mn';
  return (
    <div role="status" aria-live="polite" className="fw-toast fw-toast--warn">
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>
        <b>{isMn ? 'Офлайн' : 'Offline'}</b>
        {' — '}
        {lastMs
          ? isMn
            ? `сүүлд мэдэгдсэн эрсдэл (${agoText(ago, true)}). Шинэ мэдээ ирэхгүй.`
            : `last-known risk (${agoText(ago, false)}). No new updates.`
          : isMn
          ? 'кэшилсэн апп. Эрсдэлийн шинэ мэдээ алга.'
          : 'cached app. No fresh risk data.'}
      </span>
    </div>
  );
};

/** "New version" toast — the SW waits for this click (see utils/swUpdate). */
export const UpdateToast: React.FC<{ language: Language }> = ({ language }) => {
  const [show, setShow] = useState(pendingUpdate);
  useEffect(() => {
    const on = () => setShow(true);
    window.addEventListener(SW_UPDATE_EVENT, on);
    return () => window.removeEventListener(SW_UPDATE_EVENT, on);
  }, []);
  if (!show) return null;
  const isMn = language === 'mn';
  return (
    <div role="status" aria-live="polite" className="fw-toast">
      <RefreshCw className="w-4 h-4 shrink-0 text-[var(--fw-accent)]" aria-hidden="true" />
      <span className="flex-1">{isMn ? 'Шинэ хувилбар бэлэн боллоо.' : 'A new version is ready.'}</span>
      <button type="button" className="fw-btn fw-btn--primary !min-h-9 !px-3 text-xs" onClick={applyUpdate}>
        {isMn ? 'Шинэчлэх' : 'Refresh'}
      </button>
      <button type="button" className="fw-btn fw-icon-btn !w-9 !h-9 !min-h-9" onClick={() => setShow(false)} aria-label={isMn ? 'Дараа' : 'Later'}>
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

const INSTALL_SNOOZE_KEY = 'fw_install_snooze_until';
export const ENGAGED_EVENT = 'fw-engaged';

/**
 * Custom install prompt, shown only after real engagement (an area was opened,
 * or 45 s of use), never on first paint, snoozed 14 days on dismiss.
 * Android/desktop → native prompt; iOS → short Share → Add to Home Screen guide.
 */
export const InstallPrompt: React.FC<{ language: Language }> = ({ language }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [engaged, setEngaged] = useState(false);
  const [hidden, setHidden] = useState(() => {
    try {
      return Number(localStorage.getItem(INSTALL_SNOOZE_KEY) ?? 0) > Date.now();
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const on = () => setEngaged(true);
    const t = window.setTimeout(on, 45000);
    window.addEventListener(ENGAGED_EVENT, on);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener(ENGAGED_EVENT, on);
    };
  }, []);
  const isMn = language === 'mn';
  if (isInstalled || hidden || !engaged || (!isInstallable && !isIOS)) return null;
  const snooze = () => {
    try {
      localStorage.setItem(INSTALL_SNOOZE_KEY, String(Date.now() + 14 * 864e5));
    } catch {
      /* ignore */
    }
    setHidden(true);
  };
  return (
    <div role="dialog" aria-label={isMn ? 'Апп суулгах' : 'Install app'} className="fw-toast fw-install">
      <img src="/pwa-192x192.png" alt="" width={40} height={40} className="rounded-[11px] shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="font-bold fw-text text-sm leading-tight">{isMn ? 'FIREWATCH-ийг утсандаа суулгах' : 'Install FIREWATCH'}</p>
        <p className="text-xs fw-text-2 leading-snug mt-0.5">
          {isIOS && !isInstallable
            ? isMn
              ? 'Safari → Share → "Add to Home Screen". Офлайн ч нээгдэнэ.'
              : 'Safari → Share → "Add to Home Screen". Opens offline too.'
            : isMn
            ? 'Нэг товшилтоор нээгдэж, офлайн үед сүүлийн эрсдэлийг харуулна.'
            : 'One tap to open; shows the last-known risk when offline.'}
        </p>
      </div>
      {isInstallable && (
        <button
          type="button"
          className="fw-btn fw-btn--primary !min-h-9 !px-3 text-xs"
          onClick={async () => {
            const ok = await install();
            if (!ok) snooze();
          }}
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          {isMn ? 'Суулгах' : 'Install'}
        </button>
      )}
      <button type="button" className="fw-btn fw-icon-btn !w-9 !h-9 !min-h-9" onClick={snooze} aria-label={isMn ? 'Одоо биш' : 'Not now'}>
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
