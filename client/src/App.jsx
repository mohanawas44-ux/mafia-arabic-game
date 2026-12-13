import React, { useState, useEffect, useCallback } from 'react';
import HomePage from './pages/HomePage';
import HostDashboard from './pages/HostDashboard';
import PlayerScreen from './pages/PlayerScreen';
import PassAndPlay from './pages/PassAndPlay';
import { getSocket, saveServerUrl } from './utils/socket';
import {
  isNativeAndroid,
  createLocalHotspotHostSocket,
  createLocalGuestSocket,
  consumePendingDeepLink,
  subscribeDeepLinks,
} from './utils/localTransport';

const SESSION_KEY = 'mafia_active_session';

export default function App() {
  const [view, setView] = useState('home'); // home | host | player | offline
  const [gameState, setGameState] = useState(null);
  const [socket, setSocket] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Check URL query param `?room=1234` and `&local=1` from QR scan
  const [initialRoomCode, setInitialRoomCode] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('room') || '';
    } catch {
      return '';
    }
  });

  const [isLocalGuestMode, setIsLocalGuestMode] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('local') === '1';
    } catch {
      return false;
    }
  });

  const [deepLinkServerUrl, setDeepLinkServerUrl] = useState('');

  // Auto-open installed Android APK directly when an Android browser scans a room QR code!
  useEffect(() => {
    if (isNativeAndroid()) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const room = params.get('room');
      const alreadyFallback = params.get('web') === '1';
      const isAndroidBrowser = /Android/i.test(navigator.userAgent || '');

      if (room && isAndroidBrowser && !alreadyFallback) {
        const isLocal = params.get('local') === '1' ? '1' : '0';
        const serverOrigin = window.location.origin;
        const fallbackUrl = `${serverOrigin}/?room=${encodeURIComponent(room)}&local=${isLocal}&web=1`;
        const intentUrl =
          `intent://join?server=${encodeURIComponent(serverOrigin)}` +
          `&room=${encodeURIComponent(room)}` +
          `&local=${isLocal}` +
          `#Intent;scheme=mafia;package=com.mafia.arabicgame;` +
          `S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};end`;

        window.location.replace(intentUrl);
      }
    } catch {
      // ignore
    }
  }, []);

  // Inside native Android APK: receive `mafia://join?server=...&room=...&local=...` deep links
  useEffect(() => {
    if (!isNativeAndroid()) return undefined;

    const applyDeepLink = (rawUrl) => {
      try {
        const parsed = new URL(rawUrl);
        const room = parsed.searchParams.get('room') || '';
        const server = parsed.searchParams.get('server') || '';
        const local = parsed.searchParams.get('local') === '1';

        if (server) {
          setDeepLinkServerUrl(server);
          if (!local) saveServerUrl(server);
        }
        setIsLocalGuestMode(local);
        if (room) {
          setInitialRoomCode(room);
          setView('home');
        }
      } catch {
        // ignore malformed deep link
      }
    };

    consumePendingDeepLink().then((url) => {
      if (url) applyDeepLink(url);
    });

    return subscribeDeepLinks(applyDeepLink);
  }, []);

  const bindSocket = useCallback((sock) => {
    sock.off('state');
    sock.off('kicked');

    sock.on('state', (nextState) => {
      setGameState(nextState);
      setView(nextState.isHost ? 'host' : 'player');
      setLoading(false);
    });

    sock.on('kicked', ({ message }) => {
      localStorage.removeItem(SESSION_KEY);
      setGameState(null);
      setView('home');
      setError(message || 'تم إخراجك من الغرفة.');
    });
  }, []);

  // Auto-reconnect if player or host refreshed page during an active game
  useEffect(() => {
    if (initialRoomCode) return; // prioritize fresh QR join
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (!saved || !saved.code) return;
      const sock = getSocket();
      setSocket(sock);
      bindSocket(sock);

      if (saved.isHost && saved.hostToken) {
        sock.emit('host:reconnect', { code: saved.code, hostToken: saved.hostToken }, (res) => {
          if (!res?.ok) localStorage.removeItem(SESSION_KEY);
        });
      } else if (!saved.isHost && saved.playerId) {
        sock.emit('player:join', { code: saved.code, name: saved.name, playerId: saved.playerId }, (res) => {
          if (!res?.ok) localStorage.removeItem(SESSION_KEY);
        });
      }
    } catch {
      // ignore
    }
  }, [bindSocket, initialRoomCode]);

  const handleCreateRoom = (hostName) => {
    setError('');
    setLoading(true);
    const sock = getSocket();
    setSocket(sock);
    bindSocket(sock);

    const timeout = setTimeout(() => {
      setLoading(false);
      setError('تعذر الاتصال بالسيرفر. تأكد من تشغيل السيرفر أو صحة الرابط في الإعدادات.');
    }, 7000);

    sock.emit('host:create', { hostName }, (res) => {
      clearTimeout(timeout);
      if (res?.ok) {
        localStorage.setItem(
          SESSION_KEY,
          JSON.stringify({ isHost: true, code: res.code, hostToken: res.hostToken })
        );
      } else {
        setLoading(false);
        setError(res?.error || 'فشل إنشاء الغرفة.');
      }
    });
  };

  const handleCreateHotspotRoom = async (hostName) => {
    setError('');
    if (!isNativeAndroid()) {
      // On PC browser, fall back gracefully to local Wi-Fi Node server room
      handleCreateRoom(hostName);
      return;
    }
    setLoading(true);
    try {
      const localSock = await createLocalHotspotHostSocket(hostName);
      setSocket(localSock);
      bindSocket(localSock);
      localSock.pushInitialState();
    } catch (e) {
      setLoading(false);
      setError(e?.message || 'تعذر تشغيل السيرفر المحلي الأوفلاين على الموبايل.');
    }
  };

  const handleJoinRoom = (code, name) => {
    setError('');
    setLoading(true);
    const guestBase = deepLinkServerUrl || window.location.origin;
    const sock = isLocalGuestMode ? createLocalGuestSocket(guestBase) : getSocket(deepLinkServerUrl || undefined);
    setSocket(sock);
    bindSocket(sock);

    const timeout = setTimeout(() => {
      setLoading(false);
      setError('تعذر الاتصال بالسيرفر. تأكد أنك على نفس الشبكة أو أن السيرفر يعمل.');
    }, 7000);

    let existingId = null;
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (saved && !saved.isHost && saved.code === code) existingId = saved.playerId;
    } catch {
      // ignore
    }

    sock.emit('player:join', { code, name, playerId: existingId }, (res) => {
      clearTimeout(timeout);
      if (res?.ok) {
        localStorage.setItem(
          SESSION_KEY,
          JSON.stringify({ isHost: false, code, name, playerId: res.playerId })
        );
        // Clean ?room= from URL after joining
        if (window.location.search) {
          window.history.replaceState({}, '', window.location.pathname);
        }
      } else {
        setLoading(false);
        setError(res?.error || 'فشل الانضمام للغرفة.');
      }
    });
  };

  const handleLeave = () => {
    localStorage.removeItem(SESSION_KEY);
    if (socket) {
      socket.disconnect();
    }
    setSocket(null);
    setGameState(null);
    setError('');
    setView('home');
  };

  if (view === 'offline') {
    return <PassAndPlay onBack={() => setView('home')} />;
  }

  if (view === 'host' && gameState && socket) {
    return <HostDashboard state={gameState} socket={socket} onLeave={handleLeave} />;
  }

  if (view === 'player' && gameState && socket) {
    return <PlayerScreen state={gameState} socket={socket} onLeave={handleLeave} />;
  }

  return (
    <HomePage
      initialRoomCode={initialRoomCode}
      onCreateRoom={handleCreateRoom}
      onCreateHotspotRoom={handleCreateHotspotRoom}
      onJoinRoom={handleJoinRoom}
      onOpenOffline={() => setView('offline')}
      error={error}
      loading={loading}
    />
  );
}
