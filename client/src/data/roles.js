export const ROLES = {
  // ==================== فريق المافيا ====================
  mafia: {
    id: 'mafia',
    name: 'مافيا',
    team: 'mafia',
    teamLabel: 'فريق المافيا',
    emoji: '🔫',
    color: 'from-rose-700 via-red-800 to-slate-950',
    badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    accent: '#e11d48',
    shortDesc: 'تخلّص من المواطنين بالليل دون أن تنكشف في النهار.',
    nightPrompt: 'اختر الضحية التي تريد اغتيالها الليلة:',
    isExtra: false,
  },
  godfather: {
    id: 'godfather',
    name: 'العرّاب',
    team: 'mafia',
    teamLabel: 'فريق المافيا',
    emoji: '🎩',
    color: 'from-red-900 via-rose-950 to-black',
    badge: 'bg-red-500/25 text-red-200 border-red-500/50',
    accent: '#dc2626',
    shortDesc: 'زعيم المافيا! يظهر للمحقق كأنه "بريء" في أول فحص فقط، وفي المرة الثانية ينكشف.',
    nightPrompt: 'اختر الضحية التي تريد اغتيالها الليلة:',
    isExtra: true,
  },
  silencer: {
    id: 'silencer',
    name: 'الكاتم',
    team: 'mafia',
    teamLabel: 'فريق المافيا',
    emoji: '🔇',
    color: 'from-rose-800 via-slate-900 to-black',
    badge: 'bg-rose-500/20 text-rose-200 border-rose-500/40',
    accent: '#be123c',
    shortDesc: 'من فريق المافيا؛ يختار لاعباً كل ليلة ليكتم صوته ويمنعه من الكلام في نهار اليوم التالي.',
    nightPrompt: 'اختر الشخص الذي تريد كتم صوته غداً:',
    isExtra: true,
  },
  framer: {
    id: 'framer',
    name: 'المزيّف',
    team: 'mafia',
    teamLabel: 'فريق المافيا',
    emoji: '🎭',
    color: 'from-red-800 via-purple-950 to-black',
    badge: 'bg-rose-500/20 text-pink-200 border-rose-500/40',
    accent: '#e11d48',
    shortDesc: 'من فريق المافيا؛ يزيّف هوية لاعب بريء بالليل فيظهر للمحقق كأنه مجرم (مافيا)!',
    nightPrompt: 'اختر لاعباً لتزييف هويته أمام المحقق الليلة:',
    isExtra: true,
  },
  roleblocker: {
    id: 'roleblocker',
    name: 'المعطّل',
    team: 'mafia',
    teamLabel: 'فريق المافيا',
    emoji: '🚫',
    color: 'from-rose-900 via-zinc-900 to-black',
    badge: 'bg-red-500/20 text-red-300 border-red-500/40',
    accent: '#b91c1c',
    shortDesc: 'من فريق المافيا؛ يعطّل قدرة لاعب واحد بالليل (يمنع الطبيب أو المحقق أو غيرهم من العمل).',
    nightPrompt: 'اختر الشخص الذي تريد تعطيل قدرته الليلة:',
    isExtra: true,
  },
  bomber: {
    id: 'bomber',
    name: 'الانتحاري',
    team: 'mafia',
    teamLabel: 'فريق المافيا',
    emoji: '💣',
    color: 'from-orange-800 via-red-950 to-black',
    badge: 'bg-orange-500/25 text-orange-200 border-orange-500/50',
    accent: '#ea580c',
    shortDesc: 'المفجّر من فريق المافيا؛ إذا أعدمته المدينة بالتصويت يختار شخصاً واحداً ويفجّره معه!',
    nightPrompt: null,
    isExtra: true,
  },
  traitor: {
    id: 'traitor',
    name: 'الخائن',
    team: 'mafia',
    teamLabel: 'خائن (يفوز مع المافيا)',
    emoji: '🐍',
    color: 'from-rose-950 via-amber-950 to-black',
    badge: 'bg-amber-500/20 text-rose-300 border-rose-500/40',
    accent: '#f43f5e',
    shortDesc: 'يظهر للمحقق كمواطن بريء لكنه مع المافيا! يعرف جميع أعضاء المافيا وأدوارهم ويفوز معهم.',
    nightPrompt: null,
    isExtra: true,
  },

  // ==================== فريق المواطنين ====================
  doctor: {
    id: 'doctor',
    name: 'الطبيب',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    emoji: '🩺',
    color: 'from-emerald-600 via-teal-800 to-slate-950',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    accent: '#10b981',
    shortDesc: 'تحمي شخصاً واحداً كل ليلة من القتل (يمكنك حماية نفسك).',
    nightPrompt: 'اختر الشخص الذي تريد حمايته الليلة:',
    isExtra: false,
  },
  detective: {
    id: 'detective',
    name: 'المحقق',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    emoji: '🕵️',
    color: 'from-sky-600 via-blue-800 to-slate-950',
    badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    accent: '#0ea5e9',
    shortDesc: 'تفحص لاعباً واحداً كل ليلة لتكتشف إن كان مجرماً (مافيا) أم بريئاً.',
    nightPrompt: 'اختر الشخص الذي تريد التحقيق في هويته:',
    isExtra: false,
  },
  sniper: {
    id: 'sniper',
    name: 'القنّاص',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    emoji: '🎯',
    color: 'from-amber-600 via-orange-800 to-slate-950',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    accent: '#f59e0b',
    shortDesc: 'لديك رصاصة واحدة بالليل؛ إذا أصبت مجرماً يموت، وإذا أطلقت على مواطن بريء تموت أنت بدلاً عنه!',
    nightPrompt: 'اختر هدفك (احذر: إذا كان مواطناً بريئاً ستموت أنت بدلاً عنه):',
    isExtra: true,
  },
  bulletproof: {
    id: 'bulletproof',
    name: 'المدرّع',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    emoji: '🛡️',
    color: 'from-cyan-700 via-slate-800 to-slate-950',
    badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    accent: '#06b6d4',
    shortDesc: 'لديك درع واقٍ يتحمّل أول محاولة قتل بالليل دون أن تموت!',
    nightPrompt: null,
    isExtra: true,
  },
  bodyguard: {
    id: 'bodyguard',
    name: 'البوديجارد',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    emoji: '🕶️',
    color: 'from-teal-700 via-slate-800 to-slate-950',
    badge: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    accent: '#14b8a6',
    shortDesc: 'تحمي شخصاً بالليل؛ إذا هجم عليه قاتل تموت أنت بدلاً عنه وتقتل المهاجم معك!',
    nightPrompt: 'اختر الشخص الذي تريد حراسته الليلة:',
    isExtra: true,
  },
  jailor: {
    id: 'jailor',
    name: 'السجّان',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    emoji: '🔒',
    color: 'from-blue-700 via-indigo-900 to-slate-950',
    badge: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    accent: '#3b82f6',
    shortDesc: 'تسجن لاعباً كل ليلة؛ المسجون محمي تماماً من القتل لكن قدرته الليلية تتعطل!',
    nightPrompt: 'اختر الشخص الذي تريد سجنه الليلة:',
    isExtra: true,
  },
  journalist: {
    id: 'journalist',
    name: 'الصحفي',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    emoji: '📰',
    color: 'from-violet-600 via-indigo-800 to-slate-950',
    badge: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
    accent: '#8b5cf6',
    shortDesc: 'تختار شخصين كل ليلة: إذا كانا من نفس الفريق يظهر لك "صح"، وإذا من فرق مختلفة يظهر "خطأ"!',
    nightPrompt: 'اختر شخصين لمقارنة فريقهما الليلة:',
    isExtra: true,
  },
  citizen: {
    id: 'citizen',
    name: 'مواطن',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    emoji: '🏘️',
    color: 'from-indigo-600 via-slate-800 to-slate-950',
    badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    accent: '#6366f1',
    shortDesc: 'استخدم ذكاءك وملاحظتك في النقاش لكشف المافيا والتصويت ضدهم.',
    nightPrompt: null,
    isExtra: false,
  },

  // ==================== المحايدون ====================
  jester: {
    id: 'jester',
    name: 'القس',
    team: 'neutral',
    teamLabel: 'مستقل',
    emoji: '⛪',
    color: 'from-fuchsia-600 via-purple-800 to-slate-950',
    badge: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40',
    accent: '#d946ef',
    shortDesc: 'هدفك أن تقنع المدينة بإعدامك بالتصويت! إذا أعدموك تفوز وحدك.',
    nightPrompt: null,
    isExtra: true,
  },
  serial_killer: {
    id: 'serial_killer',
    name: 'السفّاح',
    team: 'neutral',
    teamLabel: 'مستقل (قاتل منفرد)',
    emoji: '🔪',
    color: 'from-purple-900 via-rose-950 to-black',
    badge: 'bg-purple-500/25 text-purple-200 border-purple-500/50',
    accent: '#9333ea',
    shortDesc: 'عدو الجميع (ضد المافيا والمواطنين)! تقتل شخصاً كل ليلة وتفوز إذا بقيت وحدك.',
    nightPrompt: 'اختر الضحية التي تريد قتلها الليلة:',
    isExtra: true,
  },
  impersonator: {
    id: 'impersonator',
    name: 'المنتحل',
    team: 'neutral',
    teamLabel: 'مستقل',
    emoji: '🪞',
    color: 'from-slate-600 via-indigo-900 to-black',
    badge: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
    accent: '#818cf8',
    shortDesc: 'يظهر للمحقق كأنه بريء؛ يختار لاعباً بالليل، وبمجرد موت ذلك اللاعب يتحول المنتحل تلقائياً إلى نفس دوره وفريقه!',
    nightPrompt: 'اختر الشخص الذي تريد انتحال دوره عند موته:',
    isExtra: true,
  },
};

