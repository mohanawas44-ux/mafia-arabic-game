import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Crown,
  QrCode,
  Play,
  Pause,
  Plus,
  Moon,
  Sun,
  Vote,
  Gavel,
  RotateCcw,
  LogOut,
  ScrollText,
  UserPlus,
  Trash2,
  Shield,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { ROLES, ROLE_GROUPS, ROLE_ORDER, getRoleInfo, getSuggestedRolesForCount } from '../data/roles';
import PlayerList from '../components/PlayerList';
import TimerBar from '../components/TimerBar';
import QRCodeModal from '../components/QRCodeModal';
import PhaseOverlay from '../components/PhaseOverlay';
import NameAutocompleteInput from '../components/NameAutocompleteInput';
import NightWizard from '../components/NightWizard';
import { savePlayerNames } from '../utils/playerSuggestions';
import { sfx } from '../utils/sound';
import { getDefaultServerUrl } from '../utils/socket';
import { PUBLIC_WEB_APP_URL } from '../config/server';

const PHASE_LABELS = {
  lobby: 'غرفة الانتظار',
  role_reveal: 'كشف الأدوار',
  night: 'فترة الليل 🌙',
  dawn: 'إعلان الصباح ☀️',
  discussion: 'وقت المناقشة 💬',
  voting: 'وقت التصويت 🗳️',
  defense: 'وقت التبرئة ⚖️',
  bomber_revenge: 'انتقام الانتحاري 💣',
  execution: 'نتيجة الإعدام ⚖️',
  ended: 'انتهت اللعبة 🏆',
};

