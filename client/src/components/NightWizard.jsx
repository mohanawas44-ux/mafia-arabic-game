import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ArrowLeft, SkipForward, Sun, Check, Smartphone } from 'lucide-react';
import { getRoleInfo } from '../data/roles';
import { sfx } from '../utils/sound';

const ROLE_META = {
  jailor: {
    title: 'الآن دور السجّان يختار',
    emoji: '🔒',
    subtitle: 'اختر الشخص الذي سيُسجن الليلة (محمي من القتل لكن قدرته تتعطل)',
    gradient: 'from-blue-950/80 via-slate-900 to-slate-950',
    border: 'border-blue-500/40',
    activeCard: 'bg-blue-600/25 border-blue-500 shadow-blue-900/40',
    pill: 'السجّان',
  },
  roleblocker: {
    title: 'الآن دور المعطّل يختار',
    emoji: '🚫',
    subtitle: 'اختر الشخص الذي تريد تعطيل قدرته الليلية هذه الجولة',
    gradient: 'from-rose-950/80 via-zinc-900 to-slate-950',
    border: 'border-red-500/40',
    activeCard: 'bg-red-600/25 border-red-500 shadow-red-900/40',
    pill: 'المعطّل',
  },
  framer: {
    title: 'الآن دور المزيّف يختار',
    emoji: '🎭',
    subtitle: 'اختر مواطناً لتزييف هويته فيظهر للمحقق كأنه مجرم (مافيا) الليلة',
    gradient: 'from-purple-950/80 via-rose-950/60 to-slate-950',
    border: 'border-pink-500/40',
    activeCard: 'bg-pink-600/25 border-pink-500 shadow-pink-900/40',
    pill: 'المزيّف',
  },
  mafia: {
    title: 'الآن دور المافيا يختارون',
    emoji: '🔫',
    subtitle: 'اضغط على الضحية (أو يتحدد تلقائياً فور اختيار المافيا من موبايلهم)',
    gradient: 'from-rose-950/80 via-slate-900 to-slate-950',
    border: 'border-rose-500/40',
    activeCard: 'bg-rose-600/25 border-rose-500 shadow-rose-900/40',
    pill: 'المافيا',
  },
  silencer: {
    title: 'الآن دور الكاتم يختار',
    emoji: '🔇',
    subtitle: 'اختر الشخص الذي سيُكتم صوته ويُمنع من الكلام غداً',
    gradient: 'from-rose-950/70 via-slate-900 to-slate-950',
    border: 'border-rose-400/40',
    activeCard: 'bg-rose-500/25 border-rose-400 shadow-rose-900/40',
    pill: 'الكاتم',
  },
  serial_killer: {
    title: 'الآن دور السفّاح يختار',
    emoji: '🔪',
    subtitle: 'اختر الضحية التي سيقتلها السفّاح هذه الليلة',
    gradient: 'from-purple-950/85 via-rose-950/60 to-black',
    border: 'border-purple-500/50',
    activeCard: 'bg-purple-600/30 border-purple-400 shadow-purple-900/40',
    pill: 'السفّاح',
  },
  doctor: {
    title: 'الآن دور الطبيب يختار',
    emoji: '🩺',
    subtitle: 'اختر الشخص الذي يريد الطبيب حمايته هذه الليلة',
    gradient: 'from-emerald-950/70 via-slate-900 to-slate-950',
    border: 'border-emerald-500/40',
    activeCard: 'bg-emerald-600/25 border-emerald-500 shadow-emerald-900/40',
    pill: 'الطبيب',
  },
  bodyguard: {
    title: 'الآن دور البوديجارد يختار',
    emoji: '🕶️',
    subtitle: 'اختر الشخص الذي سيحرسه البوديجارد (يموت بداله ويقتل المهاجم)',
    gradient: 'from-teal-950/75 via-slate-900 to-slate-950',
    border: 'border-teal-500/40',
    activeCard: 'bg-teal-600/25 border-teal-500 shadow-teal-900/40',
    pill: 'البوديجارد',
  },
  detective: {
    title: 'الآن دور المحقق يفحص',
    emoji: '🕵️',
    subtitle: 'اختر الشخص الذي يسأل عنه المحقق لتظهر هويته فوراً (بريء أم مجرم)',
    gradient: 'from-sky-950/70 via-slate-900 to-slate-950',
    border: 'border-sky-500/40',
    activeCard: 'bg-sky-600/25 border-sky-500 shadow-sky-900/40',
    pill: 'المحقق',
  },
  journalist: {
    title: 'الآن دور الصحفي يقارن',
    emoji: '📰',
    subtitle: 'اختر شخصين: إذا كانا من نفس الفريق يظهر «صح»، وإذا من فرق مختلفة يظهر «خطأ»',
    gradient: 'from-violet-950/80 via-indigo-950/60 to-slate-950',
    border: 'border-violet-500/40',
    activeCard: 'bg-violet-600/30 border-violet-400 shadow-violet-900/40',
    pill: 'الصحفي',
  },
  sniper: {
    title: 'الآن دور القنّاص',
    emoji: '🎯',
    subtitle: 'اختر هدف الرصاصة (احذر: إذا كان مواطناً بريئاً يموت القنّاص بداله!)',
    gradient: 'from-amber-950/70 via-slate-900 to-slate-950',
    border: 'border-amber-500/40',
    activeCard: 'bg-amber-600/25 border-amber-500 shadow-amber-900/40',
    pill: 'القنّاص',
  },
  impersonator: {
    title: 'الآن دور المنتحل يختار',
    emoji: '🪞',
    subtitle: 'اختر شخصاً لا يعرف المنتحل دوره بعد — وبمجرد موت ذلك الشخص يتحول المنتحل تلقائياً إلى نفس دوره!',
    gradient: 'from-indigo-950/80 via-slate-900 to-black',
    border: 'border-indigo-400/40',
    activeCard: 'bg-indigo-600/30 border-indigo-400 shadow-indigo-900/40',
    pill: 'المنتحل',
  },
};

