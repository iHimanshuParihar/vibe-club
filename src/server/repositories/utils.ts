export const makeId = (prefix: string): string => {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${ts}_${rand}`;
};

export const makeInviteCode = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
};

export const parseIntSafe = (
  val: string | undefined,
  fallback = 0
): number => {
  if (!val) return fallback;
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) ? n : fallback;
};

export const parseFloatSafe = (
  val: string | undefined,
  fallback = 0
): number => {
  if (!val) return fallback;
  const n = Number.parseFloat(val);
  return Number.isFinite(n) ? n : fallback;
};

export const todayKey = (now = Date.now()): string => {
  const d = new Date(now);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
