import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import { Skull, CheckCircle2, WifiOff, HeartPulse, UserX } from 'lucide-react';
import { getRoleInfo } from '../data/roles';

export default function PlayerList({
  players = [],
  isHost = false,
  selectable = false,
  selectedId = null,
  selectedIds = [],
  onSelect,
  onDoubleSelect,
  voteCounts = {},
  onHostToggleAlive,
  onHostKick,
  showReadyStatus = false,
}) {
  const tapTimerRef = useRef(null);
  const lastTapIdRef = useRef(null);

  const handleCardTap = (playerId) => {
    if (!onSelect) return;
    if (!onDoubleSelect) {
      onSelect(playerId);
      return;
    }
    // Single tap (+1) vs Double tap (-1) detector
    if (tapTimerRef.current && lastTapIdRef.current === playerId) {
      clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
      lastTapIdRef.current = null;
      onDoubleSelect(playerId);
    } else {
      if (tapTimerRef.current) {
        clearTimeout(tapTimerRef.current);
      }
      lastTapIdRef.current = playerId;
      tapTimerRef.current = setTimeout(() => {
        tapTimerRef.current = null;
        lastTapIdRef.current = null;
        onSelect(playerId);
      }, 240);
    }
  };
  const alivePlayers = players.filter((p) => p.alive);
  const deadPlayers = players.filter((p) => !p.alive);

  const renderCard = (p) => {
    const role = p.role ? getRoleInfo(p.role) : null;
    const isSelected = selectedId === p.id || selectedIds.includes(p.id);
    const votes = voteCounts[p.id] || 0;
    const canClick = selectable && p.alive;

    return (
      <motion.div
        key={p.id}
        layout
        whileTap={canClick ? { scale: 0.97 } : undefined}
        onClick={() => canClick && handleCardTap(p.id)}
        className={`relative rounded-2xl p-3 border transition-all flex items-center justify-between gap-2 ${
          !p.alive
            ? 'bg-slate-950/60 border-slate-800/70 opacity-60'
            : isSelected
            ? 'bg-rose-600/20 border-rose-500 shadow-lg shadow-rose-900/30 cursor-pointer'
            : canClick
            ? 'bg-slate-900/90 border-slate-800 hover:border-slate-600 cursor-pointer'
            : 'bg-slate-900/80 border-slate-800/90'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-base shrink-0 ${
              !p.alive
                ? 'bg-slate-800 text-slate-500'
                : isSelected
                ? 'bg-rose-500 text-white'
                : 'bg-slate-800 text-slate-200'
            }`}
          >
            {!p.alive ? <Skull className="w-5 h-5" /> : role ? role.emoji : p.name.slice(0, 1)}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className={`font-bold text-sm truncate ${!p.alive ? 'line-through text-slate-400' : 'text-white'}`}>
                {p.name}
              </span>
              {p.isMe && (
                <span className="px-1.5 py-0.5 rounded-md bg-indigo-500/25 text-indigo-300 text-[10px] font-bold">
                  أنت
                </span>
              )}
              {p.silenced && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                  🔇 مكتوم
                </span>
              )}
              {p.isMafiaAlly && (
                <span className="px-1.5 py-0.5 rounded-md bg-rose-500/25 text-rose-300 text-[10px] font-bold">
                  شريكك
                </span>
              )}
              {!p.connected && !isHost && (
                <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" title="غير متصل مؤقتاً" />
              )}
            </div>

            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              {role && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${role.badge}`}>
                  {role.name}
                </span>
              )}
              {showReadyStatus && p.readySeen && (
                <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-3 h-3" /> شاف دوره
                </span>
              )}
              {isHost && !p.connected && (
                <span className="text-[10px] text-amber-400">غير متصل</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {votes > 0 && (
            <span className="px-2.5 py-1 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-black">
              {votes} صوت
            </span>
          )}

          {isHost && onHostToggleAlive && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onHostToggleAlive(p.id);
              }}
              title={p.alive ? 'إقصاء يدوي' : 'إحياء اللاعب'}
              className={`p-2 rounded-xl border transition ${
                p.alive
                  ? 'bg-slate-800/80 border-slate-700 text-rose-400 hover:bg-rose-500/20'
                  : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/25'
              }`}
            >
              {p.alive ? <Skull className="w-4 h-4" /> : <HeartPulse className="w-4 h-4" />}
            </button>
          )}

          {isHost && onHostKick && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onHostKick(p.id);
              }}
              title="طرد من الغرفة"
              className="p-2 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 transition"
            >
              <UserX className="w-4 h-4" />
            </button>
          )}
        </div>
      </motion.div>
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between mb-2 px-1">
          <span className="text-xs font-bold text-emerald-400">
            الأحياء ({alivePlayers.length})
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {alivePlayers.map(renderCard)}
        </div>
      </div>

      {deadPlayers.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-xs font-bold text-slate-500">
              المستبعدون / الأموات ({deadPlayers.length})
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {deadPlayers.map(renderCard)}
          </div>
        </div>
      )}
    </div>
  );
}
