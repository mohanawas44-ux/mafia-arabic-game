import mqtt from 'mqtt';
import * as engine from './localGameEngine';

const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

const TOPIC_PREFIX = 'mafia_arabic_v1';

function connectMqttWithFallback() {
  return new Promise((resolve, reject) => {
    let idx = 0;
    let settled = false;

    const tryNext = () => {
      if (settled) return;
      if (idx >= BROKERS.length) {
        settled = true;
        reject(new Error('تعذر الاتصال بالشبكة السحابية. تأكد من اتصال الإنترنت.'));
        return;
      }
      const url = BROKERS[idx++];
      const client = mqtt.connect(url, {
        clean: true,
        connectTimeout: 6000,
        reconnectPeriod: 2000,
        keepalive: 30,
      });

      const timer = setTimeout(() => {
        if (!settled && !client.connected) {
          try { client.end(true); } catch {}
          tryNext();
        }
      }, 6500);

      client.once('connect', () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(client);
        }
      });

      client.once('error', () => {
        clearTimeout(timer);
        if (!settled) {
          try { client.end(true); } catch {}
          tryNext();
        }
      });
    };

    tryNext();
  });
}

// Host-side Socket.IO-compatible adapter running over public WSS MQTT Relay (works from ANY 4G/5G/Wi-Fi, zero laptop needed!)
export async function createCloudHostSocket(hostName = 'المدير') {
  const client = await connectMqttWithFallback();
  const room = engine.createLocalRoom(hostName);
  const reqTopic = `${TOPIC_PREFIX}/${room.code}/req`;
  const listeners = new Map();

  function emitLocal(event, payload) {
    const set = listeners.get(event);
    if (set) set.forEach((fn) => fn(payload));
  }

  function broadcastAll() {
    const hostState = engine.getHostState(room, '');
    hostState.isLocalOfflineHost = false;
    hostState.isCloudRelayHost = true;
    emitLocal('state', hostState);

    room.players.forEach((p) => {
      const pState = engine.getPlayerState(room, p.id);
      if (pState) {
        client.publish(`${TOPIC_PREFIX}/${room.code}/p/${p.id}`, JSON.stringify(pState), { qos: 1 });
      }
    });
  }

  await new Promise((resolve, reject) => {
    client.subscribe(reqTopic, { qos: 1 }, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });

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

  client.on('message', (topic, messageBuf) => {
    if (topic !== reqTopic) return;
    let req;
    try {
      req = JSON.parse(messageBuf.toString());
    } catch {
      return;
    }

    const { reqId, event, payload = {}, playerId } = req || {};
    let response = { ok: false, error: 'طلب غير معروف' };
    let shouldBroadcast = false;

    if (event === 'player:join') {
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

      if (existingById) {
        existingById.connected = true;
        if (cleanName && room.phase === 'lobby') existingById.name = cleanName;
        response = { ok: true, playerId: existingById.id };
        shouldBroadcast = true;
      } else if (existingByName && (room.phase !== 'lobby' || !existingByName.connected)) {
        // Reclaim seat mid-game (e.g. after browser refresh!)
        existingByName.connected = true;
        response = { ok: true, playerId: existingByName.id };
        shouldBroadcast = true;
      } else if (existingByName) {
        response = { ok: false, error: 'هذا الاسم مستخدم بالفعل في الغرفة.' };
      } else if (room.phase !== 'lobby') {
        response = { ok: false, error: 'اللعبة بدأت بالفعل! أدخل نفس اسمك السابق للعودة أو انتظر الجولة القادمة.' };
      } else if (!cleanName || cleanName.length < 2) {
        response = { ok: false, error: 'اكتب اسمك (حرفين على الأقل).' };
      } else {
        const newPlayer = {
          id: engine.createPlayerId(),
          name: cleanName,
          connected: true,
          role: null,
          alive: true,
          sniperUsed: false,
          readySeen: false,
        };
        room.players.push(newPlayer);
        engine.addLog(room, `انضم ${newPlayer.name} إلى الغرفة (أونلاين).`);
        response = { ok: true, playerId: newPlayer.id };
        shouldBroadcast = true;
      }
    } else if (event === 'player:sync') {
      const pState = engine.getPlayerState(room, playerId);
      if (pState) {
        client.publish(`${TOPIC_PREFIX}/${room.code}/p/${playerId}`, JSON.stringify(pState), { qos: 1 });
      }
      response = { ok: true };
    } else {
      const player = room.players.find((p) => p.id === playerId);
      if (player) {
        if (event === 'player:markSeen') {
          player.readySeen = true;
          response = { ok: true };
          shouldBroadcast = true;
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
                const simpleMap = {
                  jailor: 'jailorTarget',
                  roleblocker: 'roleblockerTarget',
                  framer: 'framerTarget',
                  silencer: 'silencerTarget',
                  serial_killer: 'serialKillerTarget',
                  doctor: 'doctorTarget',
                  bodyguard: 'bodyguardTarget',
                  impersonator: 'impersonatorTarget',
                };
                if (simpleMap[currentRole]) {
                  na[simpleMap[currentRole]] = target.id;
                  na.pickedByPhone[currentRole] = true;
                  if (currentRole === 'impersonator') player.impersonatorTargetId = target.id;
                }
              }
              shouldBroadcast = true;
            }
          }
          response = { ok: true };
        } else if (event === 'player:bomberRevenge') {
          if (room.phase === 'bomber_revenge' && room.bomberRevengePending?.bomberId === player.id) {
            engine.resolveBomberRevenge(room, payload.targetId || null);
            shouldBroadcast = true;
          }
          response = { ok: true };
        } else if (event === 'player:vote') {
          if (room.phase === 'voting' && player.alive) {
            if (payload.targetId === 'SKIP') {
              room.votes[player.id] = 'SKIP';
            } else if (room.players.some((p) => p.id === payload.targetId && p.alive)) {
              room.votes[player.id] = payload.targetId;
            }
            shouldBroadcast = true;
          }
          response = { ok: true };
        }
      }
    }

    if (reqId) {
      client.publish(`${TOPIC_PREFIX}/${room.code}/res/${reqId}`, JSON.stringify(response), { qos: 1 });
    }
    if (shouldBroadcast) broadcastAll();
  });

  return {
    isCloudRelayHost: true,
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
          client.publish(
            `${TOPIC_PREFIX}/${room.code}/p/${removed.id}`,
            JSON.stringify({ kicked: true, message: 'قام المدير بإخراجك من الغرفة.' }),
            { qos: 1 }
          );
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
      try { client.end(true); } catch {}
      listeners.clear();
    },
    pushInitialState() {
      broadcastAll();
    },
  };
}

