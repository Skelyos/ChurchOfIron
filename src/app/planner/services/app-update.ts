import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

declare const __APP_VERSION__: string;
declare const __BUILD_ID__: string;

@Injectable({ providedIn: 'root' })
export class AppUpdate {
  private readonly updates = inject(SwUpdate);
  readonly version = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'development';
  readonly build = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'development';
  readonly ready = signal(false);
  readonly error = signal('');

  constructor() {
    if (!this.updates.isEnabled) return;
    const subscription = this.updates.versionUpdates.subscribe((event) => {
      if (event.type === 'VERSION_READY') {
        this.ready.set(true);
        this.error.set('');
      } else if (event.type === 'VERSION_INSTALLATION_FAILED') {
        this.error.set(`Update failed: ${event.error}`);
      }
    });
    const unrecoverable = this.updates.unrecoverable.subscribe((event) => {
      this.error.set(`Application requires a reload: ${event.reason}`);
    });
    const timer = setInterval(() => {
      void this.updates.checkForUpdate().catch((error: unknown) => {
        this.error.set(`Update check failed: ${error instanceof Error ? error.message : String(error)}`);
      });
    }, 60 * 60 * 1000);
    inject(DestroyRef).onDestroy(() => {
      subscription.unsubscribe();
      unrecoverable.unsubscribe();
      clearInterval(timer);
    });
  }
}