export default function HostDashboard({ state, socket, onLeave }) {
  const [qrOpen, setQrOpen] = useState(false);
  const [lanBaseUrl, setLanBaseUrl] = useState('');
  const [manualName, setManualName] = useState('');
  const [actionError, setActionError] = useState('');
  const [overlayPhase, setOverlayPhase] = useState(null);
  const [showLogs, setShowLogs] = useState(false);
  const [confirmEndRound, setConfirmEndRound] = useState(false);

  // Determine public/LAN URL for QR code (supports Cloud HTTPS, LAN IP, and Android APK)
  useEffect(() => {
    const base = getDefaultServerUrl();
    const isLocalhostBase = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(base);

    if (!isLocalhostBase) {
      setLanBaseUrl(base);
      return;
    }

    fetch(`${base}/api/info`)
      .then((r) => r.json())
      .then((data) => {
        if (data?.lanIp && window.location.hostname === 'localhost') {
          const port = window.location.port || data.port;
          setLanBaseUrl(`http://${data.lanIp}:${port}`);
        } else {
          setLanBaseUrl(base);
        }
      })
      .catch(() => {
        setLanBaseUrl(base);
      });
  }, []);

  // Keep Host screen awake during an active room so Cloud Relay / Hotspot never drops
  useEffect(() => {
    let lock = null;
    if (navigator?.wakeLock?.request) {
      navigator.wakeLock.request('screen').then((l) => { lock = l; }).catch(() => {});
    }
    return () => {
      if (lock) lock.release().catch(() => {});
    };
  }, []);

  // Automatically save every player's name who joins (via QR, room code, or manual add) as future suggestions
  useEffect(() => {
    if (state.players && state.players.length > 0) {
      savePlayerNames(state.players.map((p) => p.name));
    }
  }, [state.players]);

  // Trigger sound + cinematic overlay on phase transitions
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
      else sfx.click();
      setOverlayPhase('execution');
    } else if (state.phase === 'ended') {
      sfx.victory();
      setOverlayPhase(null);
    } else {
      setOverlayPhase(null);
    }
  }, [state.phase, state.round]);

  const joinUrl = state.isLocalOfflineHost && state.localServerUrl
    ? `${state.localServerUrl}/?room=${state.code}&local=1`
    : state.isCloudRelayHost
    ? `${PUBLIC_WEB_APP_URL}/?room=${state.code}&cloud=1`
    : `${lanBaseUrl || window.location.origin}/?room=${state.code}`;

  const updateSettings = (patch) => {
    socket.emit('host:updateSettings', patch);
  };

  const changeRoleCount = (roleId, delta) => {
    sfx.click();
    const curr = state.settings.roles[roleId] || 0;
    const next = Math.max(0, Math.min(6, curr + delta));
    updateSettings({ roles: { [roleId]: next } });
  };

  const totalSpecialRoles = ROLE_ORDER.reduce((sum, id) => sum + (state.settings.roles[id] || 0), 0);
  const autoCitizens = Math.max(0, state.players.length - totalSpecialRoles);

  const handleDistribute = () => {
    setActionError('');
    sfx.click();
    socket.emit('host:distributeRoles', {}, (res) => {
      if (!res?.ok) setActionError(res?.error || 'حدث خطأ');
    });
  };

  const handleAddManualName = (name) => {
    const clean = String(name || '').trim();
    if (!clean) return;
    savePlayerNames([clean]);
    socket.emit('host:addBotOrManualPlayer', { name: clean });
  };

  const alivePlayers = state.players.filter((p) => p.alive);

  return (
    <div className="min-h-screen bg-[#0b0d17] pb-24">
      <PhaseOverlay
        phase={overlayPhase}
        round={state.round}
        announcement={state.lastAnnouncement}
        isHost
        onDismiss={() => setOverlayPhase(null)}
      />

      <QRCodeModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        roomCode={state.code}
        joinUrl={joinUrl}
      />

      {/* Sticky Top GM Bar with mobile safe-area offset */}
      <header className="sticky top-0 z-30 bg-[#0b0d17]/95 backdrop-blur-md border-b border-slate-800/80 px-4 safe-header-top pb-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
              <Crown className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-white text-sm">لوحة المدير</span>
                {state.isCloudRelayHost && (
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                    أونلاين سحابي 🌐
                  </span>
                )}
                {state.isLocalOfflineHost && (
                  <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                    أوفلاين Wi-Fi 📡
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-black tracking-widest tabular-nums">
                  {state.code}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 font-semibold">
                {PHASE_LABELS[state.phase]} {state.round > 0 ? `• الجولة ${state.round}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {state.phase !== 'lobby' && state.phase !== 'ended' && (
              <button
                type="button"
                onClick={() => setConfirmEndRound((v) => !v)}
                className="px-2.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-extrabold flex items-center gap-1 transition"
                title="إنهاء الجولة الحالية والعودة للتوزيع"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إنهاء الجولة</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 transition"
            >
              <QrCode className="w-4 h-4 text-rose-400" />
              <span>الباركود</span>
            </button>
            <button
              type="button"
              onClick={() => setShowLogs((v) => !v)}
              className={`p-2 rounded-xl border transition ${
                showLogs ? 'bg-indigo-600/30 border-indigo-500 text-indigo-300' : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
              title="سجل الأحداث"
            >
              <ScrollText className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600/30 text-slate-400 hover:text-rose-300 transition"
              title="خروج"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-5">
        {confirmEndRound && state.phase !== 'lobby' && state.phase !== 'ended' && (
          <div className="rounded-2xl bg-amber-500/15 border border-amber-400/50 p-3.5 flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-extrabold text-amber-100">
              هل تريد إنهاء الجولة الحالية وإعادة التوزيع بنفس اللاعبين؟
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  setConfirmEndRound(false);
                  socket.emit('host:returnToLobby');
                }}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black"
              >
                نعم، أعد التوزيع
              </button>
              <button
                type="button"
                onClick={() => setConfirmEndRound(false)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
              >
                إلغاء
              </button>
            </div>
          </div>
        )}

        {actionError && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-200 font-bold text-center">
            {actionError}
          </div>
        )}

        {/* Event Log Drawer */}
        {showLogs && (
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-2 max-h-56 overflow-y-auto">
            <div className="text-xs font-extrabold text-indigo-300 mb-1">سجل أحداث الغرفة</div>
            {state.logs.length === 0 ? (
              <div className="text-xs text-slate-500">لا توجد أحداث بعد.</div>
            ) : (
              state.logs.map((l) => (
                <div key={l.id} className="text-xs text-slate-300 flex items-center justify-between border-b border-slate-800/60 pb-1.5">
                  <span>{l.text}</span>
                  <span className="text-[10px] text-slate-500 shrink-0 mr-2">{l.time}</span>
                </div>
              ))
            )}
          </div>
        )}

        {/* Timer + Host Timer Controls during discussion, voting & defense */}
        {(state.phase === 'discussion' || state.phase === 'voting' || state.phase === 'defense') && (
          <div className="space-y-2">
            <TimerBar
              timer={state.timer}
              label={
                state.phase === 'discussion'
                  ? 'وقت المناقشة'
                  : state.phase === 'defense'
                  ? 'وقت التبرئة (نصف دقيقة)'
                  : 'وقت التصويت'
              }
              soundEnabled={state.settings.soundEnabled}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => socket.emit('host:timerControl', { action: 'toggle' })}
                className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center justify-center gap-1.5"
              >
                {state.timer.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{state.timer.running ? 'إيقاف مؤقت' : 'استئناف'}</span>
              </button>
              <button
                type="button"
                onClick={() => socket.emit('host:timerControl', { action: 'add', seconds: 30 })}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-300 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> 30 ثانية
              </button>
            </div>
          </div>
        )}

        {/* ==================== LOBBY PHASE ==================== */}
        {state.phase === 'lobby' && (
          <div className="space-y-5">
            {/* Quick Invite Banner */}
            <div className="rounded-3xl bg-gradient-to-l from-rose-950/70 via-slate-900 to-slate-900 border border-rose-500/30 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-rose-300 font-bold">كود الغرفة للانضمام</div>
                <div className="text-3xl font-black tracking-[0.2em] text-white tabular-nums mt-0.5">
                  {state.code}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="px-4 py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-sm flex items-center gap-2 shadow-lg"
              >
                <QrCode className="w-5 h-5" />
                <span>عرض الباركود</span>
              </button>
            </div>

            {/* Roles Selection */}
            <div className="rounded-3xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <Shield className="w-4 h-4 text-rose-400" />
                    توزيع الشخصيات والأدوار
                  </h3>
                  <span className="text-xs text-slate-400">
                    المواطنون تلقائياً: <strong className="text-indigo-300">{autoCitizens}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sfx.click();
                    updateSettings({ roles: getSuggestedRolesForCount(state.players.length) });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" /> اقتراح أدوار متوازن
                </button>
              </div>

              <div className="space-y-4">
                {ROLE_GROUPS.map((group) => (
                  <div key={group.title} className="space-y-2">
                    <div className="text-xs font-extrabold text-slate-400 px-1">{group.title}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {group.roles.map((roleId) => {
                        const r = ROLES[roleId];
                        const val = state.settings.roles[roleId] || 0;
                        return (
                          <div
                            key={roleId}
                            className={`rounded-2xl p-2.5 border flex items-center justify-between ${
                              val > 0 ? 'bg-slate-800/80 border-slate-700' : 'bg-slate-950/60 border-slate-800/60 opacity-75'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xl">{r.emoji}</span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">{r.name}</div>
                                <div className="text-[10px] text-slate-400 truncate">{r.teamLabel}</div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => changeRoleCount(roleId, -1)}
                                className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-700 text-white font-black hover:bg-slate-700"
                              >
                                -
                              </button>
                              <span className="w-4 text-center text-xs font-black text-white tabular-nums">{val}</span>
                              <button
                                type="button"
                                onClick={() => changeRoleCount(roleId, 1)}
                                className="w-7 h-7 rounded-lg bg-rose-600/80 text-white font-black hover:bg-rose-500"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Rules & Options */}
            <div className="rounded-3xl bg-slate-900/90 border border-slate-800 p-4 space-y-3.5">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-amber-400" />
                القواعد والخيارات
              </h3>

              {/* Timers (Discussion & Voting only — Night finishes when roles finish) */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-slate-950 border border-slate-800 p-2.5 text-center">
                  <div className="text-[10px] text-slate-400 mb-1">وقت النقاش (ثانية)</div>
                  <input
                    type="number"
                    min={15}
                    max={600}
                    step={15}
                    value={state.settings.discussionSeconds}
                    onChange={(e) => updateSettings({ discussionSeconds: Number(e.target.value) || 60 })}
                    className="w-full bg-transparent text-center font-black text-white text-base focus:outline-none"
                  />
                </div>
                <div className="rounded-2xl bg-slate-950 border border-slate-800 p-2.5 text-center">
                  <div className="text-[10px] text-slate-400 mb-1">وقت التصويت (ثانية)</div>
                  <input
                    type="number"
                    min={15}
                    max={300}
                    step={5}
                    value={state.settings.votingSeconds}
                    onChange={(e) => updateSettings({ votingSeconds: Number(e.target.value) || 45 })}
                    className="w-full bg-transparent text-center font-black text-white text-base focus:outline-none"
                  />
                </div>
              </div>

              {/* Toggle switches */}
              <div className="space-y-2">
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 cursor-pointer">
                  <span className="text-xs font-bold text-slate-200">كشف دور اللاعب بعد موته</span>
                  <input
                    type="checkbox"
                    checked={state.settings.revealRoleOnDeath}
                    onChange={(e) => updateSettings({ revealRoleOnDeath: e.target.checked })}
                    className="w-4 h-4 accent-rose-600"
                  />
                </label>
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 cursor-pointer">
                  <span className="text-xs font-bold text-slate-200">إظهار عدد الأصوات مباشرة للجميع (تصويت علني)</span>
                  <input
                    type="checkbox"
                    checked={state.settings.publicVotes}
                    onChange={(e) => updateSettings({ publicVotes: e.target.checked })}
                    className="w-4 h-4 accent-rose-600"
                  />
                </label>
              </div>
            </div>

            {/* Add manual player with smart saved-names autocomplete */}
            <NameAutocompleteInput
              value={manualName}
              onChange={setManualName}
              onAdd={handleAddManualName}
              existingNames={state.players.map((p) => p.name)}
              placeholder="ابحث أو أضف لاعب يدوياً (مثلاً: علي)..."
            />

            {/* Joined Players — 3 per row with optional role pinning */}
            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400 px-1">
                تقدر تثبّت دوراً معيناً لأي لاعب من القائمة تحت اسمه، والباقون يتوزعون عشوائياً:
              </div>
              <PlayerList
                players={state.players}
                isHost
                onPinRole={(playerId, role) => socket.emit('host:pinPlayerRole', { playerId, role })}
                onHostKick={(playerId) => socket.emit('host:kickPlayer', { playerId })}
              />
            </div>

            {/* Start / Distribute Button */}
            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={handleDistribute}
              className="w-full py-4 rounded-2xl bg-gradient-to-l from-rose-600 to-red-700 hover:from-rose-500 hover:to-red-600 text-white font-black text-base shadow-xl shadow-rose-950/50 transition"
            >
              🎲 توزيع الأدوار عشوائياً ({state.players.length} لاعبين)
            </motion.button>
          </div>
        )}

        {/* ==================== ROLE REVEAL PHASE ==================== */}
        {state.phase === 'role_reveal' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-indigo-950/40 border border-indigo-500/30 p-4 text-center">
              <h2 className="text-lg font-black text-white mb-1">تم توزيع الأدوار على موبايلات اللاعبين!</h2>
              <p className="text-xs text-slate-300">
                انتظر حتى يطّلع كل لاعب على بطاقته السرية، ثم ابدأ الليلة الأولى.
              </p>
            </div>

            <button
              type="button"
              onClick={() => socket.emit('host:startNight')}
              className="w-full py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-base flex items-center justify-center gap-2 shadow-lg"
            >
              <Moon className="w-5 h-5" />
              <span>بدء الليلة الأولى</span>
            </button>

            <PlayerList
              players={state.players}
              isHost
              showReadyStatus
              onHostToggleAlive={(playerId) => socket.emit('host:toggleAlive', { playerId })}
            />
          </div>
        )}

        {/* ==================== NIGHT PHASE ==================== */}
        {state.phase === 'night' && (() => {
          const na = state.nightActions || {};
          const curRole = na.currentRole;
          const targetMap = {
            mafia: na.computedMafiaTarget,
            jailor: na.jailorTarget,
            roleblocker: na.roleblockerTarget,
            framer: na.framerTarget,
            silencer: na.silencerTarget,
            serial_killer: na.serialKillerTarget,
            doctor: na.doctorTarget,
            bodyguard: na.bodyguardTarget,
            detective: na.detectiveTarget,
            sniper: na.sniperTarget,
            impersonator: na.impersonatorTarget,
          };

          return (
            <div className="space-y-4">
              {/* Host-only Night Reminder when an Impersonator transformed! */}
              {state.pendingNightReminders?.length > 0 && (
                <div className="rounded-3xl bg-amber-500/20 border-2 border-amber-400 p-4 space-y-2 shadow-xl">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-amber-200">
                      🔔 تذكير مهم للمدير (بالليل فقط)
                    </span>
                    <button
                      type="button"
                      onClick={() => socket.emit('host:dismissNightReminders')}
                      className="px-3 py-1 rounded-xl bg-amber-500 text-slate-950 text-xs font-black"
                    >
                      تم إبلاغه ✓
                    </button>
                  </div>
                  {state.pendingNightReminders.map((rem) => {
                    const newRoleInfo = getRoleInfo(rem.newRole);
                    return (
                      <div key={`${rem.playerId}-${rem.newRole}`} className="text-xs text-white font-bold leading-relaxed">
                        أخبر المنتحل (<strong className="text-amber-300">{rem.playerName}</strong>) أن شخصيته أصبحت الآن:{' '}
                        <span className={`inline-block px-2 py-0.5 rounded-full border ${newRoleInfo.badge}`}>
                          {newRoleInfo.emoji} {newRoleInfo.name}
                        </span>{' '}
                        (بعد موت {rem.fromName})!
                      </div>
                    );
                  })}
                </div>
              )}

              <NightWizard
                queue={na.queue || []}
                stepIndex={na.stepIndex || 0}
                alivePlayers={alivePlayers}
                selectedTargetId={targetMap[curRole] || null}
                selectedTargetIds={na.journalistTargets || []}
                pickedByPhone={Boolean(na.pickedByPhone?.[curRole])}
                detectiveResult={na.detectiveResult}
                journalistResult={na.journalistResult}
                onSelectTarget={(targetId) =>
                  socket.emit('host:setNightAction', { type: curRole, targetId })
                }
                onPrev={() => socket.emit('host:nightStep', { action: 'prev' })}
                onSkip={() => socket.emit('host:nightStep', { action: 'skip' })}
                onNext={() => socket.emit('host:nightStep', { action: 'next' })}
              />
            </div>
          );
        })()}

        {/* ==================== DAWN PHASE ==================== */}
        {state.phase === 'dawn' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-slate-900 border border-amber-500/30 p-5 text-center space-y-3">
              <div className="text-3xl">☀️</div>
              <h2 className="text-lg font-black text-white">{state.lastAnnouncement?.message}</h2>
              {state.lastAnnouncement?.hostDetails?.length > 0 && (
                <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 p-3.5 text-right space-y-1.5">
                  <div className="text-xs font-black text-amber-300">🔒 تفاصيل سرية للمدير فقط (منو قتل منو):</div>
                  {state.lastAnnouncement.hostDetails.map((line, i) => (
                    <div key={i} className="text-sm font-bold text-white leading-relaxed">
                      {line}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => socket.emit('host:startDiscussion')}
              className="w-full py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-base transition"
            >
              💬 بدء وقت المناقشة ({state.settings.discussionSeconds} ثانية)
            </button>

            <PlayerList
              players={state.players}
              isHost
              onHostToggleAlive={(playerId) => socket.emit('host:toggleAlive', { playerId })}
            />
          </div>
        )}

        {/* ==================== DISCUSSION PHASE ==================== */}
        {state.phase === 'discussion' && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => socket.emit('host:startVoting')}
              className="w-full py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-base flex items-center justify-center gap-2 shadow-lg transition"
            >
              <Vote className="w-5 h-5" />
              <span>إنهاء النقاش وبدء التصويت الآن</span>
            </button>

            <PlayerList
              players={state.players}
              isHost
              onHostToggleAlive={(playerId) => socket.emit('host:toggleAlive', { playerId })}
            />
          </div>
        )}

        {/* ==================== VOTING PHASE ==================== */}
        {state.phase === 'voting' && (() => {
          const majorityNeeded = Math.floor(alivePlayers.length / 2) + 1;
          const voteLimitReached = state.votes.totalVoted >= alivePlayers.length;
          return (
            <div className="space-y-4">
              <div className="rounded-3xl bg-slate-900 border border-rose-500/30 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-white">
                      {state.votingRound > 1 ? `التصويت رقم ${state.votingRound} (بعد التبرئة)` : 'التصويت الأول'} • الأصوات:{' '}
                      <span className={voteLimitReached ? 'text-rose-400' : 'text-emerald-300'}>
                        {state.votes.totalVoted} / {alivePlayers.length}
                      </span>
                    </div>
                    <div className="text-[11px] text-amber-300 font-bold mt-0.5">
                      المطلوب لأكثر من النصف: {majorityNeeded} أصوات على الأقل
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => socket.emit('host:clearVotes')}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-xs text-slate-300 hover:text-rose-300 flex items-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> تصفير
                  </button>
                </div>

                {voteLimitReached && (
                  <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-3 py-1.5 text-[11px] text-amber-200 font-bold text-center">
                    اكتمل عدد الأصوات ({alivePlayers.length}/{alivePlayers.length}) — اسحب صوتاً بالضغط مرتين إذا أردت التغيير
                  </div>
                )}

                <div className="rounded-2xl bg-slate-950/80 border border-slate-800 px-3 py-2 text-[11px] text-slate-300 flex items-center justify-between">
                  <span>👆 ضغطة واحدة = <strong className="text-emerald-400">+1 صوت</strong></span>
                  <span>👆👆 ضغطتان متتاليتان = <strong className="text-rose-400">-1 صوت</strong></span>
                </div>

                <button
                  type="button"
                  onClick={() => socket.emit('host:tallyVotes')}
                  className="w-full py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg transition"
                >
                  <Gavel className="w-4 h-4" />
                  <span>{state.votingRound > 1 ? 'فرز الأصوات وتنفيذ الحكم' : 'فرز الأصوات (بدء التبرئة)'}</span>
                </button>
              </div>

              <PlayerList
                players={state.players}
                isHost
                selectable
                majorityNeeded={majorityNeeded}
                voteCounts={state.votes.counts}
                mobileVoters={state.votes.mobileVoters || {}}
                onSelect={(targetId) => {
                  if (voteLimitReached) return;
                  sfx.click();
                  socket.emit('host:adjustVote', { targetId, delta: 1 });
                }}
                onDoubleSelect={(targetId) => {
                  sfx.click();
                  socket.emit('host:adjustVote', { targetId, delta: -1 });
                }}
                onHostToggleAlive={(playerId) => socket.emit('host:toggleAlive', { playerId })}
              />
            </div>
          );
        })()}

        {/* ==================== DEFENSE PHASE (30 SECONDS) ==================== */}
        {state.phase === 'defense' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-gradient-to-b from-amber-950/70 via-slate-900 to-slate-950 border border-amber-500/40 p-6 text-center space-y-2 shadow-2xl">
              <div className="text-4xl">⚖️</div>
              <div className="text-xs font-extrabold text-amber-300">نصف دقيقة للتبرئة والدفاع عن النفس</div>
              <h2 className="text-2xl font-black text-white">
                {state.defenseTarget?.name}
              </h2>
              <p className="text-xs text-slate-300">
                حصل على <strong className="text-rose-300">{state.defenseTarget?.votes} أصوات</strong> — الآن دوره يدافع عن نفسه قبل التصويت الثاني.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                sfx.click();
                socket.emit('host:returnToVotingFromDefense');
              }}
              className="w-full py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg transition"
            >
              <Vote className="w-5 h-5" />
              <span>تخطي / العودة للتصويت الثاني (بنفس الأصوات)</span>
            </button>

            <PlayerList
              players={state.players}
              isHost
              voteCounts={state.votes.counts}
              onHostToggleAlive={(playerId) => socket.emit('host:toggleAlive', { playerId })}
            />
          </div>
        )}

        {/* ==================== BOMBER REVENGE PHASE ==================== */}
        {state.phase === 'bomber_revenge' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-gradient-to-b from-orange-950/80 via-rose-950/60 to-slate-950 border border-orange-500/50 p-5 text-center space-y-2">
              <div className="text-4xl">💣</div>
              <h2 className="text-xl font-black text-white">انتقام الانتحاري!</h2>
              <p className="text-xs text-orange-200">
                تم إعدام <strong>{state.bomberRevengePending?.bomberName}</strong> (الانتحاري)! اضغط على لاعب حي ليفجّره معه، أو تخطي.
              </p>
              <button
                type="button"
                onClick={() => socket.emit('host:bomberRevenge', { targetId: null })}
                className="mt-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
              >
                تخطي التفجير
              </button>
            </div>
            <PlayerList
              players={state.players}
              isHost
              selectable
              onSelect={(targetId) => {
                sfx.elimination();
                socket.emit('host:bomberRevenge', { targetId });
              }}
            />
          </div>
        )}

        {/* ==================== EXECUTION RESULT PHASE ==================== */}
        {state.phase === 'execution' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-slate-900 border border-slate-700 p-5 text-center">
              <h2 className="text-lg font-black text-white">{state.lastAnnouncement?.message}</h2>
            </div>

            <button
              type="button"
              onClick={() => socket.emit('host:startNight')}
              className="w-full py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-base flex items-center justify-center gap-2 shadow-lg"
            >
              <Moon className="w-5 h-5" />
              <span>بدء الليلة رقم {state.round + 1}</span>
            </button>

            <PlayerList
              players={state.players}
              isHost
              onHostToggleAlive={(playerId) => socket.emit('host:toggleAlive', { playerId })}
            />
          </div>
        )}

        {/* ==================== ENDED PHASE ==================== */}
        {state.phase === 'ended' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-gradient-to-br from-amber-500/20 via-rose-900/30 to-slate-900 border border-amber-400/40 p-6 text-center space-y-2">
              <div className="text-5xl">🏆</div>
              <h2 className="text-2xl font-black text-white">{state.winner?.title}</h2>
              <p className="text-base text-slate-200">{state.winner?.reason}</p>
            </div>

            <button
              type="button"
              onClick={() => socket.emit('host:returnToLobby')}
              className="w-full py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-base flex items-center justify-center gap-2 shadow-lg"
            >
              <RotateCcw className="w-5 h-5" />
              <span>جولة جديدة بنفس اللاعبين</span>
            </button>

            <PlayerList players={state.players} isHost largeFinalView />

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

function NightSelector({ label, players, value, onChange }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl bg-slate-950/80 border border-slate-800 px-3 py-2.5">
      <span className="text-xs font-bold text-slate-200">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-indigo-500"
      >
        <option value="">— لم يُختر —</option>
        {players.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} ({getRoleInfo(p.role).name})
          </option>
        ))}
      </select>
    </div>
  );
}
