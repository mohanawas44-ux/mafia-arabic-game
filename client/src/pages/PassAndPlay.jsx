import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  UserPlus,
  Trash2,
  Moon,
  Sun,
  Play,
  Pause,
  RotateCcw,
  Skull,
  HeartPulse,
  Trophy,
} from 'lucide-react';
import { ROLES, ROLE_ORDER, getRoleInfo } from '../data/roles';
import RoleCard3D from '../components/RoleCard3D';
import TimerBar from '../components/TimerBar';
import NameAutocompleteInput from '../components/NameAutocompleteInput';
import NightWizard from '../components/NightWizard';
import { savePlayerNames } from '../utils/playerSuggestions';
import { sfx } from '../utils/sound';

const MAFIA_TEAM = new Set(['mafia', 'godfather']);

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function PassAndPlay({ onBack }) {
  const [step, setStep] = useState('setup'); // setup | pass | gm | ended
  const [names, setNames] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('mafia_offline_names') || '[]');
      return saved.length ? saved : ['أحمد', 'علي', 'حسين', 'سارة'];
    } catch {
      return ['أحمد', 'علي', 'حسين', 'سارة'];
    }
  });
  const [newName, setNewName] = useState('');
  const [roleCounts, setRoleCounts] = useState({
    mafia: 1,
    godfather: 0,
    doctor: 1,
    detective: 1,
    sniper: 0,
    jester: 0,
  });
  const [players, setPlayers] = useState([]);
  const [passIdx, setPassIdx] = useState(0);
  const [round, setRound] = useState(1);
  const [gmPhase, setGmPhase] = useState('night'); // night | day
  const [nightPicks, setNightPicks] = useState({ mafia: null, doctor: null, detective: null, sniper: null });
  const [nightStepIndex, setNightStepIndex] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const [winner, setWinner] = useState(null);
  const [error, setError] = useState('');

  // Local countdown timer
  const [timer, setTimer] = useState({ remaining: 120, total: 120, running: false });

  useEffect(() => {
    localStorage.setItem('mafia_offline_names', JSON.stringify(names));
    savePlayerNames(names);
  }, [names]);

  useEffect(() => {
    if (!timer.running) return undefined;
    const id = setInterval(() => {
      setTimer((t) => {
        if (t.remaining <= 1) return { ...t, remaining: 0, running: false };
        return { ...t, remaining: t.remaining - 1 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timer.running]);

  const addNameByString = (raw) => {
    const clean = String(raw || '').trim();
    if (!clean) return;
    if (names.includes(clean)) return;
    sfx.click();
    savePlayerNames([clean]);
    setNames([...names, clean]);
  };

  const removeName = (idx) => {
    setNames(names.filter((_, i) => i !== idx));
  };

  const changeRole = (id, delta) => {
    sfx.click();
    setRoleCounts((prev) => ({
      ...prev,
      [id]: Math.max(0, Math.min(6, (prev[id] || 0) + delta)),
    }));
  };

  const startDistribution = () => {
    setError('');
    if (names.length < 3) {
      setError('أضف 3 لاعبين على الأقل.');
      return;
    }
    const pool = [];
    ROLE_ORDER.forEach((r) => {
      for (let i = 0; i < (roleCounts[r] || 0); i++) pool.push(r);
    });
    const mafiaTotal = (roleCounts.mafia || 0) + (roleCounts.godfather || 0);
    if (mafiaTotal < 1) {
      setError('يجب اختيار مافيا واحد على الأقل.');
      return;
    }
    if (pool.length > names.length) {
      setError('عدد الأدوار المختارة أكبر من عدد اللاعبين.');
      return;
    }
    while (pool.length < names.length) pool.push('citizen');

    const shuffled = shuffle(pool);
    const assigned = names.map((name, i) => ({
      id: `p_${i}`,
      name,
      role: shuffled[i],
      alive: true,
      sniperUsed: false,
    }));

    sfx.cardFlip();
    setPlayers(assigned);
    setPassIdx(0);
    setRound(1);
    setGmPhase('night');
    setAnnouncement('');
    setWinner(null);
    setStep('pass');
  };

  const checkWin = (list, executedPlayer = null) => {
    if (executedPlayer && executedPlayer.role === 'jester') {
      return {
        title: 'فاز الجوكر! 🃏',
        reason: `أقنع ${executedPlayer.name} الجميع بإعدامه وفاز وحده!`,
      };
    }
    const alive = list.filter((p) => p.alive);
    const aliveMafia = alive.filter((p) => MAFIA_TEAM.has(p.role));
    const aliveOthers = alive.filter((p) => !MAFIA_TEAM.has(p.role));
    if (aliveMafia.length === 0) {
      return { title: 'فاز المواطنون! 🛡️', reason: 'تم القضاء على جميع أفراد المافيا.' };
    }
    if (aliveMafia.length >= aliveOthers.length) {
      return { title: 'فازت المافيا! 🔫', reason: 'سيطرت المافيا على المدينة بالكامل.' };
    }
    return null;
  };

  const resolveOfflineNight = () => {
    const next = players.map((p) => ({ ...p }));
    const killedNames = [];
    let saved = false;

    if (nightPicks.mafia) {
      if (nightPicks.doctor === nightPicks.mafia) {
        saved = true;
      } else {
        const t = next.find((p) => p.id === nightPicks.mafia && p.alive);
        if (t) {
          t.alive = false;
          killedNames.push(t.name);
        }
      }
    }

    if (nightPicks.sniper) {
      const sniper = next.find((p) => p.role === 'sniper' && p.alive && !p.sniperUsed);
      const t = next.find((p) => p.id === nightPicks.sniper && p.alive);
      if (sniper && t) {
        sniper.sniperUsed = true;
        if (nightPicks.doctor !== t.id) {
          t.alive = false;
          if (!killedNames.includes(t.name)) killedNames.push(t.name);
        } else {
          saved = true;
        }
      }
    }

    setPlayers(next);
    setNightPicks({ mafia: null, doctor: null, detective: null, sniper: null });
    setNightStepIndex(0);

    if (killedNames.length > 0) {
      sfx.elimination();
      setAnnouncement(`استيقظت المدينة على مقتل: ${killedNames.join(' و ')} 💀`);
    } else {
      sfx.dawnRise();
      setAnnouncement(saved ? 'نجح الطبيب في إنقاذ الضحية! لم يمت أحد 🛡️' : 'صباح هادئ! لم يمت أحد الليلة ☀️');
    }

    const win = checkWin(next);
    if (win) {
      sfx.victory();
      setWinner(win);
      setStep('ended');
    } else {
      setGmPhase('day');
      setTimer({ remaining: 120, total: 120, running: true });
    }
  };

  const toggleAliveOffline = (playerId, isExecution = false) => {
    sfx.click();
    let executed = null;
    const next = players.map((p) => {
      if (p.id === playerId) {
        const nextAlive = !p.alive;
        if (!nextAlive && isExecution) executed = p;
        return { ...p, alive: nextAlive };
      }
      return p;
    });
    setPlayers(next);
    const win = checkWin(next, executed);
    if (win) {
      sfx.victory();
      setWinner(win);
      setStep('ended');
    }
  };

  const totalSpecial = ROLE_ORDER.reduce((s, r) => s + (roleCounts[r] || 0), 0);
  const autoCitizens = Math.max(0, names.length - totalSpecial);
  const alivePlayers = players.filter((p) => p.alive);

  return (
    <div className="min-h-screen bg-[#0b0d17] pb-20">
      <header className="sticky top-0 z-30 bg-[#0b0d17]/90 backdrop-blur-md border-b border-slate-800 px-4 py-3">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5"
          >
            <ArrowRight className="w-4 h-4" /> رجوع
          </button>
          <span className="font-black text-white text-sm">وضع أوفلاين (موبايل واحد)</span>
          <div className="w-14" />
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-5 space-y-5">
        {error && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-xs text-rose-200 font-bold text-center">
            {error}
          </div>
        )}

        {/* ==================== SETUP ==================== */}
        {step === 'setup' && (
          <div className="space-y-5">
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-white">أسماء اللاعبين ({names.length})</h3>
              <NameAutocompleteInput
                value={newName}
                onChange={setNewName}
                onAdd={addNameByString}
                existingNames={names}
                placeholder="ابحث أو أضف اسم لاعب (مثلاً: علي)..."
                buttonColor="bg-emerald-600 hover:bg-emerald-500"
              />

              <div className="flex flex-wrap gap-2">
                {names.map((n, idx) => (
                  <span
                    key={n}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-white"
                  >
                    <span>{n}</span>
                    <button type="button" onClick={() => removeName(idx)} className="text-slate-400 hover:text-rose-400">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-white">الأدوار</h3>
                <span className="text-xs text-slate-400">
                  المواطنون تلقائياً: <strong className="text-indigo-300">{autoCitizens}</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ROLE_ORDER.map((id) => {
                  const r = ROLES[id];
                  return (
                    <div key={id} className="rounded-2xl bg-slate-950 border border-slate-800 p-2.5 flex items-center justify-between">
                      <span className="text-xs font-bold text-white">
                        {r.emoji} {r.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => changeRole(id, -1)}
                          className="w-7 h-7 rounded-lg bg-slate-800 text-white font-black"
                        >
                          -
                        </button>
                        <span className="w-4 text-center text-xs font-black text-white">{roleCounts[id] || 0}</span>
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

            <button
              type="button"
              onClick={startDistribution}
              className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-base shadow-lg transition"
            >
              🎲 توزيع الأدوار وتمرير الموبايل
            </button>
          </div>
        )}

        {/* ==================== PASS PHONE TO REVEAL ==================== */}
        {step === 'pass' && players[passIdx] && (
          <div className="space-y-5 text-center">
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-xs text-slate-400">
                اللاعب {passIdx + 1} من {players.length}
              </div>
              <h2 className="text-2xl font-black text-white mt-1">
                مرّر الموبايل إلى: <span className="text-emerald-400">{players[passIdx].name}</span>
              </h2>
            </div>

            <RoleCard3D
              key={players[passIdx].id}
              roleId={players[passIdx].role}
              mafiaAllies={
                MAFIA_TEAM.has(players[passIdx].role)
                  ? players.filter((p) => p.id !== players[passIdx].id && MAFIA_TEAM.has(p.role))
                  : []
              }
            />

            <button
              type="button"
              onClick={() => {
                sfx.click();
                if (passIdx + 1 < players.length) {
                  setPassIdx(passIdx + 1);
                } else {
                  sfx.nightFall();
                  setStep('gm');
                }
              }}
              className="w-full py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-base transition"
            >
              {passIdx + 1 < players.length ? 'شفت دوري — مرّر للاعب التالي' : 'الكل شاف دوره — افتح لوحة المدير'}
            </button>
          </div>
        )}

        {/* ==================== OFFLINE GM BOARD ==================== */}
        {step === 'gm' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl bg-slate-900 border border-slate-800 px-4 py-3">
              <span className="text-sm font-black text-white">
                {gmPhase === 'night' ? `🌙 الليلة رقم ${round}` : `☀️ نهار الجولة ${round}`}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sfx.nightFall();
                    setGmPhase('night');
                    setTimer((t) => ({ ...t, running: false }));
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                    gmPhase === 'night' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  ليل
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx.dawnRise();
                    setGmPhase('day');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                    gmPhase === 'day' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  نهار
                </button>
              </div>
            </div>

            {announcement && (
              <div className="rounded-2xl bg-amber-500/15 border border-amber-500/40 px-4 py-3 text-sm font-extrabold text-amber-200 text-center">
                {announcement}
              </div>
            )}

            {gmPhase === 'night' ? (() => {
              const queue = [];
              if (players.some((p) => MAFIA_TEAM.has(p.role) && p.alive)) queue.push('mafia');
              if (players.some((p) => p.role === 'doctor' && p.alive)) queue.push('doctor');
              if (players.some((p) => p.role === 'detective' && p.alive)) queue.push('detective');
              if (players.some((p) => p.role === 'sniper' && p.alive && !p.sniperUsed)) queue.push('sniper');

              const safeIdx = Math.min(nightStepIndex, Math.max(0, queue.length - 1));
              const curRole = queue[safeIdx];
              const detectiveTarget = nightPicks.detective
                ? players.find((p) => p.id === nightPicks.detective)
                : null;
              const detectiveResult = detectiveTarget
                ? {
                    targetId: detectiveTarget.id,
                    targetName: detectiveTarget.name,
                    isMafia: detectiveTarget.role === 'mafia',
                  }
                : null;

              return (
                <NightWizard
                  queue={queue}
                  stepIndex={safeIdx}
                  alivePlayers={alivePlayers}
                  selectedTargetId={curRole ? nightPicks[curRole] : null}
                  detectiveResult={detectiveResult}
                  onSelectTarget={(targetId) =>
                    setNightPicks((prev) => ({ ...prev, [curRole]: targetId }))
                  }
                  onPrev={() => setNightStepIndex((i) => Math.max(0, i - 1))}
                  onSkip={() => {
                    setNightPicks((prev) => ({ ...prev, [curRole]: null }));
                    if (safeIdx + 1 < queue.length) setNightStepIndex(safeIdx + 1);
                    else resolveOfflineNight();
                  }}
                  onNext={() => {
                    if (safeIdx + 1 < queue.length) setNightStepIndex(safeIdx + 1);
                    else resolveOfflineNight();
                  }}
                />
              );
            })() : (
              <div className="space-y-3">
                <TimerBar timer={timer} label="مؤقت النقاش والتصويت" />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTimer((t) => ({ ...t, running: !t.running }))}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    {timer.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {timer.running ? 'إيقاف' : 'تشغيل'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimer({ remaining: 120, total: 120, running: true })}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
                  >
                    إعادة 2:00
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sfx.nightFall();
                      setRound((r) => r + 1);
                      setNightStepIndex(0);
                      setNightPicks({ mafia: null, doctor: null, detective: null, sniper: null });
                      setGmPhase('night');
                      setTimer((t) => ({ ...t, running: false }));
                    }}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-black"
                  >
                    الليلة التالية 🌙
                  </button>
                </div>
              </div>
            )}

            {/* Players list with secret GM roles & quick eliminate/revive */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-400">
                قائمة اللاعبين (اضغط على الجمجمة لإعدام/إقصاء لاعب بالتصويت)
              </div>
              {players.map((p) => {
                const role = getRoleInfo(p.role);
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl p-3 border flex items-center justify-between ${
                      p.alive ? 'bg-slate-900 border-slate-800' : 'bg-slate-950/60 border-slate-800/60 opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{role.emoji}</span>
                      <div>
                        <div className={`text-sm font-bold ${p.alive ? 'text-white' : 'line-through text-slate-400'}`}>
                          {p.name}
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${role.badge}`}>
                          {role.name}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleAliveOffline(p.id, gmPhase === 'day')}
                      className={`p-2 rounded-xl border ${
                        p.alive
                          ? 'bg-slate-800 border-slate-700 text-rose-400'
                          : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                      }`}
                    >
                      {p.alive ? <Skull className="w-4 h-4" /> : <HeartPulse className="w-4 h-4" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== ENDED ==================== */}
        {step === 'ended' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-gradient-to-br from-amber-500/20 via-rose-900/30 to-slate-900 border border-amber-400/40 p-6 text-center space-y-2">
              <Trophy className="w-12 h-12 text-amber-400 mx-auto" />
              <h2 className="text-2xl font-black text-white">{winner?.title}</h2>
              <p className="text-sm text-slate-300">{winner?.reason}</p>
            </div>

            <button
              type="button"
              onClick={() => setStep('setup')}
              className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-base flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-5 h-5" /> جولة جديدة
            </button>

            <div className="space-y-2">
              {players.map((p) => {
                const r = getRoleInfo(p.role);
                return (
                  <div key={p.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-3 flex items-center justify-between">
                    <span className="font-bold text-white text-sm">
                      {p.alive ? '🟢' : '💀'} {p.name}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${r.badge}`}>
                      {r.emoji} {r.name}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
