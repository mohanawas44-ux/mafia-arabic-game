import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, Moon, LogOut, CheckCircle2, Skull, Vote, Trophy } from 'lucide-react';
import { getRoleInfo } from '../data/roles';
import RoleCard3D from '../components/RoleCard3D';
import PlayerList from '../components/PlayerList';
import TimerBar from '../components/TimerBar';
import PhaseOverlay from '../components/PhaseOverlay';
import { sfx } from '../utils/sound';

export default function PlayerScreen({ state, socket, onLeave }) {
  const [showRoleDrawer, setShowRoleDrawer] = useState(false);
  const [overlayPhase, setOverlayPhase] = useState(null);

  const me = state.me;
  const myRole = me?.role ? getRoleInfo(me.role) : null;
  const mafiaAllies = state.players.filter((p) => p.isMafiaAlly);

  useEffect(() => {
    if (state.phase === 'night') {
      sfx.nightFall();
      setOverlayPhase('night');
    } else if (state.phase === 'dawn') {
      if (state.lastAnnouncement?.killed?.length > 0) sfx.elimination();
      else sfx.dawnRise();
      setOverlayPhase('dawn');
    } else if (state.phase === 'execution') {
      if (state.lastAnnouncement?.killed?.length > 0) sfx.elimination();
      setOverlayPhase('execution');
    } else if (state.phase === 'ended') {
      sfx.victory();
      setOverlayPhase(null);
    } else {
      setOverlayPhase(null);
    }
  }, [state.phase, state.round]);

  const handleFirstReveal = () => {
    if (!me?.readySeen) {
      socket.emit('player:markSeen');
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0d17] pb-24">
      <PhaseOverlay
        phase={overlayPhase}
        round={state.round}
        announcement={state.lastAnnouncement}
        onDismiss={() => setOverlayPhase(null)}
      />

      {/* Top Player Header with mobile safe-area offset */}
      <header className="sticky top-0 z-30 bg-[#0b0d17]/95 backdrop-blur-md border-b border-slate-800/80 px-4 safe-header-top pb-3">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black text-white text-sm">{me?.name}</span>
              <span className="px-2 py-0.5 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-bold tabular-nums">
                غرفة {state.code}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              {me?.alive ? '🟢 على قيد الحياة' : '💀 تم إقصاؤك (مشاهد فقط)'}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {me?.role && state.phase !== 'lobby' && state.phase !== 'role_reveal' && (
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  setShowRoleDrawer((v) => !v);
                }}
                className="px-3 py-2 rounded-xl bg-rose-600/20 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1.5"
              >
                {showRoleDrawer ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>دوري</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLeave}
              className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-rose-300"
              title="مغادرة"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-5 space-y-5">
        {/* Quick Secret Role Peek Drawer */}
        <AnimatePresence>
          {showRoleDrawer && me?.role && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="pb-2">
                <RoleCard3D roleId={me.role} mafiaAllies={mafiaAllies} compact />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Silenced Banner if Kattem silenced this player */}
        {me?.silenced && me?.alive && (state.phase === 'dawn' || state.phase === 'discussion' || state.phase === 'voting') && (
          <div className="rounded-2xl bg-amber-500/15 border border-amber-500/40 px-4 py-3 text-xs text-amber-200 font-black text-center">
            🔇 الكاتم كتم صوتك هذه الجولة! ممنوع تتكلم في النقاش.
          </div>
        )}

        {/* ==================== LOBBY ==================== */}
        {state.phase === 'lobby' && (
          <div className="space-y-5">
            <div className="rounded-3xl bg-slate-900/90 border border-slate-800 p-6 text-center space-y-2">
              <div className="text-4xl animate-bounce">🎭</div>
              <h2 className="text-xl font-black text-white">أنت داخل الغرفة!</h2>
              <p className="text-xs text-slate-400">
                بانتظار المدير ({state.hostName}) يضغط على توزيع الأدوار وبدء اللعبة...
              </p>
            </div>
            <PlayerList players={state.players} />
          </div>
        )}

        {/* ==================== ROLE REVEAL ==================== */}
        {state.phase === 'role_reveal' && (
          <div className="space-y-5 text-center">
            <div>
              <h2 className="text-xl font-black text-white">تم توزيع الأدوار!</h2>
              <p className="text-xs text-slate-400 mt-1">
                تأكد أن لا أحد ينظر لشاشة موبايلك ثم اضغط مطولاً على البطاقة
              </p>
            </div>

            <RoleCard3D
              roleId={me.role}
              mafiaAllies={mafiaAllies}
              onFirstReveal={handleFirstReveal}
            />

            {me.readySeen ? (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>تم التأكيد — بانتظار المدير لبدء الليل</span>
              </div>
            ) : (
              <div className="text-xs text-amber-300 font-semibold">
                اضغط مطولاً على البطاقة أعلاه لمعرفة دورك
              </div>
            )}
          </div>
        )}

        {/* ==================== NIGHT PHASE ==================== */}
        {state.phase === 'night' && (
          <div className="space-y-4">
            {!me.alive ? (
              <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-6 text-center space-y-2">
                <Skull className="w-10 h-10 text-slate-500 mx-auto" />
                <h3 className="text-lg font-extrabold text-slate-300">أنت خارج اللعبة حالياً</h3>
                <p className="text-xs text-slate-500">التزم الصمت وشاهد مجريات اللعبة حتى تنتهي الجولة.</p>
              </div>
            ) : state.myNightState?.canAct ? (
              <div className="rounded-3xl bg-gradient-to-b from-indigo-950/70 to-slate-900 border border-indigo-500/40 p-4 space-y-3">
                <div className="flex items-center gap-2 text-indigo-200 font-extrabold text-sm">
                  <span className="text-xl">{myRole?.emoji}</span>
                  <span>{myRole?.nightPrompt}</span>
                </div>

                {state.myNightState.selectedTarget && (
                  <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-3 py-2 text-xs text-emerald-300 font-bold">
                    ✓ تم تسجيل اختيارك بنجاح (يمكنك تغييره قبل انتهاء الليل).
                  </div>
                )}

                <PlayerList
                  players={state.players}
                  selectable
                  selectedId={state.myNightState.selectedTarget}
                  selectedIds={state.myNightState.selectedTargets || []}
                  onSelect={(targetId) => {
                    sfx.click();
                    socket.emit('player:nightAction', { targetId });
                  }}
                />
              </div>
            ) : state.myNightState?.journalistResult ? (
              <div
                className={`rounded-3xl p-6 text-center space-y-2 border ${
                  state.myNightState.journalistResult.blocked
                    ? 'bg-amber-950/50 border-amber-500/50'
                    : state.myNightState.journalistResult.sameTeam
                    ? 'bg-emerald-950/50 border-emerald-500/50'
                    : 'bg-rose-950/50 border-rose-500/50'
                }`}
              >
                <div className="text-4xl">📰</div>
                <h3 className="text-sm font-extrabold text-slate-300">
                  مقارنة «{state.myNightState.journalistResult.p1Name}» و «{state.myNightState.journalistResult.p2Name}»
                </h3>
                <p
                  className={`text-2xl font-black ${
                    state.myNightState.journalistResult.blocked
                      ? 'text-amber-300'
                      : state.myNightState.journalistResult.sameTeam
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                >
                  {state.myNightState.journalistResult.blocked
                    ? '🚫 تم تعطيل قدرتك الليلة!'
                    : state.myNightState.journalistResult.sameTeam
                    ? '✅ صح (من نفس الفريق)!'
                    : '❌ خطأ (من فرق مختلفة)!'}
                </p>
                <p className="text-xs text-slate-400 pt-1">بانتظار المدير للانتقال للدور التالي...</p>
              </div>
            ) : state.myNightState?.result ? (
              <div
                className={`rounded-3xl p-6 text-center space-y-2 border ${
                  state.myNightState.result.blocked
                    ? 'bg-amber-950/50 border-amber-500/50'
                    : state.myNightState.result.isMafia
                    ? 'bg-rose-950/50 border-rose-500/50'
                    : 'bg-emerald-950/50 border-emerald-500/50'
                }`}
              >
                <div className="text-4xl">🕵️</div>
                <h3 className="text-sm font-extrabold text-slate-300">
                  نتيجة التحقيق على «{state.myNightState.result.targetName}»
                </h3>
                <p
                  className={`text-3xl font-black ${
                    state.myNightState.result.blocked
                      ? 'text-amber-300'
                      : state.myNightState.result.isMafia
                      ? 'text-rose-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {state.myNightState.result.blocked
                    ? '🚫 تم تعطيل قدرتك الليلة!'
                    : state.myNightState.result.isMafia
                    ? '🔴 مجرم (مافيا)!'
                    : '🟢 بريء!'}
                </p>
                <p className="text-xs text-slate-400 pt-1">بانتظار المدير للانتقال للدور التالي...</p>
              </div>
            ) : (
              <div className="rounded-3xl bg-gradient-to-b from-indigo-950/50 to-slate-950 border border-indigo-500/20 p-8 text-center space-y-3">
                <Moon className="w-12 h-12 text-indigo-300 mx-auto animate-pulse" />
                <h3 className="text-xl font-black text-white">المدينة نائمة الآن...</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  انتظر حتى تنتهي الأدوار الليلية ويعلن المدير إشراق الصباح.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ==================== DAWN / EXECUTION ==================== */}
        {(state.phase === 'dawn' || state.phase === 'execution') && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-slate-900 border border-slate-700 p-5 text-center space-y-2">
              <div className="text-3xl">{state.phase === 'dawn' ? '☀️' : '⚖️'}</div>
              <h2 className="text-lg font-black text-white">{state.lastAnnouncement?.message}</h2>
              <p className="text-xs text-slate-400">بانتظار المدير للانتقال للمرحلة التالية...</p>
            </div>
            <PlayerList players={state.players} />
          </div>
        )}

        {/* ==================== DISCUSSION ==================== */}
        {state.phase === 'discussion' && (
          <div className="space-y-4">
            <TimerBar timer={state.timer} label="وقت المناقشة" soundEnabled={state.settings.soundEnabled} />
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 px-4 py-3 text-xs text-slate-300 text-center">
              ناقشوا الآن وحاولوا كشف المافيا! يمكنك رؤية من بقي حياً أدناه.
            </div>
            <PlayerList players={state.players} />
          </div>
        )}

        {/* ==================== VOTING ==================== */}
        {state.phase === 'voting' && (
          <div className="space-y-4">
            <TimerBar timer={state.timer} label="وقت التصويت" soundEnabled={state.settings.soundEnabled} />

            <div className="rounded-2xl bg-rose-950/30 border border-rose-500/30 px-4 py-3 text-center space-y-1">
              <div className="text-sm font-black text-white flex items-center justify-center gap-2">
                <Vote className="w-4 h-4 text-rose-400" />
                <span>{me.alive ? 'اضغط على الشخص الذي تريد إعدامه' : 'التصويت جارٍ الآن (أنت مشاهد)'}</span>
              </div>
              <div className="text-[11px] text-slate-400">
                {state.votes.secret
                  ? `التصويت سري — صوّت حتى الآن ${state.votes.totalVoted} أشخاص`
                  : `صوّت حتى الآن ${state.votes.totalVoted} • تخطي: ${state.votes.skipCount}`}
              </div>
            </div>

            {me.alive && (
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  socket.emit('player:vote', { targetId: 'SKIP' });
                }}
                className={`w-full py-3 rounded-2xl border text-xs font-extrabold transition ${
                  state.myVote === 'SKIP'
                    ? 'bg-indigo-600/30 border-indigo-400 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {state.myVote === 'SKIP' ? '✓ اخترت: تخطي التصويت (لا أحد)' : 'تخطي التصويت (عدم إعدام أحد)'}
              </button>
            )}

            <PlayerList
              players={state.players}
              selectable={me.alive}
              selectedId={state.myVote}
              majorityNeeded={state.votes.secret ? 0 : Math.floor(state.players.filter((p) => p.alive).length / 2) + 1}
              voteCounts={state.votes.secret ? {} : state.votes.counts}
              onSelect={(targetId) => {
                sfx.click();
                socket.emit('player:vote', { targetId });
              }}
            />
          </div>
        )}

        {/* ==================== DEFENSE (30s) ==================== */}
        {state.phase === 'defense' && (
          <div className="space-y-4">
            <TimerBar timer={state.timer} label="وقت التبرئة (نصف دقيقة)" soundEnabled={state.settings.soundEnabled} />
            <div className="rounded-3xl bg-gradient-to-b from-amber-950/60 via-slate-900 to-slate-950 border border-amber-500/40 p-6 text-center space-y-2">
              <div className="text-4xl">⚖️</div>
              <div className="text-xs font-extrabold text-amber-300">وقت التبرئة والدفاع عن النفس</div>
              <h2 className="text-2xl font-black text-white">{state.defenseTarget?.name}</h2>
              <p className="text-xs text-slate-300">
                الآن يدافع عن نفسه لمدة 30 ثانية قبل التصويت الثاني...
              </p>
            </div>
            <PlayerList players={state.players} voteCounts={state.votes.secret ? {} : state.votes.counts} />
          </div>
        )}

        {/* ==================== BOMBER REVENGE ==================== */}
        {state.phase === 'bomber_revenge' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-gradient-to-b from-orange-950/80 via-rose-950/60 to-slate-950 border border-orange-500/50 p-6 text-center space-y-2">
              <div className="text-4xl">💣</div>
              <h2 className="text-xl font-black text-white">انتقام الانتحاري!</h2>
              <p className="text-xs text-orange-200">
                {state.bomberRevengePending?.bomberId === me.id
                  ? 'أنت الانتحاري! اختر لاعباً حياً لتفجّره معك الآن:'
                  : `${state.bomberRevengePending?.bomberName} هو الانتحاري ويختار الآن ضحية ليفجّرها معه...`}
              </p>
            </div>
            <PlayerList
              players={state.players}
              selectable={state.bomberRevengePending?.bomberId === me.id}
              onSelect={(targetId) => {
                sfx.elimination();
                socket.emit('player:bomberRevenge', { targetId });
              }}
            />
          </div>
        )}

        {/* ==================== ENDED ==================== */}
        {state.phase === 'ended' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-gradient-to-br from-amber-500/20 via-rose-900/30 to-slate-900 border border-amber-400/40 p-6 text-center space-y-2">
              <Trophy className="w-12 h-12 text-amber-400 mx-auto" />
              <h2 className="text-2xl font-black text-white">{state.winner?.title}</h2>
              <p className="text-base text-slate-200">{state.winner?.reason}</p>
              <p className="text-xs text-slate-400 pt-2">بانتظار المدير لبدء جولة جديدة...</p>
            </div>

            <PlayerList players={state.players} largeFinalView />

            {state.logs?.length > 0 && (
              <div className="rounded-3xl bg-slate-900/95 border border-slate-700 p-5 space-y-2.5">
                <div className="text-base font-black text-amber-300">📜 التقرير النهائي لأحداث الجولة</div>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {state.logs.map((l) => (
                    <div key={l.id} className="text-sm text-slate-200 font-semibold flex items-center justify-between gap-2 border-b border-slate-800/70 pb-2">
                      <span>{l.text}</span>
                      <span className="text-xs text-slate-400 shrink-0">{l.time}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
