import React, { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Skull, CheckCircle2, WifiOff, HeartPulse, UserX, Smartphone } from 'lucide-react';
import { ROLES, ROLE_ORDER, getRoleInfo } from '../data/roles';

export default function PlayerList({
  players = [],
  isHost = false,
  selectable = false,
  selectedId = null,
  selectedIds = [],
  onSelect,
  onDoubleSelect,
  voteCounts = {},
  mobileVoters = {},
  majorityNeeded = 0,
  onHostToggleAlive,
  onHostKick,
  onPinRole,
  showReadyStatus = false,
  largeFinalView = false,
}) {
  const tapTimerRef = useRef(null);
  const lastTapIdRef = useRef(null);
  const [tapFeedback, setTapFeedback] = useState(null);

  const showFlash = (id, text, positive) => {
    setTapFeedback({ id, text, positive, key: Date.now() });
    setTimeout(() => {
      setTapFeedback((curr) => (curr && curr.id === id ? null : curr));
    }, 650);
  };

  const handleCardTap = (playerId) => {
    if (!onSelect) return;
    if (!onDoubleSelect) {
      onSelect(playerId);
      return;
    }
    if (tapTimerRef.current && lastTapIdRef.current === playerId) {
      clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
      lastTapIdRef.current = null;
      showFlash(playerId, '-1 صوت', false);
      onDoubleSelect(playerId);
    } else {
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
      lastTapIdRef.current = playerId;
      tapTimerRef.current = setTimeout(() => {
        tapTimerRef.current = null;
        lastTapIdRef.current = null;
        showFlash(playerId, '+1 صوت', true);
        onSelect(playerId);
      }, 250);
    }
  };

  const alivePlayers = players.filter((p) => p.alive);
  const deadPlayers = players.filter((p) => !p.alive);

  const renderCard = (p) => {
    const role = p.role ? getRoleInfo(p.role) : null;
    const isSelected = selectedId === p.id || selectedIds.includes(p.id);
    const votes = voteCounts[p.id] || 0;
    const votersForPlayer = mobileVoters[p.id] || [];
    const canClick = selectable && p.alive;
    const reachedMajority = majorityNeeded > 0 && votes >= majorityNeeded;
    const votePct = majorityNeeded > 0 ? Math.min(100, Math.round((votes / majorityNeeded) * 100)) : 0;

    return (
      <motion.div
        key={p.id}
        layout
        whileTap={canClick ? { scale: 0.96 } : undefined}
        onClick={() => canClick && handleCardTap(p.id)}
        className={`relative rounded-2xl border transition-all overflow-hidden select-none flex flex-col justify-between ${
          largeFinalView ? 'p-3.5' : 'p-2.5'
        } ${
          !p.alive
            ? 'bg-slate-950/70 border-slate-800/70 opacity-70'
            : reachedMajority
            ? 'bg-rose-950/55 border-rose-500 shadow-lg shadow-rose-900/40 cursor-pointer'
            : isSelected
            ? 'bg-rose-600/25 border-rose-500 shadow-lg shadow-rose-900/30 cursor-pointer'
            : canClick
            ? 'bg-slate-900/90 border-slate-800 hover:border-slate-600 cursor-pointer'
            : 'bg-slate-900/85 border-slate-800/90'
        }`}
      >
        {/* Top row: Avatar/Emoji + Vote count / Flash */}
        <div className="flex items-start justify-between gap-1">
          <div
            className={`${largeFinalView ? 'w-11 h-11 text-xl' : 'w-8 h-8 text-sm'} rounded-xl flex items-center justify-center font-black shrink-0 ${
              !p.alive
                ? 'bg-slate-800 text-slate-500'
                : reachedMajority || isSelected
                ? 'bg-rose-500 text-white'
                : 'bg-slate-800 text-slate-200'
            }`}
          >
            {!p.alive ? <Skull className="w-4 h-4" /> : role ? role.emoji : p.name.slice(0, 1)}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {votes > 0 && (
              <span
                className={`px-2 py-0.5 rounded-lg border text-[11px] font-black tabular-nums ${
                  reachedMajority
                    ? 'bg-rose-500 text-white border-rose-400 shadow'
                    : 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                }`}
              >
                {votes}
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
                className={`p-1.5 rounded-lg border transition ${
                  p.alive
                    ? 'bg-slate-800/80 border-slate-700 text-rose-400 hover:bg-rose-500/20'
                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/25'
                }`}
              >
                {p.alive ? <Skull className="w-3.5 h-3.5" /> : <HeartPulse className="w-3.5 h-3.5" />}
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
                className="p-1.5 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-400 hover:text-rose-400"
              >
                <UserX className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Floating +1 / -1 toast */}
        <AnimatePresence>
          {tapFeedback?.id === p.id && (
            <motion.span
              key={tapFeedback.key}
              initial={{ opacity: 0, y: 6, scale: 0.85 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-black z-10 ${
                tapFeedback.positive ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500 text-white'
              }`}
            >
              {tapFeedback.text}
            </motion.span>
          )}
        </AnimatePresence>

        {/* Name & Tags */}
        <div className="mt-2 min-w-0">
          <div className="flex items-center gap-1 flex-wrap">
            <span
              className={`font-extrabold truncate ${largeFinalView ? 'text-base' : 'text-xs'} ${
                !p.alive ? 'line-through text-slate-400' : 'text-white'
              }`}
            >
              {p.name}
            </span>
            {p.isMe && (
              <span className="px-1.5 py-0.5 rounded bg-indigo-500/25 text-indigo-300 text-[9px] font-bold">
                أنت
              </span>
            )}
            {!p.connected && !isHost && (
              <WifiOff className="w-3 h-3 text-amber-400 shrink-0" />
            )}
          </div>

          <div className="flex items-center gap-1 mt-1 flex-wrap">
            {role && (
              <span
                className={`px-2 py-0.5 rounded-full font-bold border truncate max-w-full ${
                  largeFinalView ? 'text-xs' : 'text-[10px]'
                } ${role.badge}`}
              >
                {role.name}
              </span>
            )}
            {p.silenced && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold">
                🔇 مكتوم
              </span>
            )}
            {p.isMafiaAlly && (
              <span className="px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-300 text-[9px] font-bold">
                شريك
              </span>
            )}
            {showReadyStatus && p.readySeen && (
              <span className="inline-flex items-center gap-0.5 text-[9px] text-emerald-400 font-semibold">
                <CheckCircle2 className="w-2.5 h-2.5" /> شاف
              </span>
            )}
          </div>
        </div>

        {/* Lobby optional pinned role selector for Host */}
        {isHost && onPinRole && (
          <div className="mt-2" onClick={(e) => e.stopPropagation()}>
            <select
              value={p.pinnedRole || ''}
              onChange={(e) => onPinRole(p.id, e.target.value || null)}
              className={`w-full rounded-xl px-1.5 py-1 text-[10px] font-bold border focus:outline-none ${
                p.pinnedRole
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'bg-slate-950 border-slate-700 text-slate-400'
              }`}
            >
              <option value="">🎲 عشوائي</option>
              <option value="citizen">🏘️ مواطن</option>
              {ROLE_ORDER.map((rid) => (
                <option key={rid} value={rid}>
                  {ROLES[rid].emoji} {ROLES[rid].name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Mobile voter names breakdown on Host screen */}
        {isHost && votersForPlayer.length > 0 && (
          <div className="mt-1.5 pt-1 border-t border-slate-800/70 flex items-center gap-1 flex-wrap text-[9px] text-indigo-200 font-bold">
            <Smartphone className="w-2.5 h-2.5 text-indigo-400 shrink-0" />
            <span className="truncate">{votersForPlayer.join('، ')}</span>
          </div>
        )}

        {/* Vote threshold progress bar */}
        {majorityNeeded > 0 && p.alive && votes > 0 && (
          <div className="mt-1.5 w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${reachedMajority ? 'bg-rose-500' : 'bg-amber-400'}`}
              style={{ width: `${votePct}%` }}
            />
          </div>
        )}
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
        <div className={`grid gap-2 ${largeFinalView ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-3'}`}>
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
          <div className={`grid gap-2 ${largeFinalView ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-3'}`}>
            {deadPlayers.map(renderCard)}
          </div>
        </div>
      )}
    </div>
  );
}
