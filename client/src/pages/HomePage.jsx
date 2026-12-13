import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Crown, Users, Smartphone, Settings, ArrowLeft, Wifi, Volume2, VolumeX, Radio, Download } from 'lucide-react';
import { getSavedServerUrl, saveServerUrl, getDefaultServerUrl } from '../utils/socket';
import { isNativeAndroid } from '../utils/localTransport';
import { APP_VERSION } from '../config/version';
import { PUBLIC_VERSION_JSON_URL, PUBLIC_APK_DOWNLOAD_URL } from '../config/server';
import { sfx } from '../utils/sound';

export default function HomePage({
  initialRoomCode = '',
  onCreateRoom,
  onCreateHotspotRoom,
  onJoinRoom,
  onOpenOffline,
  error,
  loading,
}) {
  const [mode, setMode] = useState(initialRoomCode ? 'join' : 'menu'); // menu | host | join | server
  const [hostName, setHostName] = useState(() => localStorage.getItem('mafia_last_host_name') || 'المدير');
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('mafia_last_player_name') || '');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [serverUrl, setServerUrl] = useState(() => getSavedServerUrl());
  const [muted, setMuted] = useState(sfx.muted);
  const [updateInfo, setUpdateInfo] = useState(null);

  useEffect(() => {
    const checkCloudUpdate = () => {
      fetch(`${PUBLIC_VERSION_JSON_URL}?t=${Date.now()}`, { cache: 'no-store' })
        .then((r) => r.json())
        .then((data) => {
          if (data?.version) {
            setUpdateInfo({
              version: data.version,
              hasUpdate: data.version !== APP_VERSION,
              downloadUrl: PUBLIC_APK_DOWNLOAD_URL,
            });
          }
        })
        .catch(() => {});
    };

    const saved = getSavedServerUrl();
    if (saved) {
      fetch(`${saved}/api/app-version`, { cache: 'no-store' })
        .then((r) => r.json())
        .then((data) => {
          if (data?.ok && data.apkAvailable) {
            setUpdateInfo({
              version: data.version,
              hasUpdate: data.version !== APP_VERSION,
              downloadUrl: `${saved}${data.downloadUrl}`,
            });
          } else {
            checkCloudUpdate();
          }
        })
        .catch(() => {
          checkCloudUpdate();
        });
      return;
    }

    checkCloudUpdate();
  }, [serverUrl]);

  useEffect(() => {
    if (initialRoomCode) {
      setRoomCode(initialRoomCode);
      setMode('join');
    }
  }, [initialRoomCode]);

  const toggleMute = () => {
    sfx.muted = !sfx.muted;
    setMuted(sfx.muted);
    if (!sfx.muted) sfx.click();
  };

  const handleHostSubmit = (e) => {
    e.preventDefault();
    sfx.click();
    localStorage.setItem('mafia_last_host_name', hostName.trim() || 'المدير');
    if (mode === 'hotspot') {
      onCreateHotspotRoom(hostName.trim() || 'المدير');
    } else {
      onCreateRoom(hostName.trim() || 'المدير');
    }
  };

  const handleJoinSubmit = (e) => {
    e.preventDefault();
    sfx.click();
    localStorage.setItem('mafia_last_player_name', playerName.trim());
    onJoinRoom(roomCode.trim(), playerName.trim());
  };

  const handleSaveServer = (e) => {
    e.preventDefault();
    saveServerUrl(serverUrl);
    sfx.click();
    setMode('menu');
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#0b0d17] flex flex-col items-center justify-center p-5">
      {/* Ambient background blobs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-28 -right-24 w-80 h-80 rounded-full bg-rose-700/20 blur-3xl animate-fog" />
        <div className="absolute -bottom-28 -left-24 w-80 h-80 rounded-full bg-indigo-700/20 blur-3xl animate-fog" />
      </div>

      {/* Top utility bar with safe-area offset */}
      <div className="fixed top-[max(env(safe-area-inset-top),18px)] left-4 right-4 max-w-md mx-auto flex items-center justify-between z-20">
        <button
          type="button"
          onClick={() => setMode(mode === 'server' ? 'menu' : 'server')}
          className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-slate-400 hover:text-white transition"
          title="إعدادات السيرفر"
        >
          <Settings className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={toggleMute}
          className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-slate-400 hover:text-white transition"
          title={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
        >
          {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
        </button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-md"
      >
        {/* Logo Header */}
        <div className="text-center mb-8">
          <motion.div
            animate={{ rotate: [0, -3, 3, 0] }}
            transition={{ duration: 4, repeat: Infinity }}
            className="w-20 h-20 mx-auto mb-4 rounded-3xl bg-gradient-to-br from-rose-600 via-red-700 to-slate-900 border border-rose-400/30 shadow-2xl shadow-rose-900/40 flex items-center justify-center text-4xl"
          >
            🎭
          </motion.div>
          <h1 className="text-4xl font-black text-white tracking-tight">مافيا</h1>
          <p className="text-sm text-slate-400 mt-1.5">
            لعبة الجلسات والغموض — بالباركود أو بدون إنترنت
          </p>
        </div>

        {updateInfo?.hasUpdate && (
          <a
            href={updateInfo.downloadUrl}
            target="_blank"
            rel="noreferrer"
            className="mb-4 w-full rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 px-4 py-3 text-xs text-emerald-200 font-black flex items-center justify-center gap-2 transition"
          >
            <Download className="w-4 h-4 text-emerald-300" />
            <span>يتوفر تحديث جديد للتطبيق (v{updateInfo.version})! اضغط للتحديث</span>
          </a>
        )}

        {error && (
          <div className="mb-4 rounded-2xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-200 font-semibold text-center">
            {error}
          </div>
        )}

        {mode === 'menu' && (
          <div className="space-y-3">
            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => {
                sfx.click();
                setMode('host');
              }}
              className="w-full p-5 rounded-3xl bg-gradient-to-l from-rose-600 to-red-700 hover:from-rose-500 hover:to-red-600 border border-rose-400/30 shadow-xl shadow-rose-950/50 flex items-center gap-4 text-right transition"
            >
              <div className="w-12 h-12 rounded-2xl bg-black/25 flex items-center justify-center shrink-0">
                <Crown className="w-6 h-6 text-amber-300" />
              </div>
              <div className="flex-1">
                <div className="text-lg font-black text-white">إنشاء غرفة (أنا المدير)</div>
                <div className="text-xs text-rose-100/80 mt-0.5">
                  تحكم كامل بالأدوار، الباركود، الوقت، والتصويت
                </div>
              </div>
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => {
                sfx.click();
                setMode('hotspot');
              }}
              className="w-full p-4 rounded-3xl bg-gradient-to-l from-amber-600/25 via-slate-900 to-slate-900 hover:bg-slate-800/90 border border-amber-500/40 flex items-center gap-4 text-right transition"
            >
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                <Radio className="w-6 h-6 text-amber-300" />
              </div>
              <div className="flex-1">
                <div className="text-base font-black text-amber-200">غرفة أوفلاين بالباركود (موبايلات متعددة)</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  بدون إنترنت — افتح نقطة اتصال والكل يمسح الباركود
                </div>
              </div>
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => {
                sfx.click();
                setMode('join');
              }}
              className="w-full p-5 rounded-3xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-700/80 flex items-center gap-4 text-right transition"
            >
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center shrink-0">
                <Users className="w-6 h-6 text-indigo-300" />
              </div>
              <div className="flex-1">
                <div className="text-lg font-extrabold text-white">انضمام لغرفة (لاعب)</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  أدخل كود الغرفة أو امسح الباركود بكاميرا موبايلك
                </div>
              </div>
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => {
                sfx.click();
                onOpenOffline();
              }}
              className="w-full p-4 rounded-3xl bg-slate-900/60 hover:bg-slate-900 border border-slate-800 flex items-center gap-4 text-right transition"
            >
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="flex-1">
                <div className="text-base font-bold text-slate-100">وضع أوفلاين (موبايل واحد)</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  بدون إنترنت نهائياً — مرّر الموبايل لكل لاعب يكشف دوره
                </div>
              </div>
            </motion.button>
          </div>
        )}

        {(mode === 'host' || mode === 'hotspot') && (
          <form onSubmit={handleHostSubmit} className="rounded-3xl bg-slate-900/90 border border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
                {mode === 'hotspot' ? (
                  <Radio className="w-5 h-5 text-amber-400" />
                ) : (
                  <Crown className="w-5 h-5 text-amber-400" />
                )}
                {mode === 'hotspot' ? 'غرفة أوفلاين (نقطة اتصال / واي فاي)' : 'إنشاء غرفة جديدة'}
              </h2>
              <button
                type="button"
                onClick={() => setMode('menu')}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>

            {mode === 'hotspot' && (
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 leading-relaxed">
                {isNativeAndroid()
                  ? 'افتح نقطة الاتصال (Hotspot) في موبايلك (حتى بدون إنترنت)، وخلّي أصحابك يتصلون بيها ثم يمسحون الباركود بكاميرا موبايلاتهم!'
                  : 'ملاحظة: على الكمبيوتر يمكنك فتح غرفة محلية مباشرة، أما داخل تطبيق الأندرويد (APK) فسيشتغل سيرفر نقطة الاتصال تلقائياً بدون كمبيوتر وبدون نت.'}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1.5">اسم المدير</label>
              <input
                type="text"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                placeholder="مثال: أبو محمد"
                maxLength={24}
                className="w-full px-4 py-3.5 rounded-2xl bg-slate-950 border border-slate-700 text-white font-bold focus:outline-none focus:border-rose-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-4 rounded-2xl disabled:opacity-50 text-white font-black text-base shadow-lg transition ${
                mode === 'hotspot'
                  ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-900/40'
                  : 'bg-rose-600 hover:bg-rose-500 shadow-rose-900/40'
              }`}
            >
              {loading
                ? 'جاري تشغيل الغرفة...'
                : mode === 'hotspot'
                ? 'تشغيل السيرفر الأوفلاين وإنشاء الباركود'
                : 'فتح الغرفة وإنشاء الباركود'}
            </button>
          </form>
        )}

        {mode === 'join' && (
          <form onSubmit={handleJoinSubmit} className="rounded-3xl bg-slate-900/90 border border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-400" />
                انضمام للغرفة
              </h2>
              <button
                type="button"
                onClick={() => setMode('menu')}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1.5">كود الغرفة (4 أرقام)</label>
              <input
                type="text"
                inputMode="numeric"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="مثال: 4829"
                dir="ltr"
                className="w-full px-4 py-3.5 rounded-2xl bg-slate-950 border border-slate-700 text-white text-center text-2xl font-black tracking-[0.25em] focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1.5">اسمك في اللعبة</label>
              <input
                type="text"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="اكتب اسمك هنا..."
                maxLength={20}
                className="w-full px-4 py-3.5 rounded-2xl bg-slate-950 border border-slate-700 text-white font-bold focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading || !roomCode.trim() || !playerName.trim()}
              className="w-full py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-black text-base shadow-lg shadow-indigo-900/40 transition"
            >
              {loading ? 'جاري الدخول...' : 'دخول الغرفة'}
            </button>
          </form>
        )}

        {mode === 'server' && (
          <form onSubmit={handleSaveServer} className="rounded-3xl bg-slate-900/90 border border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                <Wifi className="w-5 h-5 text-emerald-400" />
                رابط السيرفر (للـ APK أو الأونلاين)
              </h2>
              <button
                type="button"
                onClick={() => setMode('menu')}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              إذا كنت تستخدم تطبيق الـ APK على الموبايل، ضع رابط السيرفر هنا (مثلاً رابط Render السحابي أو عنوان الشبكة المحلية مثل{' '}
              <span className="text-slate-200 font-mono" dir="ltr">http://192.168.1.5:3001</span>). اتركه فارغاً لاستخدام الرابط الافتراضي.
            </p>

            <input
              type="url"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder={getDefaultServerUrl()}
              dir="ltr"
              className="w-full px-4 py-3 rounded-2xl bg-slate-950 border border-slate-700 text-white text-sm font-mono focus:outline-none focus:border-emerald-500"
            />

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition"
            >
              حفظ الإعداد
            </button>

            {serverUrl && (
              <button
                type="button"
                onClick={() => {
                  setServerUrl('');
                  saveServerUrl('');
                  sfx.click();
                  setMode('menu');
                }}
                className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs transition"
              >
                🌐 استخدام السحابة التلقائية (مسح الرابط المحلي)
              </button>
            )}

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>إصدار التطبيق الحالي: <strong className="text-white">v{APP_VERSION}</strong></span>
              {updateInfo?.downloadUrl && (
                <a
                  href={updateInfo.downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> تحميل أحدث APK
                </a>
              )}
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
