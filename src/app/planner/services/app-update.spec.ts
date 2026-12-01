import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { AppUpdate } from './app-update';

describe('app updates', () => {
  it('only signals an update when ready and reports installation failures', () => {
    const events = new Subject<VersionEvent>();
    TestBed.configureTestingModule({
      providers: [{
        provide: SwUpdate,
        useValue: { isEnabled: true, versionUpdates: events, unrecoverable: new Subject(), checkForUpdate: async () => false },
      }],
    });
    const update = TestBed.inject(AppUpdate);
    events.next({ type: 'VERSION_DETECTED', version: { hash: 'new' } });
    expect(update.ready()).toBeFalse();
    events.next({ type: 'VERSION_INSTALLATION_FAILED', version: { hash: 'new' }, error: 'network' });
    expect(update.error()).toContain('network');
    events.next({ type: 'VERSION_READY', currentVersion: { hash: 'old' }, latestVersion: { hash: 'new' } });
    expect(update.ready()).toBeTrue();
    expect(update.error()).toBe('');
  });

  it('checks for updates periodically and reports check failures', fakeAsync(() => {
    const checkForUpdate = jasmine.createSpy().and.rejectWith(new Error('offline'));
    TestBed.configureTestingModule({
      providers: [{
        provide: SwUpdate,
        useValue: { isEnabled: true, versionUpdates: new Subject(), unrecoverable: new Subject(), checkForUpdate },
      }],
    });
    const update = TestBed.inject(AppUpdate);
    tick(60 * 60 * 1000);
    expect(checkForUpdate).toHaveBeenCalledTimes(1);
    expect(update.error()).toContain('offline');
    TestBed.resetTestingModule();
  }));
});