export default function NightWizard({
  queue = [],
  stepIndex = 0,
  alivePlayers = [],
  selectedTargetId = null,
  selectedTargetIds = [],
  pickedByPhone = false,
  detectiveResult = null,
  journalistResult = null,
  onSelectTarget,
  onPrev,
  onSkip,
  onNext,
}) {
  const currentRole = queue[stepIndex];
  const meta = ROLE_META[currentRole] || ROLE_META.mafia;
  const isFirst = stepIndex <= 0;
  const isLast = stepIndex >= queue.length - 1;
  const isJournalist = currentRole === 'journalist';

  if (!currentRole) {
    return (
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 text-center space-y-3">
        <p className="text-sm text-slate-300">لا توجد أدوار ليلية نشطة هذه الليلة.</p>
        <button
          type="button"
          onClick={onNext}
          className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2"
        >
          <Sun className="w-5 h-5" /> إعلان الصباح
        </button>
      </div>
    );
  }

  return (
    <motion.div
      key={`${currentRole}-${stepIndex}`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-3xl bg-gradient-to-b ${meta.gradient} border ${meta.border} p-4 sm:p-5 space-y-4 shadow-2xl`}
    >
      {/* Step Progress Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {queue.map((roleKey, idx) => {
          const rMeta = ROLE_META[roleKey];
          const active = idx === stepIndex;
          const done = idx < stepIndex;
          return (
            <div
              key={roleKey}
              className={`px-3 py-1 rounded-full text-[11px] font-extrabold shrink-0 flex items-center gap-1 border transition ${
                active
                  ? 'bg-white text-slate-950 border-white shadow'
                  : done
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-950/60 text-slate-500 border-slate-800'
              }`}
            >
              <span>{rMeta?.emoji}</span>
              <span>{rMeta?.pill}</span>
              {done && <Check className="w-3 h-3" />}
            </div>
          );
        })}
      </div>

      {/* Role Title Header */}
      <div className="text-center space-y-1">
        <div className="text-4xl mb-1">{meta.emoji}</div>
        <h3 className="text-xl font-black text-white">{meta.title}</h3>
        <p className="text-xs text-slate-300/90 leading-relaxed">{meta.subtitle}</p>
        {isJournalist && (
          <div className="text-[11px] text-violet-300 font-bold pt-1">
            تم اختيار {selectedTargetIds.length} من 2 لاعبين
          </div>
        )}
      </div>

      {/* Live Phone Sync Notification */}
      {pickedByPhone && (selectedTargetId || selectedTargetIds.length > 0) && (
        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 px-3.5 py-2 text-xs text-emerald-200 font-bold flex items-center justify-center gap-2"
        >
          <Smartphone className="w-4 h-4 text-emerald-400" />
          <span>تم تحديد الاختيار تلقائياً من موبايل اللاعب!</span>
        </motion.div>
      )}

      {/* Tappable Alive Players Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        {alivePlayers.map((p) => {
          const isSelected = isJournalist
            ? selectedTargetIds.includes(p.id)
            : selectedTargetId === p.id;
          const role = getRoleInfo(p.role);
          return (
            <motion.button
              key={p.id}
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                sfx.click();
                onSelectTarget(isJournalist ? p.id : isSelected ? null : p.id);
              }}
              className={`relative rounded-2xl p-3 border text-right transition-all flex items-center justify-between gap-2 ${
                isSelected
                  ? `${meta.activeCard} shadow-lg`
                  : 'bg-slate-950/75 border-slate-800 hover:border-slate-600'
              }`}
            >
              <div className="min-w-0">
                <div className="font-extrabold text-sm text-white truncate">{p.name}</div>
                <div className="mt-1 flex items-center gap-1">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${role.badge}`}>
                    {role.emoji} {role.name}
                  </span>
                </div>
              </div>

              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border ${
                  isSelected
                    ? 'bg-white text-slate-950 border-white'
                    : 'bg-slate-900 border-slate-700 text-transparent'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Detective Instant Verdict Card */}
      {currentRole === 'detective' && detectiveResult && (
        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className={`rounded-2xl p-4 text-center border ${
            detectiveResult.blocked
              ? 'bg-amber-500/20 border-amber-500/60'
              : detectiveResult.isMafia
              ? 'bg-rose-500/20 border-rose-500/60'
              : 'bg-emerald-500/20 border-emerald-500/60'
          }`}
        >
          <div className="text-xs text-slate-200 font-bold mb-1">
            نتيجة التحقيق على «{detectiveResult.targetName}»:
          </div>
          <div
            className={`text-2xl font-black ${
              detectiveResult.blocked
                ? 'text-amber-300'
                : detectiveResult.isMafia
                ? 'text-rose-300'
                : 'text-emerald-300'
            }`}
          >
            {detectiveResult.blocked
              ? '🚫 تم تعطيل المحقق الليلة!'
              : detectiveResult.isMafia
              ? '🔴 مجرم (مافيا)!'
              : '🟢 بريء!'}
          </div>
        </motion.div>
      )}

      {/* Journalist Instant Verdict Card */}
      {isJournalist && journalistResult && (
        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className={`rounded-2xl p-4 text-center border ${
            journalistResult.blocked
              ? 'bg-amber-500/20 border-amber-500/60'
              : journalistResult.sameTeam
              ? 'bg-emerald-500/20 border-emerald-500/60'
              : 'bg-rose-500/20 border-rose-500/60'
          }`}
        >
          <div className="text-xs text-slate-200 font-bold mb-1">
            مقارنة «{journalistResult.p1Name}» و «{journalistResult.p2Name}»:
          </div>
          <div
            className={`text-2xl font-black ${
              journalistResult.blocked
                ? 'text-amber-300'
                : journalistResult.sameTeam
                ? 'text-emerald-300'
                : 'text-rose-300'
            }`}
          >
            {journalistResult.blocked
              ? '🚫 تم تعطيل الصحفي الليلة!'
              : journalistResult.sameTeam
              ? '✅ صح (من نفس الفريق)!'
              : '❌ خطأ (من فرق مختلفة)!'}
          </div>
        </motion.div>
      )}

      {/* Navigation Footer: Back / Skip / Next */}
      <div className="grid grid-cols-3 gap-2 pt-2">
        <button
          type="button"
          disabled={isFirst}
          onClick={() => {
            sfx.click();
            onPrev();
          }}
          className="py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-1 transition"
        >
          <ArrowRight className="w-4 h-4" />
          <span>رجوع</span>
        </button>

        <button
          type="button"
          onClick={() => {
            sfx.click();
            onSkip();
          }}
          className="py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 font-bold text-xs flex items-center justify-center gap-1 transition"
        >
          <SkipForward className="w-4 h-4" />
          <span>تخطي</span>
        </button>

        <button
          type="button"
          onClick={() => {
            sfx.click();
            onNext();
          }}
          className={`py-3 rounded-2xl font-black text-xs flex items-center justify-center gap-1 shadow-lg transition ${
            isLast
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              : 'bg-indigo-600 hover:bg-indigo-500 text-white'
          }`}
        >
          {isLast ? (
            <>
              <Sun className="w-4 h-4" />
              <span>إعلان الصباح</span>
            </>
          ) : (
            <>
              <span>الدور التالي</span>
              <ArrowLeft className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </motion.div>
  );
}
