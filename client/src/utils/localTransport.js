import { Capacitor, registerPlugin } from '@capacitor/core';
import * as engine from './localGameEngine';

const LocalGameServer = registerPlugin('LocalGameServer');

export function isNativeAndroid() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function consumePendingDeepLink() {
  if (!isNativeAndroid()) return '';
  try {
    const res = await LocalGameServer.getPendingDeepLink();
    return res?.url || '';
  } catch {
    return '';
  }
}

export function subscribeDeepLinks(callback) {
  if (!isNativeAndroid()) return () => {};
  let handle = null;
  LocalGameServer.addListener('deepLink', ({ url }) => {
    if (url) callback(url);
  })
    .then((h) => {
      handle = h;
    })
    .catch(() => {});
  return () => {
    if (handle) handle.remove().catch(() => {});
  };
}

// Socket.IO-compatible adapter that runs the authoritative Mafia room right on the Host's Android phone!
export async function createLocalHotspotHostSocket(hostName = 'المدير') {
  if (!isNativeAndroid()) {
    throw new Error('وضع السيرفر المحلي على نقطة الاتصال يعمل داخل تطبيق الأندرويد (APK) فقط.');
  }

  const serverInfo = await LocalGameServer.startServer({ port: 8080 });
  const localServerUrl = serverInfo.url;
  const room = engine.createLocalRoom(hostName);
  const listeners = new Map();

  function emitLocal(event, payload) {
    const set = listeners.get(event);
    if (set) set.forEach((fn) => fn(payload));
  }

  function broadcastAll() {
    emitLocal('state', engine.getHostState(room, localServerUrl));
    room.players.forEach((p) => {
      const pState = engine.getPlayerState(room, p.id);
      if (pState) {
        LocalGameServer.pushPlayerState({
          playerId: p.id,
          stateJson: JSON.stringify(pState),
        }).catch(() => {});
      }
    });
  }

  // 1-second local countdown timer
  const timerId = setInterval(() => {
    if (room.timer.running && room.timer.remaining > 0) {
      room.timer.remaining -= 1;
      if (room.timer.remaining <= 0) {
        room.timer.remaining = 0;
        room.timer.running = false;
      }
      broadcastAll();
    }
  }, 1000);

  // Handle incoming HTTP guest actions forwarded by LocalGameServerPlugin.java
  const pluginListener = await LocalGameServer.addListener('clientAction', ({ requestId, body }) => {
    let response = { ok: false, error: 'طلب غير معروف' };
    try {
      const req = JSON.parse(body || '{}');
      const { event, payload = {}, playerId } = req;

      if (event === 'player:join') {
        const cleanCode = String(payload.code || '').trim();
        const cleanName = String(payload.name || '').trim();
        const normName = (s) =>
          String(s || '')
            .trim()
            .toLowerCase()
            .replace(/[أإآ]/g, 'ا')
            .replace(/ة/g, 'ه')
            .replace(/ى/g, 'ي');

        const existingById = payload.playerId
          ? room.players.find((p) => p.id === payload.playerId)
          : null;
        const existingByName = cleanName
          ? room.players.find((p) => normName(p.name) === normName(cleanName))
          : null;

        if (cleanCode !== room.code) {
          response = { ok: false, error: 'كود الغرفة غير صحيح.' };
        } else if (existingById) {
          response = { ok: true, playerId: existingById.id };
          broadcastAll();
        } else if (existingByName && room.phase !== 'lobby') {
          // Allow rejoining mid-game by same name after page refresh
          response = { ok: true, playerId: existingByName.id };
          broadcastAll();
        } else if (room.phase !== 'lobby') {
          response = { ok: false, error: 'اللعبة بدأت بالفعل! أدخل نفس اسمك السابق للعودة أو انتظر الجولة القادمة.' };
        } else if (!cleanName || cleanName.length < 2) {
          response = { ok: false, error: 'اكتب اسمك (حرفين على الأقل).' };
        } else if (existingByName) {
          response = { ok: false, error: 'هذا الاسم مستخدم بالفعل في الغرفة.' };
        } else {
          const newPlayer = {
            id: engine.createPlayerId(),
            name: cleanName,
            role: null,
            alive: true,
            sniperUsed: false,
            readySeen: false,
          };
          room.players.push(newPlayer);
          engine.addLog(room, `انضم ${newPlayer.name} إلى الغرفة (أوفلاين).`);
          response = { ok: true, playerId: newPlayer.id };
          broadcastAll();
        }
      } else {
        const player = room.players.find((p) => p.id === playerId);
        if (player) {
          if (event === 'player:markSeen') {
            player.readySeen = true;
            response = { ok: true };
            broadcastAll();
          } else if (event === 'player:nightAction') {
            if (room.phase === 'night' && player.alive) {
              const currentRole = engine.getCurrentNightRole(room);
              const target = room.players.find((p) => p.id === payload.targetId && p.alive);
              if (target) {
                const na = room.nightActions;
                if (engine.MAFIA_KILLING_ROLES.has(player.role) && currentRole === 'mafia') {
                  na.mafiaVotes[player.id] = target.id;
                  na.mafiaTarget = target.id;
                  na.pickedByPhone.mafia = true;
                } else if (player.role === 'detective' && currentRole === 'detective' && !na.detectiveResult) {
                  na.detectiveTarget = target.id;
                  na.pickedByPhone.detective = true;
                  na.detectiveResult = engine.computeDetectiveResult(room, target);
                } else if (player.role === 'journalist' && currentRole === 'journalist' && !na.journalistResult) {
                  let list = [...(na.journalistTargets || [])];
                  if (list.includes(target.id)) list = list.filter((id) => id !== target.id);
                  else if (list.length < 2) list.push(target.id);
                  na.journalistTargets = list;
                  na.pickedByPhone.journalist = true;
                  if (list.length === 2) na.journalistResult = engine.computeJournalistResult(room, list[0], list[1]);
                } else if (player.role === 'sniper' && !player.sniperUsed && currentRole === 'sniper') {
                  na.sniperTarget = target.id;
                  na.pickedByPhone.sniper = true;
                } else if (player.role === currentRole) {
                  const simpleMap = { jailor: 'jailorTarget', roleblocker: 'roleblockerTarget', framer: 'framerTarget', silencer: 'silencerTarget', serial_killer: 'serialKillerTarget', doctor: 'doctorTarget', bodyguard: 'bodyguardTarget', impersonator: 'impersonatorTarget' };
                  if (simpleMap[currentRole]) {
                    na[simpleMap[currentRole]] = target.id;
                    na.pickedByPhone[currentRole] = true;
                    if (currentRole === 'impersonator') player.impersonatorTargetId = target.id;
                  }
                }
                broadcastAll();
              }
            }
            response = { ok: true };
          } else if (event === 'player:bomberRevenge') {
            if (room.phase === 'bomber_revenge' && room.bomberRevengePending?.bomberId === player.id) {
              engine.resolveBomberRevenge(room, payload.targetId || null);
              broadcastAll();
            }
            response = { ok: true };
          } else if (event === 'player:vote') {
            if (room.phase === 'voting' && player.alive) {
              if (payload.targetId === 'SKIP') {
                room.votes[player.id] = 'SKIP';
              } else if (room.players.some((p) => p.id === payload.targetId && p.alive)) {
                room.votes[player.id] = payload.targetId;
              }
              broadcastAll();
            }
            response = { ok: true };
          }
        }
      }
    } catch {
      response = { ok: false, error: 'خطأ في معالجة الطلب' };
    }

    LocalGameServer.resolveAction({
      requestId,
      responseJson: JSON.stringify(response),
    }).catch(() => {});
  });

  const hostSocket = {
    isLocalHotspot: true,
    localServerUrl,
    roomCode: room.code,
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
    },
    off(event, fn) {
      if (!fn) listeners.delete(event);
      else listeners.get(event)?.delete(fn);
    },
    emit(event, payload = {}, cb) {
      if (event === 'host:updateSettings') {
        room.settings = {
          ...room.settings,
          ...payload,
          roles: { ...room.settings.roles, ...(payload.roles || {}) },
        };
        if (cb) cb({ ok: true });
        broadcastAll();
      } else if (event === 'host:addBotOrManualPlayer') {
        const cleanName = String(payload.name || '').trim();
        if (cleanName && room.phase === 'lobby') {
          room.players.push({
            id: engine.createPlayerId(),
            name: cleanName,
            role: null,
            alive: true,
            sniperUsed: false,
            readySeen: true,
          });
          broadcastAll();
        }
        if (cb) cb({ ok: true });
      } else if (event === 'host:kickPlayer') {
        const idx = room.players.findIndex((p) => p.id === payload.playerId);
        if (idx !== -1) {
          const [removed] = room.players.splice(idx, 1);
          delete room.votes[removed.id];
          engine.addLog(room, `قام المدير بطرد ${removed.name}.`);
          LocalGameServer.markPlayerKicked({
            playerId: removed.id,
            message: 'قام المدير بإخراجك من الغرفة.',
          }).catch(() => {});
          broadcastAll();
        }
      } else if (event === 'host:pinPlayerRole') {
        if (room.phase === 'lobby') {
          const p = room.players.find((pl) => pl.id === payload.playerId);
          if (p) {
            p.pinnedRole = payload.role || null;
            broadcastAll();
          }
        }
      } else if (event === 'host:distributeRoles') {
        const res = engine.assignRoles(room);
        if (cb) cb(res.error ? { ok: false, error: res.error } : { ok: true });
        if (!res.error) broadcastAll();
      } else if (event === 'host:startNight') {
        if (room.phase === 'execution') room.round += 1;
        engine.startNight(room);
        broadcastAll();
      } else if (event === 'host:resolveNight') {
        if (room.phase === 'night') {
          engine.resolveNight(room);
          broadcastAll();
        }
      } else if (event === 'host:startDiscussion') {
        engine.startDiscussion(room);
        broadcastAll();
      } else if (event === 'host:startVoting') {
        engine.startVoting(room);
        broadcastAll();
      } else if (event === 'host:tallyVotes') {
        if (room.phase === 'voting') {
          engine.tallyVotes(room);
          broadcastAll();
        }
      } else if (event === 'host:returnToLobby') {
        room.phase = 'lobby';
        room.round = 0;
        room.winner = null;
        room.lastAnnouncement = null;
        room.silencedPlayerId = null;
        room.bomberRevengePending = null;
        room.pendingNightReminders = [];
        room.votes = {};
        room.hostVoteAdjustments = {};
        room.defendedPlayerIds = [];
        room.defenseTarget = null;
        room.votingRound = 1;
        engine.resetNightActions(room);
        room.timer = { remaining: 0, total: 0, running: false };
        room.players.forEach((p) => {
          p.role = null;
          p.alive = true;
          p.sniperUsed = false;
          p.godfatherShieldUsed = false;
          p.armorIntact = false;
          p.impersonatorTargetId = null;
          p.readySeen = false;
        });
        broadcastAll();
      } else if (event === 'host:dismissNightReminders') {
        room.pendingNightReminders = [];
        broadcastAll();
      } else if (event === 'host:toggleAlive') {
        const p = room.players.find((pl) => pl.id === payload.playerId);
        if (p) {
          p.alive = !p.alive;
          if (!p.alive) engine.checkImpersonatorTransforms(room);
          engine.addLog(room, p.alive ? `قام المدير بإحياء ${p.name}.` : `قام المدير بإقصاء ${p.name}.`);
          broadcastAll();
        }
      } else if (event === 'host:setNightAction') {
        if (room.phase === 'night') {
          const na = room.nightActions;
          const simpleMap = { mafia: 'mafiaTarget', jailor: 'jailorTarget', roleblocker: 'roleblockerTarget', framer: 'framerTarget', silencer: 'silencerTarget', serial_killer: 'serialKillerTarget', doctor: 'doctorTarget', bodyguard: 'bodyguardTarget', sniper: 'sniperTarget', impersonator: 'impersonatorTarget' };
          if (simpleMap[payload.type]) {
            na[simpleMap[payload.type]] = payload.targetId || null;
            na.pickedByPhone[payload.type] = false;
            if (payload.type === 'impersonator') {
              const imp = room.players.find((p) => p.role === 'impersonator' && p.alive);
              if (imp) imp.impersonatorTargetId = payload.targetId || null;
            }
          } else if (payload.type === 'detective') {
            na.detectiveTarget = payload.targetId || null;
            na.pickedByPhone.detective = false;
            if (payload.targetId) {
              const target = room.players.find((p) => p.id === payload.targetId);
              if (target) na.detectiveResult = engine.computeDetectiveResult(room, target);
            } else {
              na.detectiveResult = null;
            }
          } else if (payload.type === 'journalist') {
            na.pickedByPhone.journalist = false;
            if (!payload.targetId) {
              na.journalistTargets = [];
              na.journalistResult = null;
            } else {
              let list = [...(na.journalistTargets || [])];
              if (list.includes(payload.targetId)) list = list.filter((id) => id !== payload.targetId);
              else if (list.length >= 2) list = [list[1], payload.targetId];
              else list.push(payload.targetId);
              na.journalistTargets = list;
              na.journalistResult = list.length === 2 ? engine.computeJournalistResult(room, list[0], list[1]) : null;
            }
          }
          broadcastAll();
        }
      } else if (event === 'host:nightStep') {
        if (room.phase === 'night') {
          const na = room.nightActions;
          const q = na.queue || [];
          const curRole = q[na.stepIndex];
          if (payload.action === 'prev') {
            na.stepIndex = Math.max(0, na.stepIndex - 1);
          } else if (payload.action === 'skip') {
            const clearMap = {
              mafia: () => { na.mafiaTarget = null; na.mafiaVotes = {}; },
              jailor: () => { na.jailorTarget = null; },
              roleblocker: () => { na.roleblockerTarget = null; },
              framer: () => { na.framerTarget = null; },
              silencer: () => { na.silencerTarget = null; },
              serial_killer: () => { na.serialKillerTarget = null; },
              doctor: () => { na.doctorTarget = null; },
              bodyguard: () => { na.bodyguardTarget = null; },
              detective: () => { na.detectiveTarget = null; na.detectiveResult = null; },
              journalist: () => { na.journalistTargets = []; na.journalistResult = null; },
              sniper: () => { na.sniperTarget = null; },
              impersonator: () => { na.impersonatorTarget = null; },
            };
            if (clearMap[curRole]) clearMap[curRole]();
            if (na.stepIndex + 1 < q.length) na.stepIndex += 1;
            else engine.resolveNight(room);
          } else if (payload.action === 'next') {
            if (na.stepIndex + 1 < q.length) na.stepIndex += 1;
            else engine.resolveNight(room);
          }
          broadcastAll();
        }
      } else if (event === 'host:bomberRevenge') {
        if (room.phase === 'bomber_revenge') {
          engine.resolveBomberRevenge(room, payload.targetId || null);
          broadcastAll();
        }
      } else if (event === 'host:adjustVote') {
        if (room.phase === 'voting' && payload.targetId) {
          const { counts, skipCount } = engine.getCombinedVoteCounts(room);
          const currentTotal = counts[payload.targetId] || 0;
          const totalAllVotes = Object.values(counts).reduce((s, n) => s + (Number(n) || 0), 0) + skipCount;
          const aliveCount = room.players.filter((p) => p.alive).length;
          const d = Number(payload.delta) || 0;
          if (!(d > 0 && totalAllVotes >= aliveCount) && !(d < 0 && currentTotal <= 0)) {
            const currentAdj = Number(room.hostVoteAdjustments[payload.targetId]) || 0;
            const nextAdj = currentAdj + d;
            if (nextAdj === 0) delete room.hostVoteAdjustments[payload.targetId];
            else room.hostVoteAdjustments[payload.targetId] = nextAdj;
            broadcastAll();
          }
        }
      } else if (event === 'host:returnToVotingFromDefense') {
        if (room.phase === 'defense') {
          engine.startVoting(room, true);
          broadcastAll();
        }
      } else if (event === 'host:clearVotes') {
        room.votes = {};
        room.hostVoteAdjustments = {};
        broadcastAll();
      } else if (event === 'host:timerControl') {
        if (payload.action === 'toggle') room.timer.running = !room.timer.running;
        else if (payload.action === 'add') {
          room.timer.remaining = Math.max(0, room.timer.remaining + (payload.seconds || 30));
          room.timer.total = Math.max(room.timer.total, room.timer.remaining);
        }
        broadcastAll();
      }
    },
    disconnect() {
      clearInterval(timerId);
      pluginListener.remove().catch(() => {});
      LocalGameServer.stopServer().catch(() => {});
      listeners.clear();
    },
    pushInitialState() {
      broadcastAll();
    },
  };

  return hostSocket;
}

