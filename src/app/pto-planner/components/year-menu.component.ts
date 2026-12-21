import { Component, EventEmitter, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PtoStore } from '../state/pto.store';

@Component({
  selector: 'app-year-menu',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section aria-label="PTO year and balance">
      <div>
        <label for="pto-year">PTO year</label>
        <select id="pto-year" [ngModel]="store.year()" (ngModelChange)="selectYear($event)">
          <option *ngFor="let y of store.years()" [ngValue]="y">{{ y }}{{ y === store.currentYear ? ' (current)' : '' }}</option>
        </select>
      </div>
      <div role="status">
        <div class="dates">Dec 31, {{ store.year()-1 }} – Dec 30, {{ store.year() }}</div>
        <strong>{{ store.fmt(store.view().startBal) }} hrs</strong>
        {{ store.year() > store.first() ? 'carried from ' + (store.year()-1) : 'starting balance' }}
        <div *ngIf="store.year() < store.anchorYear()">Accrual starts on {{ store.view().startDate }}.</div>
        <div *ngIf="store.view().carryCap != null">Carryover cap of {{ store.view().carryCap }} hrs on {{ store.view().carryReset }}</div>
      </div>
    </section>
  `,
  styles: [`
    section { display:flex; align-items:center; flex-wrap:wrap; gap:1rem 1.5rem;
      background:#0e1724; border:1px solid #38516b; border-radius:12px; padding:1rem; margin:1rem 0; }
    label { margin:0; }
    select { width:100%; }
    .dates { color:var(--muted); margin-bottom:.25rem; }
    strong { color:var(--accent); font-size:1.25rem; }
    @media(max-width:32rem) { section > div { width:100%; } }
  `]
})
export class YearMenuComponent {
  @Output() switched = new EventEmitter<void>();
  constructor(public store: PtoStore) {}
  selectYear(y: number) {
    this.store.year.set(y);
    this.switched.emit();
  }
}