// Guest-side Socket.IO-compatible adapter over public WSS MQTT Relay
export async function createCloudGuestSocket(roomCode) {
  const cleanCode = String(roomCode || '').trim();
  const client = await connectMqttWithFallback();
  const listeners = new Map();
  const pendingReqs = new Map();
  let playerId = null;
  let stateTopic = null;

  function emitLocal(event, payload) {
    const set = listeners.get(event);
    if (set) set.forEach((fn) => fn(payload));
  }

  client.on('message', (topic, messageBuf) => {
    let data;
    try {
      data = JSON.parse(messageBuf.toString());
    } catch {
      return;
    }

    if (topic.startsWith(`${TOPIC_PREFIX}/${cleanCode}/res/`)) {
      const reqId = topic.split('/').pop();
      const pending = pendingReqs.get(reqId);
      if (pending) {
        clearTimeout(pending.timer);
        pendingReqs.delete(reqId);
        pending.resolve(data);
      }
    } else if (stateTopic && topic === stateTopic) {
      if (data.kicked) {
        emitLocal('kicked', { message: data.message });
        return;
      }
      if (data.code) {
        emitLocal('state', data);
      }
    }
  });

  function sendRpc(event, payload = {}) {
    return new Promise((resolve) => {
      const reqId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const resTopic = `${TOPIC_PREFIX}/${cleanCode}/res/${reqId}`;

      const timer = setTimeout(() => {
        pendingReqs.delete(reqId);
        try { client.unsubscribe(resTopic); } catch {}
        resolve({ ok: false, error: 'لم ترد غرفة المدير. تأكد من صحة كود الغرفة وأن المدير متصل بالإنترنت.' });
      }, 7000);

      pendingReqs.set(reqId, {
        timer,
        resolve: (res) => {
          try { client.unsubscribe(resTopic); } catch {}
          resolve(res);
        },
      });

      client.subscribe(resTopic, { qos: 1 }, () => {
        client.publish(
          `${TOPIC_PREFIX}/${cleanCode}/req`,
          JSON.stringify({ reqId, event, payload, playerId }),
          { qos: 1 }
        );
      });
    });
  }

  return {
    isCloudRelayGuest: true,
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
    },
    off(event, fn) {
      if (!fn) listeners.delete(event);
      else listeners.get(event)?.delete(fn);
    },
    async emit(event, payload = {}, cb) {
      if (event === 'player:join') {
        const res = await sendRpc(event, payload);
        if (res?.ok && res.playerId) {
          playerId = res.playerId;
          stateTopic = `${TOPIC_PREFIX}/${cleanCode}/p/${playerId}`;
          client.subscribe(stateTopic, { qos: 1 }, () => {
            client.publish(
              `${TOPIC_PREFIX}/${cleanCode}/req`,
              JSON.stringify({ event: 'player:sync', playerId }),
              { qos: 1 }
            );
          });
        }
        if (cb) cb(res);
      } else {
        const res = await sendRpc(event, payload);
        if (cb) cb(res);
      }
    },
    disconnect() {
      pendingReqs.forEach((p) => clearTimeout(p.timer));
      pendingReqs.clear();
      try { client.end(true); } catch {}
      listeners.clear();
    },
  };
}
