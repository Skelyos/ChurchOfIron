import { GameId } from '../models/planner.model';

export interface GameServer {
  id: string;
  label: string;
  /** Fixed UTC offset of the server clock, in hours (the servers do not observe daylight saving). */
  offsetHours: number;
  /** Daily reset hour in the server's fixed-offset clock. */
  resetHour: number;
}

const ASIA: GameServer = { id: 'asia', label: 'Asia (UTC+8)', offsetHours: 8, resetHour: 4 };
const AMERICA: GameServer = { id: 'america', label: 'America (UTC-5)', offsetHours: -5, resetHour: 4 };
const EUROPE: GameServer = { id: 'europe', label: 'Europe (UTC+1)', offsetHours: 1, resetHour: 4 };

/** Servers per game. The first entry is the default and matches the offset the event feeds are published in. */
export const GAME_SERVERS: Record<GameId, GameServer[]> = {
  zzz: [ASIA, { id: 'tw-hk-mo', label: 'TW / HK / MO (UTC+8)', offsetHours: 8, resetHour: 4 }, AMERICA, EUROPE],
  wuwa: [ASIA, { id: 'sea', label: 'SEA (UTC+8)', offsetHours: 8, resetHour: 4 },
    { id: 'hmt', label: 'HMT (UTC+8)', offsetHours: 8, resetHour: 4 }, AMERICA, EUROPE],
  endfield: [ASIA, { id: 'americas-europe', label: 'Americas / Europe (UTC-5)', offsetHours: -5, resetHour: 4 }],
};

/** The feeds publish wall-clock times of the Asia server. */
export const FEED_OFFSET_HOURS = 8;

export function isGameServer(game: GameId, id: unknown): id is string {
  return typeof id === 'string' && GAME_SERVERS[game].some((server) => server.id === id);
}

export function serverFor(game: GameId, id?: string): GameServer {
  return GAME_SERVERS[game].find((server) => server.id === id) ?? GAME_SERVERS[game][0];
}

/** Re-reads an ISO time that was parsed as Asia-server wall-clock as wall-clock on a server with `offsetHours`. */
export function shiftFeedTime(iso: string, offsetHours: number): string {
  return new Date(Date.parse(iso) + (FEED_OFFSET_HOURS - offsetHours) * 3600000).toISOString();
}
