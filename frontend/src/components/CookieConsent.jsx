import React, { useState, useEffect } from 'react';
import { Cookie, ShieldCheck, Sliders, X, Check } from 'lucide-react';

const STORAGE_KEY = 'sec_cookie_consent';
const COOKIE_NAME = 'sec_cookie_consent';

export function getCookieConsent() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);

    const cookieMatch = document.cookie
      .split('; ')
      .find((row) => row.startsWith(`${COOKIE_NAME}=`));
    if (cookieMatch) {
      return JSON.parse(decodeURIComponent(cookieMatch.split('=')[1]));
    }
  } catch {
    // ignore parse errors
  }
  return null;
}

function persistConsent(consent) {
  const payload = {
    essential: true,
    preferences: Boolean(consent.preferences),
    analytics: Boolean(consent.analytics),
    updatedAt: new Date().toISOString()
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }

  try {
    const maxAge = 60 * 60 * 24 * 180; // 180 days
    const encoded = encodeURIComponent(JSON.stringify(payload));
    document.cookie = `${COOKIE_NAME}=${encoded}; path=/; max-age=${maxAge}; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }

  window.dispatchEvent(new CustomEvent('cookie-consent-updated', { detail: payload }));
  return payload;
}

export default function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [preferences, setPreferences] = useState(true);
  const [analytics, setAnalytics] = useState(false);

  useEffect(() => {
    const existing = getCookieConsent();
    if (!existing) {
      const timer = setTimeout(() => setVisible(true), 400);
      return () => clearTimeout(timer);
    } else {
      setPreferences(Boolean(existing.preferences));
      setAnalytics(Boolean(existing.analytics));
    }
  }, []);

  useEffect(() => {
    const handleOpenSettings = () => {
      const existing = getCookieConsent();
      if (existing) {
        setPreferences(Boolean(existing.preferences));
        setAnalytics(Boolean(existing.analytics));
      }
      setShowDetails(true);
      setVisible(true);
    };

    window.addEventListener('open-cookie-settings', handleOpenSettings);
    return () => window.removeEventListener('open-cookie-settings', handleOpenSettings);
  }, []);

  const handleAcceptAll = () => {
    setPreferences(true);
    setAnalytics(true);
    persistConsent({ preferences: true, analytics: true });
    setVisible(false);
    setShowDetails(false);
  };

  const handleEssentialOnly = () => {
    setPreferences(false);
    setAnalytics(false);
    persistConsent({ preferences: false, analytics: false });
    try {
      localStorage.removeItem('sec_currency_symbol');
    } catch {
      // ignore
    }
    setVisible(false);
    setShowDetails(false);
  };

  const handleSaveCustom = () => {
    persistConsent({ preferences, analytics });
    if (!preferences) {
      try {
        localStorage.removeItem('sec_currency_symbol');
      } catch {
        // ignore
      }
    }
    setVisible(false);
    setShowDetails(false);
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie preferences"
      className="fixed bottom-3 inset-x-3 sm:bottom-5 sm:right-5 sm:left-auto z-50 sm:max-w-md w-auto"
    >
      <div className="bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-2xl shadow-xl shadow-slate-900/10 p-4 sm:p-5 space-y-3.5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-50 border border-brand-200/70 flex items-center justify-center text-brand-600 shrink-0">
              <Cookie className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 leading-tight">
                Cookie Preferences
              </h4>
              <p className="text-[11px] font-mono text-slate-400">
                Privacy & Local Storage
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setVisible(false)}
            aria-label="Dismiss cookie banner"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          We use essential cookies for API security and optional storage to remember your currency symbol and OCR diagnostics.
        </p>

        {/* Expandable Preferences */}
        {showDetails && (
          <div className="space-y-2 pt-1 border-t border-slate-100">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/60">
              <div className="pr-3">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Essential
                </p>
                <p className="text-[11px] text-slate-500">
                  Required for receipt scanning and security.
                </p>
              </div>
              <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0">
                Always On
              </span>
            </div>

            <label className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-slate-200/80 cursor-pointer hover:bg-slate-50/70 transition">
              <div className="pr-3">
                <p className="text-xs font-bold text-slate-800">Preferences</p>
                <p className="text-[11px] text-slate-500">
                  Saves selected currency ({'₹ / $ / € / £'}) across visits.
                </p>
              </div>
              <input
                type="checkbox"
                checked={preferences}
                onChange={(e) => setPreferences(e.target.checked)}
                className="w-4 h-4 accent-brand-600 rounded cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-slate-200/80 cursor-pointer hover:bg-slate-50/70 transition">
              <div className="pr-3">
                <p className="text-xs font-bold text-slate-800">Diagnostics</p>
                <p className="text-[11px] text-slate-500">
                  Helps measure OCR & model latency locally.
                </p>
              </div>
              <input
                type="checkbox"
                checked={analytics}
                onChange={(e) => setAnalytics(e.target.checked)}
                className="w-4 h-4 accent-brand-600 rounded cursor-pointer shrink-0"
              />
            </label>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowDetails((prev) => !prev)}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-slate-100 transition"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{showDetails ? 'Hide Options' : 'Customize'}</span>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleEssentialOnly}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition active:scale-95"
            >
              Essential Only
            </button>

            {showDetails ? (
              <button
                type="button"
                onClick={handleSaveCustom}
                className="px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-sm shadow-blue-500/20 flex items-center gap-1 transition active:scale-95"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save Choices</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAcceptAll}
                className="px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-sm shadow-blue-500/20 transition active:scale-95"
              >
                Accept All
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
