const express = require('express');
const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const { Server } = require('socket.io');
const crypto = require('crypto');
const engine = require('./gameEngine');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

const rooms = new Map();

function getLocalIP() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}

function broadcastRoom(room) {
  if (room.hostSocketId) {
    io.to(room.hostSocketId).emit('state', engine.getHostState(room));
  }
  room.players.forEach((p) => {
    if (p.socketId) {
      io.to(p.socketId).emit('state', engine.getPlayerState(room, p.id));
    }
  });
}

// Global 1-second timer tick for all active rooms
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.timer.running && room.timer.remaining > 0) {
      room.timer.remaining -= 1;
      if (room.timer.remaining <= 0) {
        room.timer.remaining = 0;
        room.timer.running = false;
      }
      broadcastRoom(room);
    }
  }
}, 1000);

// API endpoint for server info (LAN IP for QR code)
app.get('/api/info', (req, res) => {
  const port = process.env.PORT || 3001;
  res.json({
    ok: true,
    lanIp: getLocalIP(),
    port,
  });
});

// API endpoint for checking latest APK version
app.get('/api/app-version', (req, res) => {
  const apkPath = path.join(__dirname, '..', 'mafia-game.apk');
  const versionPath = path.join(__dirname, 'version.json');
  let meta = { version: '1.0.0', buildTime: null };
  try {
    if (fs.existsSync(versionPath)) {
      meta = JSON.parse(fs.readFileSync(versionPath, 'utf8'));
    }
  } catch {
    // ignore
  }
  res.json({
    ok: true,
    version: meta.version || '1.0.0',
    buildTime: meta.buildTime || null,
    apkAvailable: fs.existsSync(apkPath),
    downloadUrl: '/api/download-apk',
  });
});

// Direct APK download endpoint for in-app updates
app.get('/api/download-apk', (req, res) => {
  const apkPath = path.join(__dirname, '..', 'mafia-game.apk');
  if (!fs.existsSync(apkPath)) {
    return res.status(404).json({ ok: false, error: 'ملف الـ APK غير متوفر حالياً على السيرفر.' });
  }
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', 'attachment; filename="mafia-game.apk"');
  return res.sendFile(apkPath);
});

// Serve built client static files if available
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

