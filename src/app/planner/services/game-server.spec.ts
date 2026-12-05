import { PlannerStorage } from './planner-storage';
import { GAME_SERVERS, isGameServer, serverFor, shiftFeedTime } from './game-server';

describe('game servers', () => {
  it('re-reads Asia wall-clock feed times on the selected server', () => {
    expect(shiftFeedTime('2026-12-02T03:00:00.000Z', 8)).toBe('2026-12-02T03:00:00.000Z');
    expect(shiftFeedTime('2026-12-02T03:00:00.000Z', -5)).toBe('2026-12-02T16:00:00.000Z');
    expect(shiftFeedTime('2026-12-02T03:00:00.000Z', 1)).toBe('2026-12-02T10:00:00.000Z');
  });

  it('defaults to the first server and only accepts known servers per game', () => {
    expect(serverFor('endfield').id).toBe('asia');
    expect(serverFor('endfield', 'europe').id).toBe('asia');
    expect(serverFor('endfield', 'americas-europe').offsetHours).toBe(-5);
    expect(isGameServer('endfield', 'europe')).toBeFalse();
    expect(isGameServer('wuwa', 'hmt')).toBeTrue();
    expect(Object.values(GAME_SERVERS).every((servers) => servers[0].offsetHours === 8)).toBeTrue();
  });

  it('persists valid selections and rejects unknown servers', () => {
    const storage = new PlannerStorage();
    const state = storage.parse(JSON.stringify({ servers: { zzz: 'america', endfield: 'americas-europe' } }));
    expect(state.servers).toEqual({ zzz: 'america', endfield: 'americas-europe' });
    expect(() => storage.parse(JSON.stringify({ servers: { endfield: 'europe' } }))).toThrowError('Invalid game servers');
  });
});
