import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  Trash2,
  Moon,
  Play,
  Pause,
  Plus,
  RotateCcw,
  Trophy,
  Vote,
  Gavel,
  Sparkles,
  ScrollText,
} from 'lucide-react';
import { ROLES, ROLE_GROUPS, ROLE_ORDER, getRoleInfo, getSuggestedRolesForCount } from '../data/roles';
import RoleCard3D from '../components/RoleCard3D';
import TimerBar from '../components/TimerBar';
import PlayerList from '../components/PlayerList';
import NameAutocompleteInput from '../components/NameAutocompleteInput';
import NightWizard from '../components/NightWizard';
import { savePlayerNames } from '../utils/playerSuggestions';
import * as engine from '../utils/localGameEngine';
import { sfx } from '../utils/sound';

function cloneRoom(room) {
  return JSON.parse(JSON.stringify(room));
}

export default function PassAndPlay({ onBack }) {
  const [step, setStep] = useState('setup'); // setup | pass | gm
  const [names, setNames] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('mafia_offline_names') || '[]');
      return saved.length ? saved : ['أحمد', 'علي', 'حسين', 'سارة'];
    } catch {
      return ['أحمد', 'علي', 'حسين', 'سارة'];
    }
  });
  const [newName, setNewName] = useState('');
  const [roleCounts, setRoleCounts] = useState(() => getSuggestedRolesForCount(4));
  const [pinnedRoles, setPinnedRoles] = useState({}); // { playerName: roleId }
  const [discussionSeconds, setDiscussionSeconds] = useState(120);
  const [votingSeconds, setVotingSeconds] = useState(45);
  const [room, setRoom] = useState(null);
  const [passIdx, setPassIdx] = useState(0);
  const [error, setError] = useState('');
  const [showLogs, setShowLogs] = useState(false);
  const [confirmEndRound, setConfirmEndRound] = useState(false);

  useEffect(() => {
    localStorage.setItem('mafia_offline_names', JSON.stringify(names));
    savePlayerNames(names);
  }, [names]);

  // Keep screen awake during active offline game
  useEffect(() => {
    if (step === 'setup') return undefined;
    let lock = null;
    if (navigator?.wakeLock?.request) {
      navigator.wakeLock.request('screen').then((l) => { lock = l; }).catch(() => {});
    }
    return () => {
      if (lock) lock.release().catch(() => {});
    };
  }, [step]);

  // 1-second local countdown timer for discussion, voting & defense
  useEffect(() => {
    if (step !== 'gm' || !room?.timer?.running) return undefined;
    const id = setInterval(() => {
      setRoom((prev) => {
        if (!prev || !prev.timer?.running) return prev;
        const next = cloneRoom(prev);
        if (next.timer.remaining <= 1) {
          next.timer.remaining = 0;
          next.timer.running = false;
        } else {
          next.timer.remaining -= 1;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [step, room?.timer?.running]);

  const addNameByString = (raw) => {
    const clean = String(raw || '').trim();
    if (!clean) return;
    sfx.click();
    savePlayerNames([clean]);
    setNames((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
  };

  const removeName = (idx) => {
    setNames((prev) => prev.filter((_, i) => i !== idx));
  };

  const changeRole = (id, delta) => {
    sfx.click();
    setRoleCounts((prev) => ({
      ...prev,
      [id]: Math.max(0, Math.min(6, (prev[id] || 0) + delta)),
    }));
  };

  const applySuggestedRoles = () => {
    sfx.click();
    setRoleCounts(getSuggestedRolesForCount(names.length));
  };

  const startDistribution = () => {
    setError('');
    const newRoom = engine.createLocalRoom('المدير');
    newRoom.settings.roles = { ...newRoom.settings.roles, ...roleCounts };
    newRoom.settings.discussionSeconds = discussionSeconds;
    newRoom.settings.votingSeconds = votingSeconds;
    newRoom.players = names.map((name, i) => ({
      id: `p_${i}_${Date.now()}`,
      name,
      connected: true,
      role: null,
      pinnedRole: pinnedRoles[name] || null,
      alive: true,
      sniperUsed: false,
      readySeen: false,
    }));

    const res = engine.assignRoles(newRoom);
    if (res.error) {
      setError(res.error);
      return;
    }

    sfx.cardFlip();
    setRoom(newRoom);
    setPassIdx(0);
    setStep('pass');
  };

  const updateRoom = (mutator) => {
    setRoom((prev) => {
      if (!prev) return prev;
      const next = cloneRoom(prev);
      mutator(next);
      return next;
    });
  };

  const totalSpecial = ROLE_ORDER.reduce((s, r) => s + (roleCounts[r] || 0), 0);
  const autoCitizens = Math.max(0, names.length - totalSpecial);

  const hostView = room ? engine.getHostState(room, '') : null;
  const alivePlayers = hostView ? hostView.players.filter((p) => p.alive) : [];

  return (
    <div className="min-h-screen bg-[#0b0d17] pb-24">
      <header className="sticky top-0 z-30 bg-[#0b0d17]/95 backdrop-blur-md border-b border-slate-800 px-4 safe-header-top pb-3">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5"
          >
            <ArrowRight className="w-4 h-4" /> رجوع
          </button>
          <span className="font-black text-white text-sm">وضع أوفلاين (موبايل واحد)</span>
          {step !== 'setup' && hostView?.phase !== 'ended' ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmEndRound((v) => !v)}
                className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-extrabold flex items-center gap-1"
                title="إنهاء وإعادة الجولة"
              >
                <RotateCcw className="w-3.5 h-3.5" /> إنهاء
              </button>
              {step === 'gm' && (
                <button
                  type="button"
                  onClick={() => setShowLogs((v) => !v)}
                  className={`p-2 rounded-xl border ${
                    showLogs ? 'bg-indigo-600/30 border-indigo-500 text-indigo-300' : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  <ScrollText className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <div className="w-10" />
          )}
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-5 space-y-5">
        {confirmEndRound && step !== 'setup' && hostView?.phase !== 'ended' && (
          <div className="rounded-2xl bg-amber-500/15 border border-amber-400/50 p-3.5 flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-extrabold text-amber-100">
              إنهاء الجولة والعودة لإعادة التوزيع بنفس الأسماء؟
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  setConfirmEndRound(false);
                  setRoom(null);
                  setPassIdx(0);
                  setStep('setup');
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

        {error && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-xs text-rose-200 font-bold text-center">
            {error}
          </div>
        )}

        {/* ==================== SETUP ==================== */}
        {step === 'setup' && (
          <div className="space-y-5">
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-white">أسماء اللاعبين ({names.length})</h3>
                {names.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setNames([])}
                    className="text-[11px] text-slate-400 hover:text-rose-400"
                  >
                    مسح الكل
                  </button>
                )}
              </div>

              <NameAutocompleteInput
                value={newName}
                onChange={setNewName}
                onAdd={addNameByString}
                existingNames={names}
                placeholder="ابحث أو أضف اسم لاعب (مثلاً: علي)..."
                buttonColor="bg-emerald-600 hover:bg-emerald-500"
              />

              <div className="grid grid-cols-3 gap-2 pt-1">
                {names.map((n, idx) => (
                  <div
                    key={n}
                    className="rounded-2xl bg-slate-800/85 border border-slate-700 p-2 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-white truncate">{n}</span>
                      <button type="button" onClick={() => removeName(idx)} className="text-slate-400 hover:text-rose-400 shrink-0">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <select
                      value={pinnedRoles[n] || ''}
                      onChange={(e) => setPinnedRoles((prev) => ({ ...prev, [n]: e.target.value || null }))}
                      className={`w-full rounded-xl px-1.5 py-1 text-[10px] font-bold border focus:outline-none ${
                        pinnedRoles[n]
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
                ))}
              </div>
            </div>

            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-extrabold text-white">الأدوار</h3>
                  <span className="text-xs text-slate-400">
                    المواطنون تلقائياً: <strong className="text-indigo-300">{autoCitizens}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={applySuggestedRoles}
                  className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" /> اقتراح أدوار متوازن
                </button>
              </div>

              <div className="space-y-3">
                {ROLE_GROUPS.map((group) => (
                  <div key={group.title} className="space-y-1.5">
                    <div className="text-xs font-extrabold text-slate-400 px-1">{group.title}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {group.roles.map((id) => {
                        const r = ROLES[id];
                        const val = roleCounts[id] || 0;
                        return (
                          <div
                            key={id}
                            className={`rounded-2xl p-2.5 border flex items-center justify-between ${
                              val > 0 ? 'bg-slate-800/80 border-slate-700' : 'bg-slate-950/60 border-slate-800/60 opacity-75'
                            }`}
                          >
                            <span className="text-xs font-bold text-white">
                              {r.emoji} {r.name}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => changeRole(id, -1)}
                                className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-700 text-white font-black"
                              >
                                -
                              </button>
                              <span className="w-4 text-center text-xs font-black text-white tabular-nums">{val}</span>
                              <button
                                type="button"
                                onClick={() => changeRole(id, 1)}
                                className="w-7 h-7 rounded-lg bg-emerald-600 text-white font-black"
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

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3 text-center">
                <div className="text-[11px] text-slate-400 mb-1">وقت النقاش (ثانية)</div>
                <input
                  type="number"
                  min={15}
                  max={600}
                  step={15}
                  value={discussionSeconds}
                  onChange={(e) => setDiscussionSeconds(Number(e.target.value) || 60)}
                  className="w-full bg-transparent text-center font-black text-white text-base focus:outline-none"
                />
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3 text-center">
                <div className="text-[11px] text-slate-400 mb-1">وقت التصويت (ثانية)</div>
                <input
                  type="number"
                  min={15}
                  max={300}
                  step={5}
                  value={votingSeconds}
                  onChange={(e) => setVotingSeconds(Number(e.target.value) || 45)}
                  className="w-full bg-transparent text-center font-black text-white text-base focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={startDistribution}
              className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-base shadow-lg transition"
            >
              🎲 توزيع الأدوار وتمرير الموبايل ({names.length} لاعبين)
            </button>
          </div>
        )}

        {/* ==================== PASS PHONE TO REVEAL ==================== */}
        {step === 'pass' && room && room.players[passIdx] && (() => {
          const curP = room.players[passIdx];
          const canSeeMafia = engine.MAFIA_KILLING_ROLES.has(curP.role) || curP.role === 'traitor';
          const allies = canSeeMafia
            ? room.players.filter((p) => p.id !== curP.id && engine.MAFIA_KILLING_ROLES.has(p.role))
            : [];

          return (
            <div className="space-y-5 text-center">
              <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4">
                <div className="text-xs text-slate-400">
                  اللاعب {passIdx + 1} من {room.players.length}
                </div>
                <h2 className="text-2xl font-black text-white mt-1">
                  مرّر الموبايل إلى: <span className="text-emerald-400">{curP.name}</span>
                </h2>
              </div>

              <RoleCard3D key={curP.id} roleId={curP.role} mafiaAllies={allies} />

              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  if (passIdx + 1 < room.players.length) {
                    setPassIdx(passIdx + 1);
                  } else {
                    sfx.nightFall();
                    updateRoom((r) => engine.startNight(r));
                    setStep('gm');
                  }
                }}
                className="w-full py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-base transition"
              >
                {passIdx + 1 < room.players.length ? 'شفت دوري — مرّر للاعب التالي' : 'الكل شاف دوره — ابدأ الليلة الأولى 🌙'}
              </button>
            </div>
          );
        })()}

        {/* ==================== OFFLINE FULL GM FLOW ==================== */}
        {step === 'gm' && hostView && (
          <div className="space-y-4">
            {showLogs && (
              <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-2 max-h-56 overflow-y-auto">
                <div className="text-xs font-extrabold text-indigo-300 mb-1">سجل أحداث الجولة</div>
                {hostView.logs.map((l) => (
                  <div key={l.id} className="text-xs text-slate-300 flex items-center justify-between border-b border-slate-800/60 pb-1.5">
                    <span>{l.text}</span>
                    <span className="text-[10px] text-slate-500 shrink-0 mr-2">{l.time}</span>
                  </div>
                ))}
              </div>
            )}

            {(hostView.phase === 'discussion' || hostView.phase === 'voting' || hostView.phase === 'defense') && (
              <div className="space-y-2">
                <TimerBar
                  timer={hostView.timer}
                  label={
                    hostView.phase === 'discussion'
                      ? 'وقت المناقشة'
                      : hostView.phase === 'defense'
                      ? 'وقت التبرئة (نصف دقيقة)'
                      : 'وقت التصويت'
                  }
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => updateRoom((r) => { r.timer.running = !r.timer.running; })}
                    className="flex-1 py-2 rounded-xl bg-slate-800 text-xs font-bold text-white flex items-center justify-center gap-1.5"
                  >
                    {hostView.timer.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{hostView.timer.running ? 'إيقاف مؤقت' : 'استئناف'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateRoom((r) => {
                      r.timer.remaining += 30;
                      r.timer.total = Math.max(r.timer.total, r.timer.remaining);
                    })}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold text-emerald-300 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> 30 ثانية
                  </button>
                </div>
              </div>
            )}

            {/* NIGHT */}
            {hostView.phase === 'night' && (() => {
              const na = hostView.nightActions || {};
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
                  {hostView.pendingNightReminders?.length > 0 && (
                    <div className="rounded-3xl bg-amber-500/20 border-2 border-amber-400 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-black text-amber-200">🔔 تذكير مهم للمدير</span>
                        <button
                          type="button"
                          onClick={() => updateRoom((r) => { r.pendingNightReminders = []; })}
                          className="px-3 py-1 rounded-xl bg-amber-500 text-slate-950 text-xs font-black"
                        >
                          تم ✓
                        </button>
                      </div>
                      {hostView.pendingNightReminders.map((rem) => {
                        const nr = getRoleInfo(rem.newRole);
                        return (
                          <div key={rem.playerId} className="text-xs text-white font-bold">
                            أخبر المنتحل (<strong>{rem.playerName}</strong>) أن شخصيته أصبحت الآن: {nr.emoji} {nr.name}!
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
                    detectiveResult={na.detectiveResult}
                    journalistResult={na.journalistResult}
                    onSelectTarget={(targetId) =>
                      updateRoom((r) => {
                        const act = r.nightActions;
                        const simpleMap = {
                          mafia: 'mafiaTarget',
                          jailor: 'jailorTarget',
                          roleblocker: 'roleblockerTarget',
                          framer: 'framerTarget',
                          silencer: 'silencerTarget',
                          serial_killer: 'serialKillerTarget',
                          doctor: 'doctorTarget',
                          bodyguard: 'bodyguardTarget',
                          sniper: 'sniperTarget',
                          impersonator: 'impersonatorTarget',
                        };
                        if (simpleMap[curRole]) {
                          act[simpleMap[curRole]] = targetId || null;
                          if (curRole === 'impersonator') {
                            const imp = r.players.find((p) => p.role === 'impersonator' && p.alive);
                            if (imp) imp.impersonatorTargetId = targetId || null;
                          }
                        } else if (curRole === 'detective') {
                          act.detectiveTarget = targetId || null;
                          if (targetId) {
                            const t = r.players.find((p) => p.id === targetId);
                            if (t) act.detectiveResult = engine.computeDetectiveResult(r, t);
                          } else {
                            act.detectiveResult = null;
                          }
                        } else if (curRole === 'journalist') {
                          if (!targetId) {
                            act.journalistTargets = [];
                            act.journalistResult = null;
                          } else {
                            let list = [...(act.journalistTargets || [])];
                            if (list.includes(targetId)) list = list.filter((id) => id !== targetId);
                            else if (list.length >= 2) list = [list[1], targetId];
                            else list.push(targetId);
                            act.journalistTargets = list;
                            act.journalistResult =
                              list.length === 2 ? engine.computeJournalistResult(r, list[0], list[1]) : null;
                          }
                        }
                      })
                    }
                    onPrev={() =>
                      updateRoom((r) => {
                        r.nightActions.stepIndex = Math.max(0, r.nightActions.stepIndex - 1);
                      })
                    }
                    onSkip={() =>
                      updateRoom((r) => {
                        const act = r.nightActions;
                        const q = act.queue || [];
                        if (act.stepIndex + 1 < q.length) act.stepIndex += 1;
                        else {
                          engine.resolveNight(r);
                          if (r.phase === 'ended') sfx.victory();
                          else if (r.lastAnnouncement?.killed?.length) sfx.elimination();
                          else sfx.dawnRise();
                        }
                      })
                    }
                    onNext={() =>
                      updateRoom((r) => {
                        const act = r.nightActions;
                        const q = act.queue || [];
                        if (act.stepIndex + 1 < q.length) act.stepIndex += 1;
                        else {
                          engine.resolveNight(r);
                          if (r.phase === 'ended') sfx.victory();
                          else if (r.lastAnnouncement?.killed?.length) sfx.elimination();
                          else sfx.dawnRise();
                        }
                      })
                    }
                  />
                </div>
              );
            })()}

            {/* DAWN */}
            {hostView.phase === 'dawn' && (
              <div className="space-y-4">
                <div className="rounded-3xl bg-slate-900 border border-amber-500/30 p-5 text-center space-y-3">
                  <div className="text-3xl">☀️</div>
                  <h2 className="text-lg font-black text-white">{hostView.lastAnnouncement?.message}</h2>
                  {hostView.lastAnnouncement?.hostDetails?.length > 0 && (
                    <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 p-3.5 text-right space-y-1.5">
                      <div className="text-xs font-black text-amber-300">🔒 تفاصيل سرية للمدير فقط (منو قتل منو):</div>
                      {hostView.lastAnnouncement.hostDetails.map((line, i) => (
                        <div key={i} className="text-sm font-bold text-white leading-relaxed">
                          {line}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => updateRoom((r) => engine.startDiscussion(r))}
                  className="w-full py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-base"
                >
                  💬 بدء وقت المناقشة ({hostView.settings.discussionSeconds} ثانية)
                </button>
                <PlayerList
                  players={hostView.players}
                  isHost
                  onHostToggleAlive={(pid) => updateRoom((r) => {
                    const p = r.players.find((x) => x.id === pid);
                    if (p) {
                      p.alive = !p.alive;
                      if (!p.alive) engine.checkImpersonatorTransforms(r);
                    }
                  })}
                />
              </div>
            )}

            {/* DISCUSSION */}
            {hostView.phase === 'discussion' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => updateRoom((r) => engine.startVoting(r))}
                  className="w-full py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-base flex items-center justify-center gap-2 shadow-lg"
                >
                  <Vote className="w-5 h-5" /> إنهاء النقاش وبدء التصويت الآن
                </button>
                <PlayerList
                  players={hostView.players}
                  isHost
                  onHostToggleAlive={(pid) => updateRoom((r) => {
                    const p = r.players.find((x) => x.id === pid);
                    if (p) p.alive = !p.alive;
                  })}
                />
              </div>
            )}

            {/* VOTING */}
            {hostView.phase === 'voting' && (() => {
              const majorityNeeded = Math.floor(alivePlayers.length / 2) + 1;
              const voteLimitReached = hostView.votes.totalVoted >= alivePlayers.length;
              return (
                <div className="space-y-4">
                  <div className="rounded-3xl bg-slate-900 border border-rose-500/30 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-extrabold text-white">
                          {hostView.votingRound > 1 ? `التصويت رقم ${hostView.votingRound} (بعد التبرئة)` : 'التصويت الأول'} • الأصوات:{' '}
                          <span className={voteLimitReached ? 'text-rose-400' : 'text-emerald-300'}>
                            {hostView.votes.totalVoted} / {alivePlayers.length}
                          </span>
                        </div>
                        <div className="text-[11px] text-amber-300 font-bold mt-0.5">
                          المطلوب لأكثر من النصف: {majorityNeeded} أصوات على الأقل
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateRoom((r) => { r.votes = {}; r.hostVoteAdjustments = {}; })}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-xs text-slate-300 hover:text-rose-300 flex items-center gap-1"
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
                      onClick={() => updateRoom((r) => {
                        engine.tallyVotes(r);
                        if (r.phase === 'ended') sfx.victory();
                        else if (r.lastAnnouncement?.killed?.length) sfx.elimination();
                      })}
                      className="w-full py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg"
                    >
                      <Gavel className="w-4 h-4" />
                      <span>{hostView.votingRound > 1 ? 'فرز الأصوات وتنفيذ الحكم' : 'فرز الأصوات (بدء التبرئة)'}</span>
                    </button>
                  </div>

                  <PlayerList
                    players={hostView.players}
                    isHost
                    selectable
                    majorityNeeded={majorityNeeded}
                    voteCounts={hostView.votes.counts}
                    onSelect={(targetId) => {
                      if (voteLimitReached) return;
                      sfx.click();
                      updateRoom((r) => {
                        r.hostVoteAdjustments[targetId] = (Number(r.hostVoteAdjustments[targetId]) || 0) + 1;
                      });
                    }}
                    onDoubleSelect={(targetId) => {
                      sfx.click();
                      updateRoom((r) => {
                        const cur = Number(r.hostVoteAdjustments[targetId]) || 0;
                        if (cur > 0) r.hostVoteAdjustments[targetId] = cur - 1;
                      });
                    }}
                  />
                </div>
              );
            })()}

            {/* DEFENSE (30s) */}
            {hostView.phase === 'defense' && (
              <div className="space-y-4">
                <div className="rounded-3xl bg-gradient-to-b from-amber-950/70 via-slate-900 to-slate-950 border border-amber-500/40 p-6 text-center space-y-2">
                  <div className="text-4xl">⚖️</div>
                  <div className="text-xs font-extrabold text-amber-300">نصف دقيقة للتبرئة والدفاع عن النفس</div>
                  <h2 className="text-2xl font-black text-white">{hostView.defenseTarget?.name}</h2>
                  <p className="text-xs text-slate-300">
                    حصل على <strong className="text-rose-300">{hostView.defenseTarget?.votes} أصوات</strong> — الآن دوره يدافع عن نفسه.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updateRoom((r) => engine.startVoting(r, true))}
                  className="w-full py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm flex items-center justify-center gap-2"
                >
                  <Vote className="w-5 h-5" /> تخطي / العودة للتصويت الثاني (بنفس الأصوات)
                </button>
                <PlayerList players={hostView.players} isHost voteCounts={hostView.votes.counts} />
              </div>
            )}

            {/* BOMBER REVENGE */}
            {hostView.phase === 'bomber_revenge' && (
              <div className="space-y-4">
                <div className="rounded-3xl bg-gradient-to-b from-orange-950/80 via-rose-950/60 to-slate-950 border border-orange-500/50 p-5 text-center space-y-2">
                  <div className="text-4xl">💣</div>
                  <h2 className="text-xl font-black text-white">انتقام الانتحاري!</h2>
                  <p className="text-xs text-orange-200">
                    اضغط على لاعب حي ليفجّره {hostView.bomberRevengePending?.bomberName} معه، أو تخطي.
                  </p>
                  <button
                    type="button"
                    onClick={() => updateRoom((r) => engine.resolveBomberRevenge(r, null))}
                    className="mt-2 px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-300"
                  >
                    تخطي التفجير
                  </button>
                </div>
                <PlayerList
                  players={hostView.players}
                  isHost
                  selectable
                  onSelect={(targetId) => {
                    sfx.elimination();
                    updateRoom((r) => {
                      engine.resolveBomberRevenge(r, targetId);
                      if (r.phase === 'ended') sfx.victory();
                    });
                  }}
                />
              </div>
            )}

            {/* EXECUTION RESULT */}
            {hostView.phase === 'execution' && (
              <div className="space-y-4">
                <div className="rounded-3xl bg-slate-900 border border-slate-700 p-5 text-center">
                  <h2 className="text-lg font-black text-white">{hostView.lastAnnouncement?.message}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sfx.nightFall();
                    updateRoom((r) => {
                      r.round += 1;
                      engine.startNight(r);
                    });
                  }}
                  className="w-full py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-base flex items-center justify-center gap-2"
                >
                  <Moon className="w-5 h-5" /> بدء الليلة رقم {hostView.round + 1}
                </button>
                <PlayerList players={hostView.players} isHost />
              </div>
            )}

            {/* ENDED */}
            {hostView.phase === 'ended' && (
              <div className="space-y-4">
                <div className="rounded-3xl bg-gradient-to-br from-amber-500/20 via-rose-900/30 to-slate-900 border border-amber-400/40 p-6 text-center space-y-2">
                  <Trophy className="w-12 h-12 text-amber-400 mx-auto" />
                  <h2 className="text-2xl font-black text-white">{hostView.winner?.title}</h2>
                  <p className="text-base text-slate-200">{hostView.winner?.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('setup')}
                  className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-base flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-5 h-5" /> جولة جديدة
                </button>
                <PlayerList players={hostView.players} isHost largeFinalView />
                {hostView.logs?.length > 0 && (
                  <div className="rounded-3xl bg-slate-900/95 border border-slate-700 p-5 space-y-2.5">
                    <div className="text-base font-black text-amber-300">📜 التقرير النهائي لأحداث الجولة</div>
                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {hostView.logs.map((l) => (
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
          </div>
        )}
      </main>
    </div>
  );
}
