// Client-side authoritative Mafia engine for Offline Multi-Phone Android Hotspot hosting
export const MAFIA_KILLING_ROLES = new Set(['mafia', 'godfather', 'silencer', 'framer', 'roleblocker', 'bomber']);
export const MAFIA_ALL_TEAM = new Set(['mafia', 'godfather', 'silencer', 'framer', 'roleblocker', 'bomber', 'traitor']);
const ALL_CONFIG_ROLES = [
  'mafia', 'godfather', 'silencer', 'framer', 'roleblocker', 'bomber', 'traitor',
  'doctor', 'detective', 'sniper', 'bulletproof', 'bodyguard', 'jailor', 'journalist',
  'jester', 'serial_killer', 'impersonator',
];

function randomId(len = 8) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function emptyNightActions(queue) {
  return {
    queue,
    stepIndex: 0,
    mafiaVotes: {},
    mafiaTarget: null,
    silencerTarget: null,
    framerTarget: null,
    roleblockerTarget: null,
    serialKillerTarget: null,
    doctorTarget: null,
    bodyguardTarget: null,
    jailorTarget: null,
    detectiveTarget: null,
    detectiveResult: null,
    journalistTargets: [],
    journalistResult: null,
    sniperTarget: null,
    impersonatorTarget: null,
    pickedByPhone: {},
  };
}

export function createLocalRoom(hostName = 'المدير') {
  const code = String(Math.floor(1000 + Math.random() * 9000));
  return {
    code,
    hostName,
    phase: 'lobby',
    round: 0,
    settings: {
      roles: {
        mafia: 1,
        godfather: 0,
        silencer: 0,
        framer: 0,
        roleblocker: 0,
        bomber: 0,
        traitor: 0,
        doctor: 1,
        detective: 1,
        sniper: 0,
        bulletproof: 0,
        bodyguard: 0,
        jailor: 0,
        journalist: 0,
        jester: 0,
        serial_killer: 0,
        impersonator: 0,
      },
      discussionSeconds: 120,
      votingSeconds: 45,
      revealRoleOnDeath: true,
      publicVotes: true,
      hostCanVote: true,
      soundEnabled: true,
    },
    players: [],
    nightActions: emptyNightActions([]),
    silencedPlayerId: null,
    bomberRevengePending: null,
    pendingNightReminders: [],
    votes: {},
    hostVoteAdjustments: {},
    defendedPlayerIds: [],
    defenseTarget: null,
    votingRound: 1,
    lastAnnouncement: null,
    winner: null,
    timer: { remaining: 0, total: 0, running: false },
    logs: [],
  };
}

export function addLog(room, text) {
  room.logs.unshift({
    id: randomId(6),
    round: room.round,
    text,
    time: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
  });
  if (room.logs.length > 80) room.logs.pop();
}

export function buildNightQueue(room) {
  const queue = [];
  const hasAlive = (role) => room.players.some((p) => p.role === role && p.alive);
  if (hasAlive('jailor')) queue.push('jailor');
  if (hasAlive('roleblocker')) queue.push('roleblocker');
  if (hasAlive('framer')) queue.push('framer');
  if (room.players.some((p) => MAFIA_KILLING_ROLES.has(p.role) && p.alive)) queue.push('mafia');
  if (hasAlive('silencer')) queue.push('silencer');
  if (hasAlive('serial_killer')) queue.push('serial_killer');
  if (hasAlive('doctor')) queue.push('doctor');
  if (hasAlive('bodyguard')) queue.push('bodyguard');
  if (hasAlive('detective')) queue.push('detective');
  if (hasAlive('journalist')) queue.push('journalist');
  if (room.players.some((p) => p.role === 'sniper' && p.alive && !p.sniperUsed)) queue.push('sniper');
  if (hasAlive('impersonator')) queue.push('impersonator');
  return queue;
}

export function getCurrentNightRole(room) {
  const q = room.nightActions.queue || [];
  return q[room.nightActions.stepIndex] || null;
}

export function resetNightActions(room) {
  room.nightActions = emptyNightActions(buildNightQueue(room));
}