io.on('connection', (socket) => {
  socket.on('host:create', ({ hostName } = {}, cb) => {
    const room = engine.createRoom(rooms, (hostName || 'المدير').trim());
    room.hostSocketId = socket.id;
    rooms.set(room.code, room);
    socket.data = { roomCode: room.code, isHost: true };
    socket.join(room.code);
    if (cb) cb({ ok: true, code: room.code, hostToken: room.hostToken });
    broadcastRoom(room);
  });

  socket.on('host:reconnect', ({ code, hostToken }, cb) => {
    const room = rooms.get(String(code || '').trim());
    if (!room || room.hostToken !== hostToken) {
      if (cb) cb({ ok: false, error: 'الغرفة غير موجودة أو انتهت صلاحيتها.' });
      return;
    }
    room.hostSocketId = socket.id;
    socket.data = { roomCode: room.code, isHost: true };
    socket.join(room.code);
    if (cb) cb({ ok: true });
    broadcastRoom(room);
  });

  socket.on('player:join', ({ code, name, playerId }, cb) => {
    const cleanCode = String(code || '').trim();
    const cleanName = String(name || '').trim();
    const room = rooms.get(cleanCode);

    if (!room) {
      if (cb) cb({ ok: false, error: 'كود الغرفة غير صحيح أو الغرفة مغلقة.' });
      return;
    }

    const normName = (s) =>
      String(s || '')
        .trim()
        .toLowerCase()
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي');

    // 1. Reconnect existing player by playerId
    if (playerId) {
      const existing = room.players.find((p) => p.id === playerId);
      if (existing) {
        existing.socketId = socket.id;
        existing.connected = true;
        if (cleanName && room.phase === 'lobby') existing.name = cleanName;
        socket.data = { roomCode: room.code, isHost: false, playerId: existing.id };
        socket.join(room.code);
        if (cb) cb({ ok: true, playerId: existing.id });
        broadcastRoom(room);
        return;
      }
    }

    // 2. Reconnect existing player by same name (especially after page refresh mid-game!)
    const existingByName = cleanName
      ? room.players.find((p) => normName(p.name) === normName(cleanName))
      : null;

    if (existingByName) {
      if (room.phase !== 'lobby' || !existingByName.connected) {
        existingByName.socketId = socket.id;
        existingByName.connected = true;
        socket.data = { roomCode: room.code, isHost: false, playerId: existingByName.id };
        socket.join(room.code);
        if (cb) cb({ ok: true, playerId: existingByName.id });
        broadcastRoom(room);
        return;
      }
      if (cb) cb({ ok: false, error: 'هذا الاسم مستخدم بالفعل في الغرفة.' });
      return;
    }

    if (room.phase !== 'lobby') {
      if (cb) cb({ ok: false, error: 'اللعبة بدأت بالفعل! أدخل نفس اسمك السابق للعودة أو انتظر الجولة القادمة.' });
      return;
    }

    if (!cleanName || cleanName.length < 2) {
      if (cb) cb({ ok: false, error: 'اكتب اسمك (حرفين على الأقل).' });
      return;
    }

    const newPlayer = {
      id: crypto.randomBytes(6).toString('hex'),
      name: cleanName,
      socketId: socket.id,
      connected: true,
      role: null,
      alive: true,
      sniperUsed: false,
      readySeen: false,
    };

    room.players.push(newPlayer);
    socket.data = { roomCode: room.code, isHost: false, playerId: newPlayer.id };
    socket.join(room.code);
    engine.addLog(room, `انضم ${newPlayer.name} إلى الغرفة.`);
    if (cb) cb({ ok: true, playerId: newPlayer.id });
    broadcastRoom(room);
  });

  // Helper to verify host
  function getHostRoom() {
    if (!socket.data?.isHost) return null;
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostSocketId !== socket.id) return null;
    return room;
  }

  // Helper to verify player
  function getPlayerContext() {
    if (socket.data?.isHost) return null;
    const room = rooms.get(socket.data?.roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === socket.data.playerId);
    if (!player) return null;
    return { room, player };
  }

  // HOST CONTROLS
  socket.on('host:updateSettings', (patch, cb) => {
    const room = getHostRoom();
    if (!room) return;
    room.settings = {
      ...room.settings,
      ...patch,
      roles: {
        ...room.settings.roles,
        ...(patch.roles || {}),
      },
    };
    if (cb) cb({ ok: true });
    broadcastRoom(room);
  });

  socket.on('host:addBotOrManualPlayer', ({ name }, cb) => {
    const room = getHostRoom();
    if (!room || room.phase !== 'lobby') return;
    const cleanName = String(name || '').trim();
    if (!cleanName) return;
    const newPlayer = {
      id: crypto.randomBytes(6).toString('hex'),
      name: cleanName,
      socketId: null,
      connected: false,
      role: null,
      alive: true,
      sniperUsed: false,
      readySeen: true,
    };
    room.players.push(newPlayer);
    if (cb) cb({ ok: true });
    broadcastRoom(room);
  });

  socket.on('host:kickPlayer', ({ playerId }) => {
    const room = getHostRoom();
    if (!room) return;
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;
    const removed = room.players[idx];
    if (removed.socketId) {
      io.to(removed.socketId).emit('kicked', { message: 'قام المدير بإخراجك من الغرفة.' });
    }
    room.players.splice(idx, 1);
    delete room.votes[playerId];
    engine.addLog(room, `قام المدير بطرد ${removed.name}.`);
    broadcastRoom(room);
  });

  socket.on('host:pinPlayerRole', ({ playerId, role }) => {
    const room = getHostRoom();
    if (!room || room.phase !== 'lobby') return;
    const p = room.players.find((pl) => pl.id === playerId);
    if (!p) return;
    p.pinnedRole = role || null;
    broadcastRoom(room);
  });

  socket.on('host:distributeRoles', (_, cb) => {
    const room = getHostRoom();
    if (!room) return;
    const res = engine.assignRoles(room);
    if (res.error) {
      if (cb) cb({ ok: false, error: res.error });
      return;
    }
    if (cb) cb({ ok: true });
    broadcastRoom(room);
  });

  socket.on('host:startNight', () => {
    const room = getHostRoom();
    if (!room) return;
    if (room.phase === 'execution') {
      room.round += 1;
    }
    engine.startNight(room);
    broadcastRoom(room);
  });

  socket.on('host:resolveNight', () => {
    const room = getHostRoom();
    if (!room || room.phase !== 'night') return;
    engine.resolveNight(room);
    broadcastRoom(room);
  });

  socket.on('host:startDiscussion', () => {
    const room = getHostRoom();
    if (!room) return;
    engine.startDiscussion(room);
    broadcastRoom(room);
  });

  socket.on('host:startVoting', () => {
    const room = getHostRoom();
    if (!room) return;
    engine.startVoting(room);
    broadcastRoom(room);
  });

  socket.on('host:tallyVotes', () => {
    const room = getHostRoom();
    if (!room || room.phase !== 'voting') return;
    engine.tallyVotes(room);
    broadcastRoom(room);
  });

  socket.on('host:returnToLobby', () => {
    const room = getHostRoom();
    if (!room) return;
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
    engine.addLog(room, 'عاد المدير إلى اللوبي لبدء جولة جديدة.');
    broadcastRoom(room);
  });

  // GOD MODE OVERRIDES
  socket.on('host:dismissNightReminders', () => {
    const room = getHostRoom();
    if (!room) return;
    room.pendingNightReminders = [];
    broadcastRoom(room);
  });

  socket.on('host:toggleAlive', ({ playerId }) => {
    const room = getHostRoom();
    if (!room) return;
    const p = room.players.find((pl) => pl.id === playerId);
    if (!p) return;
    p.alive = !p.alive;
    if (!p.alive) engine.checkImpersonatorTransforms(room);
    engine.addLog(room, p.alive ? `قام المدير بإحياء ${p.name}.` : `قام المدير بإقصاء ${p.name}.`);
    broadcastRoom(room);
  });

  socket.on('host:setNightAction', ({ type, targetId }) => {
    const room = getHostRoom();
    if (!room || room.phase !== 'night') return;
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
    if (simpleMap[type]) {
      na[simpleMap[type]] = targetId || null;
      na.pickedByPhone[type] = false;
      if (type === 'impersonator') {
        const imp = room.players.find((p) => p.role === 'impersonator' && p.alive);
        if (imp) imp.impersonatorTargetId = targetId || null;
      }
    } else if (type === 'detective') {
      na.detectiveTarget = targetId || null;
      na.pickedByPhone.detective = false;
      if (targetId) {
        const target = room.players.find((p) => p.id === targetId);
        if (target) na.detectiveResult = engine.computeDetectiveResult(room, target);
      } else {
        na.detectiveResult = null;
      }
    } else if (type === 'journalist') {
      na.pickedByPhone.journalist = false;
      if (!targetId) {
        na.journalistTargets = [];
        na.journalistResult = null;
      } else {
        let list = [...(na.journalistTargets || [])];
        if (list.includes(targetId)) {
          list = list.filter((id) => id !== targetId);
        } else {
          if (list.length >= 2) list = [list[1], targetId];
          else list.push(targetId);
        }
        na.journalistTargets = list;
        na.journalistResult =
          list.length === 2 ? engine.computeJournalistResult(room, list[0], list[1]) : null;
      }
    }
    broadcastRoom(room);
  });

  socket.on('host:nightStep', ({ action }) => {
    const room = getHostRoom();
    if (!room || room.phase !== 'night') return;
    const na = room.nightActions;
    const q = na.queue || [];
    const curRole = q[na.stepIndex];

    if (action === 'prev') {
      na.stepIndex = Math.max(0, na.stepIndex - 1);
    } else if (action === 'skip') {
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
    } else if (action === 'next') {
      if (na.stepIndex + 1 < q.length) na.stepIndex += 1;
      else engine.resolveNight(room);
    }
    broadcastRoom(room);
  });

  socket.on('host:bomberRevenge', ({ targetId }) => {
    const room = getHostRoom();
    if (!room || room.phase !== 'bomber_revenge') return;
    engine.resolveBomberRevenge(room, targetId || null);
    broadcastRoom(room);
  });

  socket.on('host:adjustVote', ({ targetId, delta }) => {
    const room = getHostRoom();
    if (!room || room.phase !== 'voting' || !targetId) return;
    const { counts, skipCount } = engine.getCombinedVoteCounts(room);
    const currentTotal = counts[targetId] || 0;
    const totalAllVotes = Object.values(counts).reduce((s, n) => s + (Number(n) || 0), 0) + skipCount;
    const aliveCount = room.players.filter((p) => p.alive).length;
    const d = Number(delta) || 0;
    if (d > 0 && totalAllVotes >= aliveCount) return;
    if (d < 0 && currentTotal <= 0) return;
    const currentAdj = Number(room.hostVoteAdjustments[targetId]) || 0;
    const nextAdj = currentAdj + d;
    if (nextAdj === 0) delete room.hostVoteAdjustments[targetId];
    else room.hostVoteAdjustments[targetId] = nextAdj;
    broadcastRoom(room);
  });

  socket.on('host:returnToVotingFromDefense', () => {
    const room = getHostRoom();
    if (!room || room.phase !== 'defense') return;
    engine.startVoting(room, true); // preserveVotes = true!
    broadcastRoom(room);
  });

  socket.on('host:clearVotes', () => {
    const room = getHostRoom();
    if (!room) return;
    room.votes = {};
    room.hostVoteAdjustments = {};
    engine.addLog(room, 'قام المدير بتصفير جميع الأصوات.');
    broadcastRoom(room);
  });

  socket.on('host:timerControl', ({ action, seconds }) => {
    const room = getHostRoom();
    if (!room) return;
    if (action === 'toggle') {
      room.timer.running = !room.timer.running;
    } else if (action === 'add') {
      room.timer.remaining = Math.max(0, room.timer.remaining + (seconds || 30));
      room.timer.total = Math.max(room.timer.total, room.timer.remaining);
    } else if (action === 'set') {
      room.timer.remaining = Math.max(0, seconds || 0);
      room.timer.total = Math.max(1, room.timer.remaining);
      room.timer.running = room.timer.remaining > 0;
    }
    broadcastRoom(room);
  });

  // PLAYER ACTIONS
  socket.on('player:markSeen', () => {
    const ctx = getPlayerContext();
    if (!ctx) return;
    ctx.player.readySeen = true;
    broadcastRoom(ctx.room);
  });

  socket.on('player:nightAction', ({ targetId }) => {
    const ctx = getPlayerContext();
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'night' || !player.alive) return;

    const currentRole = engine.getCurrentNightRole(room);
    const target = room.players.find((p) => p.id === targetId && p.alive);
    if (!target) return;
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
      if (list.includes(target.id)) {
        list = list.filter((id) => id !== target.id);
      } else if (list.length < 2) {
        list.push(target.id);
      }
      na.journalistTargets = list;
      na.pickedByPhone.journalist = true;
      if (list.length === 2) {
        na.journalistResult = engine.computeJournalistResult(room, list[0], list[1]);
      }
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
        if (currentRole === 'impersonator') {
          player.impersonatorTargetId = target.id;
        }
      }
    }

    broadcastRoom(room);
  });

  socket.on('player:bomberRevenge', ({ targetId }) => {
    const ctx = getPlayerContext();
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'bomber_revenge') return;
    if (room.bomberRevengePending?.bomberId !== player.id) return;
    engine.resolveBomberRevenge(room, targetId || null);
    broadcastRoom(room);
  });

  socket.on('player:vote', ({ targetId }) => {
    const ctx = getPlayerContext();
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'voting' || !player.alive) return;

    if (targetId === 'SKIP') {
      room.votes[player.id] = 'SKIP';
    } else {
      const target = room.players.find((p) => p.id === targetId && p.alive);
      if (!target) return;
      room.votes[player.id] = target.id;
    }
    broadcastRoom(room);
  });

  socket.on('disconnect', () => {
    const { roomCode, isHost, playerId } = socket.data || {};
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room) return;

    if (isHost && room.hostSocketId === socket.id) {
      room.hostSocketId = null;
    } else if (playerId) {
      const p = room.players.find((pl) => pl.id === playerId);
      if (p && p.socketId === socket.id) {
        p.connected = false;
        p.socketId = null;
        broadcastRoom(room);
      }
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, '0.0.0.0', () => {
  const ip = getLocalIP();
  console.log(`\n🎭 سيرفر لعبة مافيا يعمل الآن!`);
  console.log(`   محلياً:      http://localhost:${PORT}`);
  console.log(`   على الشبكة:  http://${ip}:${PORT}\n`);
});
