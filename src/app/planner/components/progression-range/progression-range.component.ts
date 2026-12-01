import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-progression-range',
  imports: [FormsModule],
  templateUrl: './progression-range.component.html',
  styleUrl: './progression-range.component.scss',
})
export class ProgressionRangeComponent {
  readonly label = input.required<string>();
  readonly minimum = input.required<number>();
  readonly maximum = input.required<number>();
  readonly current = input.required<number>();
  readonly target = input.required<number>();
  readonly currentChange = output<number | null>();
  readonly targetChange = output<number | null>();
}