export function assignRoles(room) {
  const count = room.players.length;
  if (count < 3) return { error: 'تحتاج إلى 3 لاعبين على الأقل لبدء اللعبة.' };

  const r = room.settings.roles;
  const pool = [];
  ALL_CONFIG_ROLES.forEach((roleId) => {
    for (let i = 0; i < (r[roleId] || 0); i++) pool.push(roleId);
  });

  const evilKillers =
    (r.mafia || 0) + (r.godfather || 0) + (r.silencer || 0) + (r.framer || 0) +
    (r.roleblocker || 0) + (r.bomber || 0) + (r.serial_killer || 0);
  const hasPinnedKiller = room.players.some(
    (p) => p.pinnedRole && (MAFIA_KILLING_ROLES.has(p.pinnedRole) || p.pinnedRole === 'serial_killer')
  );
  if (evilKillers < 1 && !hasPinnedKiller) return { error: 'يجب وجود قاتل واحد على الأقل (مافيا أو عرّاب أو سفّاح).' };
  if (pool.length > count) return { error: `عدد الأدوار المختارة (${pool.length}) أكبر من عدد اللاعبين (${count}).` };
  while (pool.length < count) pool.push('citizen');

  const remainingPool = [...pool];
  const assignedMap = new Map();
  for (const p of room.players) {
    if (!p.pinnedRole) continue;
    let idx = remainingPool.indexOf(p.pinnedRole);
    if (idx === -1) idx = remainingPool.indexOf('citizen');
    if (idx === -1) return { error: `لا توجد خانة متاحة للدور المثبّت للاعب ${p.name}.` };
    remainingPool.splice(idx, 1);
    assignedMap.set(p.id, p.pinnedRole);
  }

  const shuffled = shuffle(remainingPool);
  let sIdx = 0;
  room.players.forEach((p) => {
    const role = assignedMap.has(p.id) ? assignedMap.get(p.id) : shuffled[sIdx++];
    p.role = role;
    p.alive = true;
    p.sniperUsed = false;
    p.godfatherShieldUsed = false;
    p.armorIntact = p.role === 'bulletproof';
    p.impersonatorTargetId = null;
    p.readySeen = false;
  });

  room.round = 1;
  room.phase = 'role_reveal';
  room.winner = null;
  room.silencedPlayerId = null;
  room.bomberRevengePending = null;
  room.pendingNightReminders = [];
  room.lastAnnouncement = null;
  room.votes = {};
  room.hostVoteAdjustments = {};
  room.defendedPlayerIds = [];
  room.defenseTarget = null;
  room.votingRound = 1;
  resetNightActions(room);
  room.timer = { remaining: 0, total: 0, running: false };
  room.logs = [];
  addLog(room, `تم توزيع الأدوار عشوائياً على ${count} لاعبين.`);
  return { ok: true };
}

function startTimer(room, seconds) {
  room.timer = {
    remaining: Math.max(0, Number(seconds) || 0),
    total: Math.max(1, Number(seconds) || 1),
    running: seconds > 0,
  };
}

export function checkImpersonatorTransforms(room) {
  room.players.forEach((imp) => {
    if (imp.role !== 'impersonator' || !imp.alive || !imp.impersonatorTargetId) return;
    const watched = room.players.find((p) => p.id === imp.impersonatorTargetId);
    if (watched && !watched.alive) {
      const inheritedRole = watched.role;
      imp.role = inheritedRole;
      imp.impersonatorTargetId = null;
      imp.sniperUsed = false;
      imp.godfatherShieldUsed = false;
      imp.armorIntact = inheritedRole === 'bulletproof';
      room.pendingNightReminders = [
        ...(room.pendingNightReminders || []),
        { playerId: imp.id, playerName: imp.name, newRole: inheritedRole, fromName: watched.name },
      ];
      addLog(room, `🪞 تحول المنتحل (${imp.name}) سراً إلى دور ${watched.name}.`);
    }
  });
}

export function startNight(room) {
  checkImpersonatorTransforms(room);
  room.phase = 'night';
  room.silencedPlayerId = null;
  room.bomberRevengePending = null;
  room.votes = {};
  room.hostVoteAdjustments = {};
  room.defendedPlayerIds = [];
  room.defenseTarget = null;
  room.votingRound = 1;
  resetNightActions(room);
  const imp = room.players.find((p) => p.role === 'impersonator' && p.alive);
  if (imp && imp.impersonatorTargetId) room.nightActions.impersonatorTarget = imp.impersonatorTargetId;
  room.timer = { remaining: 0, total: 0, running: false };
  addLog(room, `بدأت الليلة رقم ${room.round}.`);
}

