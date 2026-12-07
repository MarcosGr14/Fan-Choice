import { useCallback, useReducer, useRef } from 'react';

const prefix = 'fan-choice:ballot-draft:v1:';
const maxAge = 45 * 86_400_000;

export function ballotDraftKey(account: string | undefined, season: string | null | undefined, ...scope: (string | undefined)[]) {
  return account && season && scope.every(Boolean) ? prefix + JSON.stringify([account, season, ...scope]) : null;
}

type Picks = string[];
type Change = Picks | ((previous: Picks) => Picks);
export type StoredDraft = { picks: Picks; at: number };

export function parseBallotDraft(raw: string | null, now = Date.now()): StoredDraft | null {
  try {
    const data: unknown = raw === null ? null : JSON.parse(raw);
    if (!data || typeof data !== 'object' || !('picks' in data) || !('at' in data) ||
      !Array.isArray(data.picks) || data.picks.length > 500 || !data.picks.every(id => typeof id === 'string' && id.length <= 120) ||
      typeof data.at !== 'number' || !Number.isFinite(data.at) || now - data.at > maxAge) return null;
    return { picks: data.picks, at: data.at };
  } catch { return null; }
}

export function useBallotDraft(key: string | null, slots = 0) {
  const records = useRef(new Map<string, Picks>());
  const unavailable = useRef(new Set<string>());
  const [, redraw] = useReducer((version: number) => version + 1, 0);

  const read = useCallback(() => {
    let picks: Picks = [];
    if (key) {
      try { picks = unavailable.current.has(key) ? records.current.get(key) ?? [] : parseBallotDraft(localStorage.getItem(key))?.picks ?? []; }
      catch { picks = records.current.get(key) ?? []; }
    }
    return slots ? Array.from({ length: slots }, (_, index) => picks[index] ?? '') : picks;
  }, [key, slots]);

  const set = useCallback((change: Change) => {
    if (!key) return;
    const picks = typeof change === 'function' ? change(read()) : change;
    if (picks.some(Boolean)) records.current.set(key, picks);
    else records.current.delete(key);
    try {
      if (picks.some(Boolean)) localStorage.setItem(key, JSON.stringify({ picks, at: Date.now() }));
      else localStorage.removeItem(key);
      unavailable.current.delete(key);
    } catch { unavailable.current.add(key); }
    redraw();
  }, [key, read]);

  const picks = read();
  return { picks, set, stored: Boolean(key && picks.some(Boolean) && !unavailable.current.has(key)) };
}
