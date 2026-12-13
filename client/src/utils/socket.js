import { io } from 'socket.io-client';
import { DEFAULT_CLOUD_SERVER_URL } from '../config/server';

const STORAGE_KEY = 'mafia_server_url';

export function getSavedServerUrl() {
  try {
    return localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveServerUrl(url) {
  try {
    const clean = (url || '').trim().replace(/\/$/, '');
    if (clean) localStorage.setItem(STORAGE_KEY, clean);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getDefaultServerUrl() {
  const saved = getSavedServerUrl();
  if (saved) return saved;
  if (DEFAULT_CLOUD_SERVER_URL) return DEFAULT_CLOUD_SERVER_URL.replace(/\/$/, '');
  // When running in browser from the Express server or Vite proxy, connect to same origin
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    return window.location.origin;
  }
  return 'http://localhost:3001';
}

let socketInstance = null;
let currentUrl = null;

export function getSocket(overrideUrl) {
  const targetUrl = overrideUrl || getDefaultServerUrl();
  if (socketInstance && currentUrl === targetUrl) {
    return socketInstance;
  }
  if (socketInstance) {
    socketInstance.disconnect();
  }
  currentUrl = targetUrl;
  socketInstance = io(targetUrl, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 20,
    reconnectionDelay: 1000,
  });
  return socketInstance;
}
