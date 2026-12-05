import { localEventInput, nextServerReset, parseLocalEventInput, parseServerEventInput, serverEventInput } from './event-time';
import { GAME_SERVERS } from './game-server';

describe('local event time', () => {
  it('round-trips an instant through local input and rejects invalid calendar dates', () => {
    const instant = '2026-07-19T10:15:01.250Z';
    expect(parseLocalEventInput(localEventInput(instant))?.toISOString()).toBe(instant);
    expect(parseLocalEventInput('2026-02-30T12:00')).toBeNull();
    expect(parseLocalEventInput('2026-01-01T25:00')).toBeNull();
  });

  describe('server event time', () => {
    it('converts fixed-offset wall times without using the browser time zone', () => {
      expect(parseServerEventInput('2026-03-29T02:30:01.250', 1)?.toISOString()).toBe('2026-03-29T01:30:01.250Z');
      expect(serverEventInput('2026-03-29T01:30:01.250Z', 1)).toBe('2026-03-29T02:30:01.250');
      expect(parseServerEventInput('2026-02-30T12:00', 8)).toBeNull();
      expect(parseServerEventInput('2026-01-01T25:00', 8)).toBeNull();
    });

    it('chooses the first reset strictly after the start for every configured server', () => {
      for (const servers of Object.values(GAME_SERVERS)) {
        for (const server of servers) {
          expect(nextServerReset('2026-12-31T03:59', server.resetHour)).toBe('2026-12-31T04:00:00.000');
          expect(nextServerReset('2026-12-31T04:00', server.resetHour)).toBe('2027-01-01T04:00:00.000');
          expect(nextServerReset('2026-12-31T18:00', server.resetHour)).toBe('2027-01-01T04:00:00.000');
        }
      }
      expect(nextServerReset('', 4)).toBeNull();
      expect(nextServerReset('2026-02-30T12:00', 4)).toBeNull();
    });
  });
});