export const ROLE_GROUPS = [
  {
    title: 'فريق المافيا 🔫',
    roles: ['mafia', 'godfather', 'silencer', 'framer', 'roleblocker', 'bomber', 'traitor'],
  },
  {
    title: 'فريق المواطنين 🛡️',
    roles: ['doctor', 'detective', 'sniper', 'bulletproof', 'bodyguard', 'jailor', 'journalist'],
  },
  {
    title: 'المحايدون / المستقلون ⛪',
    roles: ['jester', 'serial_killer', 'impersonator'],
  },
];

export const ROLE_ORDER = ROLE_GROUPS.flatMap((g) => g.roles);

export function getRoleInfo(roleId) {
  return ROLES[roleId] || ROLES.citizen;
}

// Smart balanced Mafia role preset based on total player count
export function getSuggestedRolesForCount(count) {
  const base = {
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
  };

  if (count <= 4) {
    base.mafia = 1;
    base.doctor = 1;
    base.detective = count >= 4 ? 1 : 0;
  } else if (count <= 6) {
    base.mafia = 1;
    base.godfather = count >= 6 ? 1 : 0;
    base.doctor = 1;
    base.detective = 1;
    base.jester = count === 6 ? 1 : 0;
  } else if (count <= 9) {
    base.mafia = 1;
    base.godfather = 1;
    base.silencer = count >= 8 ? 1 : 0;
    base.doctor = 1;
    base.detective = 1;
    base.sniper = 1;
    base.bodyguard = count >= 9 ? 1 : 0;
    base.jester = 1;
  } else {
    base.mafia = 1;
    base.godfather = 1;
    base.silencer = 1;
    base.traitor = 1;
    base.doctor = 1;
    base.detective = 1;
    base.sniper = 1;
    base.bulletproof = 1;
    base.journalist = count >= 11 ? 1 : 0;
    base.serial_killer = count >= 12 ? 1 : 0;
    base.jester = 1;
  }
  return base;
}
