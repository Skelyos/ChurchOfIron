import { TestBed } from '@angular/core/testing';
import { EventFeed, parseEventFeed } from './event-feed';
import { PlannerCache } from './planner-cache';

const activity = {
  name: 'Test activity', description: 'Details',
  startTime: '2026-12-01T04:00:00', endTime: '2026-12-02T03:59:59',
};

describe('event feed', () => {
  it('restores a validated last-successful feed and keeps its timestamp after a failed refresh', async () => {
    let saved: unknown;
    const cache = {
      read: async () => saved,
      write: async (_key: string, value: unknown) => { saved = structuredClone(value); },
      report: jasmine.createSpy('report'),
    };
    TestBed.configureTestingModule({ providers: [{ provide: PlannerCache, useValue: cache }] });
    const fetchSpy = spyOn(window, 'fetch').and.resolveTo(new Response(JSON.stringify({
      version: '3.3', activities: [activity],
    })));
    const feed = TestBed.inject(EventFeed);
    await feed.load('zzz');
    const timestamp = feed.state().zzz.refreshedAt;
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: PlannerCache, useValue: cache }] });
    const restored = TestBed.inject(EventFeed);
    await restored.restore('zzz');
    expect(restored.state().zzz.events[0].name).toBe('Test activity');
    expect(restored.state().zzz.cached).toBeTrue();
    fetchSpy.and.resolveTo(new Response('', { status: 503 }));
    await restored.load('zzz');
    expect(restored.state().zzz.refreshedAt).toBe(timestamp);
    expect(restored.state().zzz.error).toContain('503');
    expect(restored.state().zzz.events.length).toBe(1);
    expect(cache.report).not.toHaveBeenCalled();
  });

  it('parses activities in UTC+8 and includes Endfield banners with distinct identities', () => {
    const data = { version: '1.7', activities: [activity, { ...activity, startTime: '2026-12-01T05:00:00' }],
      pools: [{ name: 'Banner', startTime: activity.startTime, endTime: activity.endTime }] };
    const { events, version } = parseEventFeed('endfield', data);
    expect(version).toBe('1.7');
    expect(events.length).toBe(3);
    expect(events[0].startsAt).toBe('2026-11-30T20:00:00.000Z');
    expect(events[0].endsAt).toBe('2026-12-01T19:59:59.000Z');
    expect(events[0].id).not.toBe(events[1].id);
    expect(events[2].category).toBe('banner');
    expect(parseEventFeed('zzz', data).events.length).toBe(2);
    expect(parseEventFeed('wuwa', data).events[0].game).toBe('wuwa');
    expect(parseEventFeed('zzz', { activities: [] }).version).toBeNull();
  });

  it('keeps only valid HTTPS cover images', () => {
    const cover = 'https://example.com/cover.png';
    const { events } = parseEventFeed('zzz', { activities: [
      { ...activity, name: 'Good', cover },
      { ...activity, name: 'Insecure', cover: 'http://example.com/cover.png' },
      { ...activity, name: 'Invalid', cover: 'not a url' },
      { ...activity, name: 'Missing' },
    ] });
    expect(events.map((event) => event.coverUrl)).toEqual([cover, undefined, undefined, undefined]);
  });

  it('rejects malformed, impossible, reversed and duplicate events', () => {
    expect(() => parseEventFeed('zzz', {})).toThrow();
    expect(() => parseEventFeed('zzz', { version: 3.3, activities: [] })).toThrow();
    expect(() => parseEventFeed('zzz', { version: ' ', activities: [] })).toThrow();
    expect(() => parseEventFeed('endfield', { activities: [], pools: {} })).toThrow();
    expect(() => parseEventFeed('wuwa', { activities: [{ ...activity, startTime: '2026-02-30T04:00:00' }] })).toThrow();
    expect(() => parseEventFeed('wuwa', { activities: [{ ...activity, startTime: '2026-12-01T04:00:00Z' }] })).toThrow();
    expect(() => parseEventFeed('zzz', { activities: [{ ...activity, endTime: activity.startTime }] })).toThrow();
    expect(() => parseEventFeed('zzz', { activities: [activity, activity] })).toThrow();
  });

  it('loads games independently and preserves the successful snapshot and refresh time on failure', async () => {
    const fetchSpy = spyOn(window, 'fetch').and.callFake(async (url) =>
      String(url).includes('/ww-')
        ? new Response('', { status: 503 })
        : new Response(JSON.stringify({ version: '3.3', activities: [activity] })));
    const feed = TestBed.inject(EventFeed);
    await Promise.all([feed.load('zzz'), feed.load('wuwa'), feed.load('endfield')]);
    expect(feed.state().zzz.events.length).toBe(1);
    expect(feed.state().zzz.version).toBe('3.3');
    expect(feed.state().endfield.events.length).toBe(1);
    expect(feed.state().wuwa.error).toContain('503');
    expect(feed.state().wuwa.refreshedAt).toBeNull();
    const lastSuccess = feed.state().zzz.refreshedAt;
    fetchSpy.and.resolveTo(new Response('', { status: 500 }));
    await feed.load('zzz');
    expect(feed.state().zzz.error).toContain('500');
    expect(feed.state().zzz.events.length).toBe(1);
    expect(feed.state().zzz.version).toBe('3.3');
    expect(feed.state().zzz.refreshedAt).toBe(lastSuccess);
  });

  it('ignores out-of-order refreshes', async () => {
    let finish!: (response: Response) => void;
    const fetchSpy = spyOn(window, 'fetch').and.callFake(() =>
      new Promise<Response>((resolve) => { finish = resolve; }));
    const feed = TestBed.inject(EventFeed);
    const old = feed.load('zzz');
    expect(feed.state().zzz.loading).toBeTrue();
    fetchSpy.and.resolveTo(new Response(JSON.stringify({ version: '3.4', activities: [{ ...activity, name: 'New' }] })));
    await feed.load('zzz');
    finish(new Response(JSON.stringify({ version: '3.3', activities: [activity] })));
    await old;
    expect(feed.state().zzz.events[0].name).toBe('New');
    expect(feed.state().zzz.version).toBe('3.4');
    expect(feed.state().zzz.loading).toBeFalse();
  });
});
