import React, { useState, useRef, useEffect } from 'react';
import { UserPlus, X, History, Check, Sparkles } from 'lucide-react';
import { filterSuggestions, removeSavedName, savePlayerNames } from '../utils/playerSuggestions';

export default function NameAutocompleteInput({
  value,
  onChange,
  onAdd,
  existingNames = [],
  placeholder = 'ابحث أو أضف اسم لاعب...',
  buttonColor = 'bg-slate-800 hover:bg-slate-700',
}) {
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const wrapperRef = useRef(null);

  const refreshSuggestions = (q) => {
    setSuggestions(filterSuggestions(q, existingNames));
  };

  useEffect(() => {
    refreshSuggestions(value);
  }, [value, existingNames.join('|')]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
    };
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = value.trim();
    if (!clean) return;
    savePlayerNames([clean]);
    onAdd(clean);
    onChange('');
  };

  const handlePick = (e, item) => {
    e.preventDefault();
    e.stopPropagation();
    if (item.alreadyAdded) return;
    savePlayerNames([item.name]);
    onAdd(item.name);
    onChange('');
  };

  const handleDeleteSuggestion = (e, name) => {
    e.preventDefault();
    e.stopPropagation();
    removeSavedName(name);
    refreshSuggestions(value);
  };

  const quickChips = suggestions.filter((s) => !s.alreadyAdded).slice(0, 16);

  return (
    <div ref={wrapperRef} className="relative space-y-2">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={value}
          onFocus={() => {
            setOpen(true);
            refreshSuggestions(value);
          }}
          onClick={() => {
            setOpen(true);
            refreshSuggestions(value);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="flex-1 px-3.5 py-2.5 rounded-2xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-rose-500"
        />
        <button
          type="submit"
          className={`px-4 py-2.5 rounded-2xl text-white text-xs font-bold flex items-center gap-1.5 transition shrink-0 ${buttonColor}`}
        >
          <UserPlus className="w-4 h-4" /> إضافة
        </button>
      </form>

      {/* Instant 1-tap quick add chips for saved players */}
      {quickChips.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap px-0.5">
          <span className="text-[10px] text-amber-300/90 font-bold flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> إضافة سريعة:
          </span>
          {quickChips.map((item) => (
            <button
              key={`chip_${item.name}`}
              type="button"
              onClick={(e) => handlePick(e, item)}
              className="px-2.5 py-1 rounded-xl bg-slate-800/90 hover:bg-emerald-600/30 border border-slate-700 hover:border-emerald-500/50 text-[11px] font-bold text-slate-200 transition active:scale-95"
            >
              + {item.name}
            </button>
          ))}
        </div>
      )}

      {open && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-[44px] z-40 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
          <div className="px-3 py-1.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between text-[10px] font-bold text-slate-400">
            <div className="flex items-center gap-1.5">
              <History className="w-3 h-3 text-amber-400" />
              <span>{value.trim() ? 'اقتراحات مطابقة (اضغط للإضافة فوراً):' : 'الأسماء المحفوظة (اضغط للإضافة فوراً):'}</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-slate-400 hover:text-white px-1"
            >
              إغلاق
            </button>
          </div>
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-800/60">
            {suggestions.map((item) => (
              <div
                key={item.name}
                onPointerDown={(e) => {
                  if (!item.alreadyAdded) {
                    // Use onClick/onPointerDown cleanly without blurring input prematurely
                    e.preventDefault();
                  }
                }}
                onClick={(e) => handlePick(e, item)}
                className={`px-3.5 py-2.5 flex items-center justify-between transition select-none ${
                  item.alreadyAdded
                    ? 'bg-slate-950/40 opacity-65 cursor-default'
                    : 'hover:bg-slate-800/80 active:bg-emerald-600/20 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white">{item.name}</span>
                  {item.alreadyAdded && (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] text-emerald-300 font-bold">
                      <Check className="w-2.5 h-2.5" /> مضاف بالغرفة
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => handleDeleteSuggestion(e, item.name)}
                  title="حذف من المقترحات"
                  className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-950"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