// Socket.IO-compatible HTTP polling client for guest phones connected to the Host's Android Hotspot!
export function createLocalGuestSocket(baseUrl) {
  const cleanBase = (baseUrl || window.location.origin).replace(/\/$/, '');
  const listeners = new Map();
  let playerId = null;
  let pollTimer = null;
  let lastJson = '';

  function emitLocal(event, payload) {
    const set = listeners.get(event);
    if (set) set.forEach((fn) => fn(payload));
  }

  async function pollOnce() {
    if (!playerId) return;
    try {
      const res = await fetch(`${cleanBase}/local-api/state?playerId=${encodeURIComponent(playerId)}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const text = await res.text();
      if (text === lastJson) return;
      const data = JSON.parse(text);
      if (data.kicked) {
        clearInterval(pollTimer);
        emitLocal('kicked', { message: data.message });
        return;
      }
      if (!data.waiting && data.code) {
        lastJson = text;
        emitLocal('state', data);
      }
    } catch {
      // retry on next tick
    }
  }

  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollOnce();
    pollTimer = setInterval(pollOnce, 650);
  }

  return {
    isLocalGuest: true,
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
    },
    off(event, fn) {
      if (!fn) listeners.delete(event);
      else listeners.get(event)?.delete(fn);
    },
    async emit(event, payload = {}, cb) {
      try {
        const res = await fetch(`${cleanBase}/local-api/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event, payload, playerId }),
        });
        const data = await res.json();
        if (event === 'player:join' && data?.ok && data.playerId) {
          playerId = data.playerId;
          startPolling();
        } else {
          pollOnce();
        }
        if (cb) cb(data);
      } catch {
        if (cb) cb({ ok: false, error: 'تعذر الاتصال بجهاز المدير. تأكد من اتصالك بنفس الواي فاي/نقطة الاتصال.' });
      }
    },
    disconnect() {
      if (pollTimer) clearInterval(pollTimer);
      listeners.clear();
    },
  };
}
