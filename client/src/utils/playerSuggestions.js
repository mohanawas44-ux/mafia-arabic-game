const STORAGE_KEY = 'mafia_saved_player_names';
const MAX_NAMES = 120;

export function normalizeArabic(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F]/g, ''); // strip Arabic diacritics
}

export function getSavedNames() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'string' && n.trim().length >= 1) : [];
  } catch {
    return [];
  }
}

export function savePlayerNames(names) {
  if (!Array.isArray(names) || names.length === 0) return getSavedNames();
  const current = getSavedNames();
  const seen = new Set();
  const merged = [];

  const incoming = names.map((n) => String(n || '').trim()).filter((n) => n.length >= 1);
  for (const name of [...incoming, ...current]) {
    const key = normalizeArabic(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(name);
    if (merged.length >= MAX_NAMES) break;
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }
  return merged;
}

export function removeSavedName(nameToRemove) {
  const targetKey = normalizeArabic(nameToRemove);
  const next = getSavedNames().filter((n) => normalizeArabic(n) !== targetKey);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function filterSuggestions(query, existingNames = []) {
  const existingSet = new Set(existingNames.map((n) => normalizeArabic(n)));
  const q = normalizeArabic(query);
  const all = getSavedNames();

  const matched = q
    ? all.filter((n) => normalizeArabic(n).includes(q))
    : all;

  // Sort: not-yet-in-room first, then starts-with query first
  return matched
    .map((name) => ({
      name,
      alreadyAdded: existingSet.has(normalizeArabic(name)),
    }))
    .sort((a, b) => {
      if (a.alreadyAdded !== b.alreadyAdded) return a.alreadyAdded ? 1 : -1;
      if (q) {
        const aStarts = normalizeArabic(a.name).startsWith(q) ? 0 : 1;
        const bStarts = normalizeArabic(b.name).startsWith(q) ? 0 : 1;
        return aStarts - bStarts;
      }
      return 0;
    })
    .slice(0, 12);
}