function isPlayerBlockedAtNight(room, player) {
  if (!player) return false;
  const jailedId = room.nightActions.jailorTarget;
  if (jailedId && player.id === jailedId) return true;
  const rb = room.players.find((p) => p.role === 'roleblocker' && p.alive);
  const rbJailed = rb && jailedId === rb.id;
  if (!rbJailed && room.nightActions.roleblockerTarget === player.id) return true;
  return false;
}

export function computeDetectiveResult(room, target) {
  const det = room.players.find((p) => p.role === 'detective' && p.alive);
  if (det && isPlayerBlockedAtNight(room, det)) {
    return { targetId: target.id, targetName: target.name, isMafia: false, blocked: true };
  }
  const framer = room.players.find((p) => p.role === 'framer' && p.alive);
  const framerActive = framer && !isPlayerBlockedAtNight(room, framer);
  if (framerActive && room.nightActions.framerTarget === target.id) {
    return { targetId: target.id, targetName: target.name, isMafia: true, blocked: false };
  }
  if (target.role === 'godfather') {
    if (!target.godfatherShieldUsed) {
      target.godfatherShieldUsed = true;
      return { targetId: target.id, targetName: target.name, isMafia: false, blocked: false };
    }
    return { targetId: target.id, targetName: target.name, isMafia: true, blocked: false };
  }
  const isEvil = MAFIA_KILLING_ROLES.has(target.role) || target.role === 'serial_killer';
  return { targetId: target.id, targetName: target.name, isMafia: isEvil, blocked: false };
}

function getJournalistTeam(room, player) {
  const framer = room.players.find((p) => p.role === 'framer' && p.alive);
  const framerActive = framer && !isPlayerBlockedAtNight(room, framer);
  if (framerActive && room.nightActions.framerTarget === player.id) return 'mafia';
  if (MAFIA_KILLING_ROLES.has(player.role)) return 'mafia';
  if (player.role === 'jester' || player.role === 'serial_killer' || player.role === 'impersonator') return 'neutral';
  return 'citizens';
}

export function computeJournalistResult(room, id1, id2) {
  const p1 = room.players.find((p) => p.id === id1);
  const p2 = room.players.find((p) => p.id === id2);
  if (!p1 || !p2) return null;
  const jour = room.players.find((p) => p.role === 'journalist' && p.alive);
  if (jour && isPlayerBlockedAtNight(room, jour)) {
    return { p1Name: p1.name, p2Name: p2.name, sameTeam: false, blocked: true };
  }
  return { p1Name: p1.name, p2Name: p2.name, sameTeam: getJournalistTeam(room, p1) === getJournalistTeam(room, p2), blocked: false };
}

function computeMafiaTarget(room) {
  if (room.nightActions.mafiaTarget) return room.nightActions.mafiaTarget;
  const counts = {};
  Object.values(room.nightActions.mafiaVotes || {}).forEach((tid) => {
    if (tid) counts[tid] = (counts[tid] || 0) + 1;
  });
  let best = null;
  let max = 0;
  for (const [tid, c] of Object.entries(counts)) {
    if (c > max) { max = c; best = tid; }
  }
  return best;
}

export function checkWinCondition(room) {
  const alive = room.players.filter((p) => p.alive);
  const aliveMafiaKillers = alive.filter((p) => MAFIA_KILLING_ROLES.has(p.role));
  const aliveMafiaAll = alive.filter((p) => MAFIA_ALL_TEAM.has(p.role));
  const aliveSK = alive.filter((p) => p.role === 'serial_killer');
  const aliveNonMafia = alive.filter((p) => !MAFIA_ALL_TEAM.has(p.role));

  if (aliveSK.length > 0 && aliveMafiaKillers.length === 0 && alive.length <= 2) {
    return { team: 'serial_killer', title: 'فاز السفّاح! 🔪', reason: 'قضى السفّاح على الجميع وبقي وحده مسيطراً على المدينة!' };
  }
  if (aliveMafiaKillers.length === 0 && aliveSK.length === 0) {
    return { team: 'citizens', title: 'فاز المواطنون! 🛡️', reason: 'تم القضاء على جميع أفراد المافيا والأشرار وعاد الأمان للمدينة.' };
  }
  if (aliveMafiaKillers.length > 0 && aliveSK.length === 0 && aliveMafiaAll.length >= aliveNonMafia.length) {
    return { team: 'mafia', title: 'فازت المافيا! 🔫', reason: 'سيطرت المافيا (وحلفاؤها) على المدينة بالكامل.' };
  }
  return null;
}

