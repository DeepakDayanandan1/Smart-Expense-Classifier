import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

/**
 * Classy custom dropdown replacing plain browser <select> elements.
 * Supports string options or { value, label, sublabel, badge } objects.
 */
export default function SelectDropdown({
  value,
  onChange,
  options = [],
  placeholder = 'Select an option',
  className = '',
  size = 'md'
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const normalized = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );

  const selected = normalized.find((opt) => String(opt.value) === String(value));

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const paddingClass = size === 'sm' ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-sm';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`w-full ${paddingClass} rounded-xl border bg-white text-left flex items-center justify-between gap-2 transition-all shadow-2xs ${
          open
            ? 'border-gold-500 ring-2 ring-gold-500/15'
            : 'border-[#DDD7CC] hover:border-[#C7BFA9]'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selected?.badge && (
            <span className="w-5 h-5 rounded-md bg-[#F4EBD6] text-[#7D591E] text-[11px] font-semibold flex items-center justify-center shrink-0">
              {selected.badge}
            </span>
          )}
          <span className={`truncate ${selected ? 'text-[#182230] font-medium' : 'text-stone-400'}`}>
            {selected ? selected.label : placeholder}
          </span>
        </span>

        <ChevronDown
          className={`w-4 h-4 text-stone-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-gold-600' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-1.5 z-50 bg-white border border-[#E5DFD3] rounded-xl shadow-xl shadow-stone-900/10 py-1.5 max-h-60 overflow-y-auto"
        >
          {normalized.map((opt) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                  isSelected
                    ? 'bg-[#FBF7EE] text-[#182230] font-medium'
                    : 'text-stone-700 hover:bg-[#FAF8F4]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {opt.badge && (
                    <span
                      className={`w-5 h-5 rounded-md text-[11px] font-semibold flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#182230] text-white'
                          : 'bg-[#F3EFE7] text-stone-700'
                      }`}
                    >
                      {opt.badge}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block text-sm truncate">{opt.label}</span>
                    {opt.sublabel && (
                      <span className="block text-[11px] text-stone-400 truncate">
                        {opt.sublabel}
                      </span>
                    )}
                  </span>
                </span>

                {isSelected && <Check className="w-4 h-4 text-gold-600 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
