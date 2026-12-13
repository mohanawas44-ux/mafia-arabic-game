import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, Lock, Users } from 'lucide-react';
import { getRoleInfo } from '../data/roles';
import { sfx } from '../utils/sound';

export default function RoleCard3D({
  roleId,
  mafiaAllies = [],
  onFirstReveal,
  compact = false,
}) {
  const [revealed, setRevealed] = useState(false);
  const [hasSeenOnce, setHasSeenOnce] = useState(false);
  const role = getRoleInfo(roleId);

  const handleStart = (e) => {
    e.preventDefault();
    if (!revealed) {
      sfx.cardFlip();
      setRevealed(true);
      if (!hasSeenOnce) {
        setHasSeenOnce(true);
        if (onFirstReveal) onFirstReveal();
      }
    }
  };

  const handleEnd = () => {
    if (revealed) {
      setRevealed(false);
    }
  };

  return (
    <div className="w-full flex flex-col items-center select-none">
      <div
        className={`perspective-1000 w-full ${compact ? 'max-w-[290px] h-[220px]' : 'max-w-[330px] h-[360px]'} cursor-pointer touch-none`}
        onPointerDown={handleStart}
        onPointerUp={handleEnd}
        onPointerLeave={handleEnd}
        onPointerCancel={handleEnd}
        onContextMenu={(e) => e.preventDefault()}
      >
        <motion.div
          animate={{ rotateY: revealed ? 180 : 0, scale: revealed ? 1.03 : 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          className="relative w-full h-full preserve-3d"
        >
          {/* Front (Hidden) */}
          <div className="absolute inset-0 backface-hidden rounded-3xl border border-slate-700/80 bg-gradient-to-br from-slate-900 via-[#121629] to-slate-950 shadow-2xl flex flex-col items-center justify-center p-6 text-center overflow-hidden">
            <div className="absolute -top-16 -right-16 w-44 h-44 bg-rose-600/15 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-16 -left-16 w-44 h-44 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />

            <motion.div
              animate={{ scale: [1, 1.06, 1] }}
              transition={{ duration: 2.4, repeat: Infinity }}
              className="w-20 h-20 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center mb-4 shadow-inner"
            >
              <Lock className="w-9 h-9 text-rose-400" />
            </motion.div>

            <h3 className="text-xl font-extrabold text-white mb-2">بطاقة دورك السري</h3>
            <p className="text-sm text-slate-400 leading-relaxed max-w-[230px]">
              اضغط مطولاً على البطاقة لكشف شخصيتك، وارفع إصبعك لإخفائها فوراً
            </p>

            <div className="mt-5 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold">
              <Eye className="w-4 h-4" />
              <span>اضغط مع الاستمرار</span>
            </div>
          </div>

          {/* Back (Revealed Role) */}
          <div
            className={`absolute inset-0 backface-hidden rotate-y-180 rounded-3xl border border-white/15 bg-gradient-to-br ${role.color} shadow-2xl flex flex-col items-center justify-center p-6 text-center overflow-hidden`}
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.14),transparent_60%)] pointer-events-none" />

            <span className={`px-3 py-1 rounded-full text-xs font-bold border mb-3 ${role.badge}`}>
              {role.teamLabel}
            </span>

            <div className={compact ? 'text-5xl mb-2' : 'text-7xl mb-3 drop-shadow-lg'}>
              {role.emoji}
            </div>

            <h2 className={`${compact ? 'text-2xl' : 'text-3xl'} font-black text-white mb-2`}>
              {role.name}
            </h2>

            <p className="text-sm text-slate-200/90 leading-relaxed max-w-[260px]">
              {role.shortDesc}
            </p>

            {mafiaAllies.length > 0 && (
              <div className="mt-4 w-full rounded-xl bg-black/35 border border-rose-400/30 px-3 py-2 text-xs text-rose-200">
                <div className="flex items-center justify-center gap-1.5 font-bold mb-1">
                  <Users className="w-3.5 h-3.5" />
                  <span>{roleId === 'traitor' ? 'أعضاء المافيا (حلفاؤك):' : 'شركاؤك في المافيا:'}</span>
                </div>
                <div className="font-semibold text-white space-y-0.5">
                  {mafiaAllies.map((a) => {
                    const allyRole = a.role ? getRoleInfo(a.role) : null;
                    return (
                      <div key={a.id || a.name}>
                        {a.name} {allyRole ? `(${allyRole.emoji} ${allyRole.name})` : ''}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