export function resolveNight(room) {
  const na = room.nightActions;
  const jailedId = na.jailorTarget;

  const doc = room.players.find((p) => p.role === 'doctor' && p.alive);
  const doctorTargetId = doc && !isPlayerBlockedAtNight(room, doc) ? na.doctorTarget : null;

  const bg = room.players.find((p) => p.role === 'bodyguard' && p.alive);
  const bodyguardTargetId = bg && !isPlayerBlockedAtNight(room, bg) ? na.bodyguardTarget : null;

  const silencer = room.players.find((p) => p.role === 'silencer' && p.alive);
  if (silencer && !isPlayerBlockedAtNight(room, silencer) && na.silencerTarget) {
    const silenced = room.players.find((p) => p.id === na.silencerTarget && p.alive);
    if (silenced) {
      room.silencedPlayerId = silenced.id;
      addLog(room, `الكاتم كتم صوت ${silenced.name} لهذه الجولة 🔇.`);
    }
  }

  const killed = [];
  let saved = false;
  const killPlayer = (player, by) => {
    if (!player || !player.alive) return;
    player.alive = false;
    if (!killed.some((k) => k.id === player.id)) {
      killed.push({ id: player.id, name: player.name, role: player.role, by });
    }
  };

  const mafiaTargetId = computeMafiaTarget(room);
  const aliveMafiaKillers = room.players.filter((p) => MAFIA_KILLING_ROLES.has(p.role) && p.alive);
  const activeMafiaAttacker = aliveMafiaKillers.find((p) => !isPlayerBlockedAtNight(room, p));
  if (mafiaTargetId && activeMafiaAttacker) {
    const target = room.players.find((p) => p.id === mafiaTargetId && p.alive);
    if (target) {
      if (target.id === jailedId || target.id === doctorTargetId) {
        saved = true;
      } else if (bodyguardTargetId === target.id && bg && bg.alive) {
        saved = true;
        killPlayer(bg, 'bodyguard_sacrifice');
        const attackerToDie = aliveMafiaKillers.find((p) => p.role === 'mafia' && !isPlayerBlockedAtNight(room, p)) || activeMafiaAttacker;
        killPlayer(attackerToDie, 'bodyguard');
      } else if (target.role === 'bulletproof' && target.armorIntact) {
        target.armorIntact = false;
        saved = true;
      } else {
        killPlayer(target, 'mafia');
      }
    }
  }

  const sk = room.players.find((p) => p.role === 'serial_killer' && p.alive);
  if (sk && !isPlayerBlockedAtNight(room, sk) && na.serialKillerTarget) {
    const target = room.players.find((p) => p.id === na.serialKillerTarget && p.alive);
    if (target) {
      if (target.id === jailedId || target.id === doctorTargetId) {
        saved = true;
      } else if (bodyguardTargetId === target.id && bg && bg.alive) {
        saved = true;
        killPlayer(bg, 'bodyguard_sacrifice');
        killPlayer(sk, 'bodyguard');
      } else if (target.role === 'bulletproof' && target.armorIntact) {
        target.armorIntact = false;
        saved = true;
      } else {
        killPlayer(target, 'serial_killer');
      }
    }
  }

  const sniper = room.players.find((p) => p.role === 'sniper' && p.alive && !p.sniperUsed);
  if (sniper && !isPlayerBlockedAtNight(room, sniper) && na.sniperTarget) {
    const target = room.players.find((p) => p.id === na.sniperTarget && p.alive);
    if (target) {
      sniper.sniperUsed = true;
      const targetIsEvil = MAFIA_KILLING_ROLES.has(target.role) || target.role === 'serial_killer';
      if (!targetIsEvil) {
        killPlayer(sniper, 'sniper_backfire');
      } else if (target.id === jailedId || target.id === doctorTargetId) {
        saved = true;
      } else {
        killPlayer(target, 'sniper');
      }
    }
  }

  room.pendingNightReminders = [];
  const imp = room.players.find((p) => p.role === 'impersonator' && p.alive);
  if (imp && !isPlayerBlockedAtNight(room, imp) && na.impersonatorTarget) {
    imp.impersonatorTargetId = na.impersonatorTarget;
  }
  checkImpersonatorTransforms(room);

  const silencedPlayer = room.silencedPlayerId ? room.players.find((p) => p.id === room.silencedPlayerId && p.alive) : null;
  if (!silencedPlayer) room.silencedPlayerId = null;

  let message = killed.length === 0
    ? (saved ? 'ليلة هادئة! نجت الضحية ولم يمت أحد هذه الليلة.' : 'أشرق الصباح ولم يمت أحد هذه الليلة!')
    : killed.length === 1
    ? `استيقظت المدينة على خبر مقتل ${killed[0].name}!`
    : `ليلة دامية! سقط كل من: ${killed.map((k) => k.name).join(' و ')}.`;
  if (silencedPlayer) message += ` 🔇 (${silencedPlayer.name} مكتوم وممنوع من الكلام هذه الجولة)`;

  const killCauseLabels = {
    mafia: (name) => `🔫 قُتل ${name} بواسطة: المافيا`,
    serial_killer: (name) => `🔪 قُتل ${name} بواسطة: السفّاح`,
    sniper: (name) => `🎯 قُتل ${name} بواسطة: القنّاص`,
    sniper_backfire: (name) => `🎯 مات القنّاص (${name}) لأنه أطلق على مواطن بريء!`,
    bodyguard_sacrifice: (name) => `🕶️ ضحّى البوديجارد (${name}) بنفسه للدفاع عن الضحية!`,
    bodyguard: (name) => `🕶️ قُتل المهاجم (${name}) على يد البوديجارد!`,
  };
  const hostDetails = killed.map((k) =>
    killCauseLabels[k.by] ? killCauseLabels[k.by](k.name) : `💀 مات ${k.name}`
  );
  if (saved && killed.length === 0) {
    hostDetails.push('🛡️ نجا المستهدف هذه الليلة بفضل الحماية (الطبيب / السجّان / الدرع).');
  }

  room.lastAnnouncement = { type: 'dawn', killed, saved, silencedName: silencedPlayer ? silencedPlayer.name : null, hostDetails, message };
  room.timer = { remaining: 0, total: 0, running: false };

  const win = checkWinCondition(room);
  if (win) {
    room.winner = win;
    room.phase = 'ended';
  } else {
    room.phase = 'dawn';
  }
}

