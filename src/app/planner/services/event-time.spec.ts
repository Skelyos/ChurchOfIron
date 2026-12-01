import { localEventInput, parseLocalEventInput } from './event-time';

describe('local event time', () => {
  it('round-trips an instant through local input and rejects invalid calendar dates', () => {
    const instant = '2026-07-19T10:15:01.250Z';
    expect(parseLocalEventInput(localEventInput(instant))?.toISOString()).toBe(instant);
    expect(parseLocalEventInput('2026-02-30T12:00')).toBeNull();
    expect(parseLocalEventInput('2026-01-01T25:00')).toBeNull();
  });
});
