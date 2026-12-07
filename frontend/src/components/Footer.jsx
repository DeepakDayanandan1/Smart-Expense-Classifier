import React from 'react';
import { ArrowUp, Cookie } from 'lucide-react';

export default function Footer() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCookieSettings = () => {
    window.dispatchEvent(new CustomEvent('open-cookie-settings'));
  };

  return (
    <footer className="mt-16 border-t border-[#E8E3D9] bg-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-center sm:text-left">
          <span className="font-serif font-semibold text-base text-[#182230]">Finora</span>
          <span className="text-stone-300">•</span>
          <span>A Smarter Era of Money Management. Every Expense, Under Control.</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={openCookieSettings}
            className="inline-flex items-center gap-1.5 text-stone-600 hover:text-[#182230] px-3 py-1.5 rounded-lg border border-[#E5DFD3] hover:bg-[#FAF8F4] transition"
          >
            <Cookie className="w-3.5 h-3.5 text-[#9A7029]" />
            <span>Cookie Preferences</span>
          </button>

          <button
            type="button"
            onClick={scrollToTop}
            className="inline-flex items-center gap-1 text-stone-600 hover:text-[#182230] px-3 py-1.5 rounded-lg border border-[#E5DFD3] hover:bg-[#FAF8F4] transition"
          >
            <span>Top</span>
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </footer>
  );
}