export function startDiscussion(room) {
  room.phase = 'discussion';
  room.votes = {};
  room.hostVoteAdjustments = {};
  room.defendedPlayerIds = [];
  room.defenseTarget = null;
  room.votingRound = 1;
  startTimer(room, room.settings.discussionSeconds);
}

export function startVoting(room, preserveVotes = false) {
  room.phase = 'voting';
  room.defenseTarget = null;
  if (!preserveVotes) {
    room.votes = {};
    room.hostVoteAdjustments = {};
    room.defendedPlayerIds = [];
    room.votingRound = 1;
  } else {
    room.votingRound = (room.votingRound || 1) + 1;
  }
  startTimer(room, room.settings.votingSeconds);
}

export function getCombinedVoteCounts(room) {
  const counts = {};
  const mobileVoters = {};
  let skipCount = 0;
  for (const [voterId, targetId] of Object.entries(room.votes || {})) {
    if (targetId === 'SKIP') skipCount += 1;
    else if (targetId) {
      counts[targetId] = (counts[targetId] || 0) + 1;
      const voter = room.players.find((p) => p.id === voterId);
      if (voter) {
        if (!mobileVoters[targetId]) mobileVoters[targetId] = [];
        mobileVoters[targetId].push(voter.name);
      }
    }
  }
  for (const [targetId, extra] of Object.entries(room.hostVoteAdjustments || {})) {
    const n = Number(extra) || 0;
    if (n !== 0) counts[targetId] = Math.max(0, (counts[targetId] || 0) + n);
  }
  return { counts, skipCount, mobileVoters };
}

