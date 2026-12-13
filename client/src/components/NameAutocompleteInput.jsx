import React, { useState, useRef, useEffect } from 'react';
import { UserPlus, X, History, Check } from 'lucide-react';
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
    if (open) refreshSuggestions(value);
  }, [value, open, existingNames.join('|')]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = value.trim();
    if (!clean) return;
    savePlayerNames([clean]);
    onAdd(clean);
    onChange('');
    refreshSuggestions('');
  };

  const handlePick = (item) => {
    if (item.alreadyAdded) return;
    savePlayerNames([item.name]);
    onAdd(item.name);
    onChange('');
    refreshSuggestions('');
  };

  const handleDeleteSuggestion = (e, name) => {
    e.stopPropagation();
    removeSavedName(name);
    refreshSuggestions(value);
  };

  return (
    <div ref={wrapperRef} className="relative">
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

      {open && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
          <div className="px-3 py-1.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between text-[10px] font-bold text-slate-400">
            <div className="flex items-center gap-1.5">
              <History className="w-3 h-3 text-amber-400" />
              <span>{value.trim() ? 'اقتراحات مطابقة:' : 'الأسماء المحفوظة (اضغط للإضافة):'}</span>
            </div>
            <span>{suggestions.length}</span>
          </div>
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-800/60">
            {suggestions.map((item) => (
              <div
                key={item.name}
                onClick={() => handlePick(item)}
                className={`px-3.5 py-2.5 flex items-center justify-between transition ${
                  item.alreadyAdded
                    ? 'bg-slate-950/40 opacity-65 cursor-default'
                    : 'hover:bg-slate-800/80 cursor-pointer'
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
