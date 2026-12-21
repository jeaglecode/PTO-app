import { RedirectCommand, Router } from '@angular/router';
import { Injectable, effect, inject, signal } from '@angular/core';
import { PtoDataService } from './pto-data.service';
import { PtoStore } from './state/pto.store';
import { AuthService } from '../auth/auth.service';

// One loaded plan and one save queue for both routes, regardless of selected year.
@Injectable({providedIn: 'root'})
export class PlanSession {
  private store = inject(PtoStore);
  private data = inject(PtoDataService);
  private auth = inject(AuthService);
  private owner = '';
  private saved = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private writing?: Promise<void>;
  readonly status = signal('');

  constructor() {
    effect(() => {
      const tick = this.store.changed();
      if (!this.owner || this.saved === tick) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.save().catch(() => {}), 500);
    });
    const persist = () => {
      if (this.owner && this.owner === this.auth.user()?.id && this.saved !== this.store.changed()) {
        void this.data.saveKeepalive(this.store.st(), this.owner);
      }
    };
    window.addEventListener('pagehide', persist);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) persist();
    });
  }

  async open() {
    const user = await this.data.uid();
    if (user === this.owner) return true;
    this.reset();
    const state = await this.data.load();
    if (user !== await this.data.uid()) throw new Error('Session changed');
    this.store.year.set(this.store.currentYear);
    this.store.loadFromParsed(state ?? this.store.defaultState());
    this.saved = this.store.changed();
    this.owner = user;
    return true;
  }

  reset() {
    clearTimeout(this.timer);
    this.owner = '';
    this.status.set('');
  }

  retry() { void this.save().catch(() => {}); }

  async save(): Promise<void> {
    clearTimeout(this.timer);
    while (this.writing) await this.writing;
    if (!this.owner || this.saved === this.store.changed()) return;
    const tick = this.store.changed();
    const owner = this.owner;
    this.status.set('Saving…');
    this.writing = this.data.save(this.store.st(), owner);
    try {
      await this.writing;
      if (owner === this.owner) {
        this.saved = tick;
        this.status.set('Saved');
      }
    } catch (error) {
      this.status.set('Could not save. Check your connection and retry.');
      throw error;
    } finally {
      this.writing = undefined;
    }
    if (owner === this.owner && this.saved !== this.store.changed()) await this.save();
  }
}

export function openPlan() {
  const router = inject(Router);
  return inject(PlanSession).open().catch(() => {
    alert('Could not load your PTO plan. Please reload to try again.');
    return new RedirectCommand(router.parseUrl('/login'));
  });
}