export function tallyVotes(room) {
  const { counts, skipCount } = getCombinedVoteCounts(room);
  const aliveCount = room.players.filter((p) => p.alive).length;
  const majorityNeeded = Math.floor(aliveCount / 2) + 1;

  let topId = null;
  let topCount = 0;
  let tied = false;
  for (const [tid, c] of Object.entries(counts)) {
    if (c > topCount) { topCount = c; topId = tid; tied = false; }
    else if (c === topCount && c > 0) tied = true;
  }
  room.timer = { remaining: 0, total: 0, running: false };

  if (!topId || tied || skipCount >= topCount) {
    room.lastAnnouncement = {
      type: 'execution',
      killed: [],
      tied: tied || skipCount >= topCount,
      message: tied ? 'تعادلت الأصوات! لم يُعدم أحد في هذه الجولة.' : 'قررت المدينة عدم إعدام أحد في هذه الجولة.',
    };
    room.phase = 'execution';
    return;
  }

  if (topCount < majorityNeeded) {
    room.lastAnnouncement = {
      type: 'execution',
      killed: [],
      tied: false,
      message: `لم يصل أحد لأكثر من نصف الأصوات (المطلوب ${majorityNeeded} أصوات على الأقل، والأعلى حصل على ${topCount}). لم يُعدم أحد.`,
    };
    room.phase = 'execution';
    return;
  }

  const suspect = room.players.find((p) => p.id === topId && p.alive);
  if (!suspect) { room.phase = 'execution'; return; }

  if (!(room.defendedPlayerIds || []).includes(suspect.id)) {
    room.defendedPlayerIds = [...(room.defendedPlayerIds || []), suspect.id];
    room.defenseTarget = { id: suspect.id, name: suspect.name, votes: topCount };
    room.phase = 'defense';
    startTimer(room, 30);
    return;
  }

  suspect.alive = false;
  room.defenseTarget = null;
  checkImpersonatorTransforms(room);
  room.lastAnnouncement = {
    type: 'execution',
    killed: [{ id: suspect.id, name: suspect.name, role: suspect.role }],
    tied: false,
    message: `بعد التبرئة والتصويت الثاني، تم إعدام ${suspect.name} بـ ${topCount} أصوات!`,
  };

  if (suspect.role === 'jester') {
    room.winner = { team: 'jester', title: 'فاز القس! ⛪', reason: `نجح ${suspect.name} (القس) في خداع المدينة وإقناعهم بإعدامه!` };
    room.phase = 'ended';
    return;
  }

  if (suspect.role === 'bomber' && room.players.some((p) => p.alive)) {
    room.bomberRevengePending = { bomberId: suspect.id, bomberName: suspect.name };
    room.phase = 'bomber_revenge';
    return;
  }

  const win = checkWinCondition(room);
  if (win) { room.winner = win; room.phase = 'ended'; }
  else room.phase = 'execution';
}

export function resolveBomberRevenge(room, targetId) {
  const pending = room.bomberRevengePending;
  room.bomberRevengePending = null;
  if (targetId) {
    const victim = room.players.find((p) => p.id === targetId && p.alive);
    if (victim) {
      victim.alive = false;
      checkImpersonatorTransforms(room);
      room.lastAnnouncement = {
        type: 'execution',
        killed: [...(room.lastAnnouncement?.killed || []), { id: victim.id, name: victim.name, role: victim.role }],
        tied: false,
        message: `💣 انفجار الانتحاري (${pending?.bomberName})! أخذ معه ${victim.name} خارج اللعبة!`,
      };
    }
  }
  const win = checkWinCondition(room);
  if (win) { room.winner = win; room.phase = 'ended'; }
  else room.phase = 'execution';
}

function getVoteSummary(room, includeVoters = false) {
  const { counts, skipCount, mobileVoters } = getCombinedVoteCounts(room);
  const totalCombined = Object.values(counts).reduce((s, n) => s + (Number(n) || 0), 0) + skipCount;
  return {
    counts,
    skipCount,
    totalVoted: totalCombined,
    ...(includeVoters ? { rawVotes: room.votes, hostVoteAdjustments: room.hostVoteAdjustments, mobileVoters } : {}),
  };
}

export function getHostState(room, localServerUrl = '') {
  return {
    isHost: true,
    isLocalOfflineHost: true,
    localServerUrl,
    code: room.code,
    hostName: room.hostName,
    phase: room.phase,
    round: room.round,
    settings: room.settings,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      connected: true,
      role: p.role,
      pinnedRole: p.pinnedRole || null,
      alive: p.alive,
      silenced: room.silencedPlayerId === p.id,
      sniperUsed: p.sniperUsed,
      readySeen: p.readySeen,
    })),
    nightActions: {
      ...room.nightActions,
      currentRole: getCurrentNightRole(room),
      computedMafiaTarget: computeMafiaTarget(room),
    },
    votes: getVoteSummary(room, true),
    defenseTarget: room.defenseTarget,
    defendedPlayerIds: room.defendedPlayerIds || [],
    votingRound: room.votingRound || 1,
    bomberRevengePending: room.bomberRevengePending,
    pendingNightReminders: room.pendingNightReminders || [],
    lastAnnouncement: room.lastAnnouncement,
    winner: room.winner,
    timer: room.timer,
    logs: room.logs,
  };
}

