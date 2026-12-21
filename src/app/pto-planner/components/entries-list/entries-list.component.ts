import { YearMenuComponent } from '../year-menu.component';
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { PtoStore } from '../../state/pto.store';
import { Entry } from '../../pto.types';
import { PlanSession } from '../../plan-session.service';

@Component({
  selector: 'app-entries-list',
  standalone: true,
  imports: [YearMenuComponent, CommonModule, FormsModule, RouterModule],
  templateUrl: './entries-list.component.html',
})
export class EntriesListComponent {
  store = inject(PtoStore);
  session = inject(PlanSession);

  // Edit copies so an invalid date cannot move a saved entry out of view.
  entries = computed(() => this.store.entriesWithBalances().map(({ entry, remaining }) =>
    ({ draft: { ...entry }, remaining })));

  resetDraft() {
    this.newDate.set(this.store.defaultEntryDate());
    this.newHours.set(8);
    this.newNote.set('');
    this.feedback.set('');
  }

  async save(e: Entry) {
    if (!this.store.inYearRange(e.date)) {
      this.feedback.set('Choose a date within the selected PTO year.');
      return;
    }
    if (!this.store.updateEntry({ ...e, hours: +e.hours || 0, note: e.note || '' })) {
      e.date = this.store.st().entries.find(item => item.id === e.id)?.date ?? e.date;
      this.feedback.set('Date change canceled.');
      return;
    }
    // Trigger an immediate persist; autosave will also catch subsequent edits
    try {
      await this.session.save();
      this.feedback.set('Entry saved.');
    } catch { this.feedback.set('Unable to save. Check your connection and try again.'); }
  }

  feedback = signal('');

  remove(e: Entry) {
    if (!window.confirm(`Delete the PTO entry for ${e.date} (${e.hours} hours)?`)) return;
    this.store.deleteEntry(e.id);
    this.feedback.set('Entry removed.');
    document.getElementById('addDate')?.focus();
  }

  // Add entry (like planner quick entry)
  newDate = signal(this.store.defaultEntryDate());
  newHours = signal<number>(8);
  newNote = signal<string>('');

  addEntryFromForm() {
    const date = this.newDate();
    if (!this.store.inYearRange(date)) {
      alert(`Date must be between ${this.store.yearStart()} and ${this.store.yearEndDisplay()} (inclusive).`);
      return;
    }
    if (!this.store.addEntry(date, +this.newHours() || 0, this.newNote() || '')) {
      this.feedback.set('No entry added.');
      return;
    }
    this.feedback.set('Entry added.');
    this.newDate.set(this.store.defaultEntryDate()); this.newHours.set(8); this.newNote.set('');
  }
}
