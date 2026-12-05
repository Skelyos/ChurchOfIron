import { TestBed } from '@angular/core/testing';
import { EventActionsComponent, endOfServerDay, maxSnoozeDays, snoozeTarget } from './event-actions.component';

const DAY = 24 * 60 * 60 * 1000;

describe('event snooze', () => {
  it('snoozes to the end of the server day and caps at the event end', () => {
    const now = Date.parse('2026-12-10T00:00:00Z');
    const endOfToday = Date.parse('2026-12-10T16:00:00Z');
    expect(endOfServerDay(now, 8)).toBe(endOfToday);
    expect(endOfServerDay(now, -5)).toBe(Date.parse('2026-12-10T05:00:00Z'));
    expect(snoozeTarget(now, now + 9 * DAY, 1, 8)).toBe(endOfToday);
    expect(snoozeTarget(now, now + 9 * DAY, 2, 8)).toBe(endOfToday + DAY);
    expect(maxSnoozeDays(now, now + 2 * 3600000, 8)).toBe(1);
    expect(maxSnoozeDays(now, Date.parse('2026-12-13T12:00:00Z'), 8)).toBe(4);
    expect(snoozeTarget(now, Date.parse('2026-12-13T12:00:00Z'), 4, 8)).toBe(Date.parse('2026-12-13T12:00:00Z'));
  });

  it('steps by day, jumps to the limits and emits the target', () => {
    const fixture = TestBed.createComponent(EventActionsComponent);
    fixture.componentRef.setInput('now', new Date('2026-12-10T00:00:00Z'));
    fixture.componentRef.setInput('endsAt', '2026-12-13T12:00:00Z');
    const component = fixture.componentInstance;
    const emitted: string[] = [];
    component.snooze.subscribe((value) => emitted.push(value));
    component.step(1);
    expect(component.days()).toBe(2);
    component.toMax();
    expect(component.days()).toBe(4);
    component.step(1);
    expect(component.days()).toBe(4);
    component.confirm();
    expect(emitted).toEqual(['2026-12-13T12:00:00.000Z']);
    component.toMin();
    component.confirm();
    expect(emitted[1]).toBe('2026-12-10T16:00:00.000Z');
    component.step(-1);
    expect(component.days()).toBe(1);
  });

  it('starts collapsed with complete and snooze icons, expanding on snooze', () => {
    const fixture = TestBed.createComponent(EventActionsComponent);
    fixture.componentRef.setInput('now', new Date('2026-12-10T00:00:00Z'));
    fixture.componentRef.setInput('endsAt', '2026-12-13T12:00:00Z');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    let completed = 0;
    fixture.componentInstance.complete.subscribe(() => completed++);
    root.querySelector<HTMLButtonElement>('[aria-label="Complete event"]')!.click();
    expect(completed).toBe(1);
    let edited = 0;
    fixture.componentInstance.edit.subscribe(() => edited++);
    root.querySelector<HTMLButtonElement>('[aria-label="Edit event"]')!.click();
    expect(edited).toBe(1);
    root.querySelector<HTMLButtonElement>('[aria-label="Snooze event"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.snooze-label')).not.toBeNull();
    fixture.componentInstance.confirm();
    fixture.detectChanges();
    expect(root.querySelector('.snooze-label')).toBeNull();
  });

  it('keeps the optional delete action at the end of the group, including when snoozing', () => {
    const fixture = TestBed.createComponent(EventActionsComponent);
    fixture.componentRef.setInput('now', new Date('2026-12-10T00:00:00Z'));
    fixture.componentRef.setInput('endsAt', '2026-12-13T12:00:00Z');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[aria-label="Delete event"]')).toBeNull();

    fixture.componentRef.setInput('canDelete', true);
    fixture.detectChanges();
    let removed = 0;
    fixture.componentInstance.remove.subscribe(() => removed++);
    const lastButton = () => Array.from(root.querySelectorAll<HTMLButtonElement>('button')).pop()!;
    expect(lastButton().getAttribute('aria-label')).toBe('Delete event');
    expect(lastButton().querySelector('mat-icon')?.textContent?.trim()).toBe('delete');
    root.querySelector<HTMLButtonElement>('[aria-label="Snooze event"]')!.click();
    fixture.detectChanges();
    expect(lastButton().getAttribute('aria-label')).toBe('Delete event');
    lastButton().click();
    expect(removed).toBe(1);

    fixture.componentRef.setInput('active', false);
    fixture.detectChanges();
    expect(root.querySelectorAll('button').length).toBe(1);
    expect(lastButton().getAttribute('aria-label')).toBe('Delete event');
  });
});