export function getPlayerState(room, playerId) {
  const me = room.players.find((p) => p.id === playerId);
  if (!me) return null;
  const isGameEnded = room.phase === 'ended';
  const amIMafia = MAFIA_KILLING_ROLES.has(me.role);
  const amITraitor = me.role === 'traitor';

  const visiblePlayers = room.players.map((p) => {
    let visibleRole = null;
    if (isGameEnded) visibleRole = p.role;
    else if (p.id === me.id) visibleRole = p.role;
    else if (!p.alive && room.settings.revealRoleOnDeath) visibleRole = p.role;
    else if ((amIMafia || amITraitor) && MAFIA_KILLING_ROLES.has(p.role)) visibleRole = p.role;
    return {
      id: p.id,
      name: p.name,
      connected: true,
      alive: p.alive,
      silenced: room.silencedPlayerId === p.id,
      role: visibleRole,
      isMe: p.id === me.id,
      isMafiaAlly: !isGameEnded && (amIMafia || amITraitor) && p.id !== me.id && MAFIA_KILLING_ROLES.has(p.role),
    };
  });

  let safeAnnouncement = room.lastAnnouncement ? { ...room.lastAnnouncement, hostDetails: undefined } : null;
  if (safeAnnouncement && !room.settings.revealRoleOnDeath && !isGameEnded) {
    safeAnnouncement = { ...safeAnnouncement, killed: (safeAnnouncement.killed || []).map((k) => ({ id: k.id, name: k.name, role: null })) };
  }

  let myNightState = null;
  if (room.phase === 'night' && me.alive) {
    const cur = getCurrentNightRole(room);
    if (MAFIA_KILLING_ROLES.has(me.role) && cur === 'mafia') {
      myNightState = { canAct: true, actionType: 'mafia', selectedTarget: room.nightActions.mafiaTarget || room.nightActions.mafiaVotes[me.id] || null };
    } else if (me.role === cur && cur !== 'mafia') {
      if (cur === 'detective') {
        myNightState = { canAct: !room.nightActions.detectiveResult, actionType: 'detective', selectedTarget: room.nightActions.detectiveTarget, result: room.nightActions.detectiveResult };
      } else if (cur === 'journalist') {
        myNightState = { canAct: !room.nightActions.journalistResult, actionType: 'journalist', selectedTargets: room.nightActions.journalistTargets || [], journalistResult: room.nightActions.journalistResult };
      } else if (cur === 'sniper' && !me.sniperUsed) {
        myNightState = { canAct: true, actionType: 'sniper', selectedTarget: room.nightActions.sniperTarget };
      } else if (cur !== 'sniper') {
        const keyMap = { jailor: 'jailorTarget', roleblocker: 'roleblockerTarget', framer: 'framerTarget', silencer: 'silencerTarget', serial_killer: 'serialKillerTarget', doctor: 'doctorTarget', bodyguard: 'bodyguardTarget', impersonator: 'impersonatorTarget' };
        myNightState = { canAct: true, actionType: cur, selectedTarget: room.nightActions[keyMap[cur]] || null };
      }
    }
  }

  const voteInfo = room.settings.publicVotes || isGameEnded
    ? getVoteSummary(room, false)
    : { counts: {}, skipCount: 0, totalVoted: Object.keys(room.votes).length, secret: true };

  return {
    isHost: false,
    code: room.code,
    hostName: room.hostName,
    phase: room.phase,
    round: room.round,
    settings: { revealRoleOnDeath: room.settings.revealRoleOnDeath, publicVotes: room.settings.publicVotes, soundEnabled: room.settings.soundEnabled },
    me: { id: me.id, name: me.name, role: me.role, alive: me.alive, silenced: room.silencedPlayerId === me.id, sniperUsed: me.sniperUsed, readySeen: me.readySeen },
    players: visiblePlayers,
    myNightState,
    myVote: room.votes[me.id] || null,
    votes: voteInfo,
    defenseTarget: room.defenseTarget,
    votingRound: room.votingRound || 1,
    bomberRevengePending: room.bomberRevengePending,
    lastAnnouncement: safeAnnouncement,
    winner: room.winner,
    timer: room.timer,
    logs: isGameEnded ? room.logs : [],
  };
}

export function createPlayerId() {
  return randomId(10);
}
