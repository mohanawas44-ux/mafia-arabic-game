import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Moon, Sun, Skull, ShieldCheck, Gavel } from 'lucide-react';
import { getRoleInfo } from '../data/roles';

export default function PhaseOverlay({ phase, round, announcement, isHost = false, onDismiss }) {
  if (!phase) return null;

  const isNight = phase === 'night';
  const isDawn = phase === 'dawn';
  const isExec = phase === 'execution';

  if (!isNight && !isDawn && !isExec) return null;

  const killed = announcement?.killed || [];

  return (
    <AnimatePresence>
      <motion.div
        key={`${phase}-${round}-${announcement?.message || ''}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onDismiss}
        className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/85 backdrop-blur-md"
      >
        <motion.div
          initial={{ scale: 0.85, y: 24, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          exit={{ scale: 0.9, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 220, damping: 20 }}
          className={`relative w-full max-w-sm rounded-3xl p-7 text-center border overflow-hidden shadow-2xl ${
            isNight
              ? 'bg-gradient-to-b from-indigo-950 via-[#0d1025] to-black border-indigo-500/30'
              : killed.length > 0
              ? 'bg-gradient-to-b from-rose-950 via-[#1a0a10] to-black border-rose-500/40'
              : 'bg-gradient-to-b from-amber-950/90 via-slate-900 to-black border-amber-400/30'
          }`}
        >
          <motion.div
            animate={{ rotate: isNight ? [0, -6, 6, 0] : [0, 8, -8, 0] }}
            transition={{ duration: 3, repeat: Infinity }}
            className="mx-auto mb-4 w-20 h-20 rounded-full flex items-center justify-center bg-white/5 border border-white/10"
          >
            {isNight && <Moon className="w-10 h-10 text-indigo-300" />}
            {isDawn && killed.length > 0 && <Skull className="w-10 h-10 text-rose-400" />}
            {isDawn && killed.length === 0 && <Sun className="w-10 h-10 text-amber-300" />}
            {isExec && killed.length > 0 && <Gavel className="w-10 h-10 text-rose-400" />}
            {isExec && killed.length === 0 && <ShieldCheck className="w-10 h-10 text-emerald-400" />}
          </motion.div>

          <h2 className="text-2xl font-black text-white mb-2">
            {isNight && `الليلة رقم ${round}`}
            {isDawn && 'أشرق الصباح'}
            {isExec && 'نتيجة التصويت'}
          </h2>

          <p className="text-slate-300 text-sm leading-relaxed mb-4">
            {isNight
              ? 'تغفو المدينة الآن... وتبدأ تحركات المافيا والأدوار السرية في الظلام.'
              : announcement?.message}
          </p>

          {killed.length > 0 && (
            <div className="space-y-2 mb-5">
              {killed.map((k) => {
                const role = k.role ? getRoleInfo(k.role) : null;
                return (
                  <motion.div
                    key={k.id}
                    initial={{ scale: 1.2, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="rounded-2xl bg-rose-500/15 border border-rose-500/40 p-3 flex items-center justify-between"
                  >
                    <span className="font-extrabold text-white text-base">💀 {k.name}</span>
                    {role ? (
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${role.badge}`}>
                        {role.emoji} {role.name}
                      </span>
                    ) : (
                      <span className="text-xs text-rose-300">دوره مخفي</span>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}

          {isHost && announcement?.hostDetails?.length > 0 && (
            <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 p-3 text-right space-y-1 mb-4">
              <div className="text-[11px] font-black text-amber-300">🔒 تفاصيل سرية للمدير فقط:</div>
              {announcement.hostDetails.map((line, i) => (
                <div key={i} className="text-xs font-bold text-white leading-relaxed">
                  {line}
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onDismiss}
            className="w-full py-3 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-[0.98] transition text-white font-bold text-sm"
          >
            متابعة
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
