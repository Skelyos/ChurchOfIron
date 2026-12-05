import { Component, input } from '@angular/core';

export interface EventSummary {
  current: number;
  upcoming: number;
  ended: number;
  completed: number;
}

@Component({
  selector: 'app-planner-event-summary',
  template: `
    <ul class="event-summary" aria-label="Event summary">
      <li><strong>{{ summary().current }}</strong> current</li>
      <li><strong>{{ summary().upcoming }}</strong> upcoming</li>
      <li><strong>{{ summary().ended }}</strong> ended</li>
      <li><strong>{{ summary().completed }}</strong> completed</li>
    </ul>
  `,
  styles: `
    .event-summary {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0 0 12px;
      padding: 0;
      list-style: none;
    }
    li {
      padding: 4px 10px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--mat-sys-primary, #bd9bff) 12%, transparent);
      color: var(--mat-sys-on-surface-variant, #b9b6c4);
      font-size: 0.8rem;
    }
    strong { color: var(--mat-sys-on-surface, #f4f0fb); }
  `,
})
export class PlannerEventSummaryComponent {
  readonly summary = input.required<EventSummary>();
}
