import { Injectable, computed, signal } from '@angular/core';
import { Entry, State, YearRules } from '../pto.types';
import { fmt as fmtNum, iso as toIso, parseDate as parseISODate, prevDay as prevDayISO, todayISO as todayISODate } from '../logic/accrual';
import { entriesSorted as sortEntries } from '../logic/windows';
import { firstDay, firstYear, lastDay, project, ptoYear } from '../logic/years';

@Injectable({ providedIn: 'root' })
export class PtoStore {
  // state
  st = signal<State>(this.defaultState());
  // bump when mutating nested structures
  changed = signal(0);

  get currentYear() { return ptoYear(todayISODate()); }
  readonly year = signal(this.currentYear);
  readonly anchorYear = computed(() => ptoYear(this.st().startDate));
  readonly first = computed(() => firstYear(this.st()));
  readonly years = computed(() => {
    const last = this.st().entries.reduce((y,e) => Math.max(y,ptoYear(e.date) || y),
      Math.max(this.currentYear + 2,this.first()+2,...Object.keys(this.st().yearRules ?? {}).map(Number)));
    return Array.from({length:last-this.first()+1}, (_,i) => this.first()+i);
  });
  yearStart = computed(() => firstDay(this.year()));
  yearEndDisplay = computed(() => lastDay(this.year()));
  private projection = computed(() => project(this.st(),this.year()));
  view = computed(() => this.projection().view);
  windows = computed(() => this.projection().rows);
  entriesWithBalances = computed(() => this.windows().flatMap(row =>
    row.items.map((entry, i) => ({ entry, remaining: row.remaining[i] }))
  ));
  eoyBalance = computed(() => this.projection().closing);
  totalPlanned = computed(() => this.fmt(this.view().entries.reduce((n,e) => n+e.hours,0)));
  defaultEntryDate() {
    const today = todayISODate();
    return this.inYearRange(today) ? today : this.yearStart();
  }

  fmt = fmtNum;
  iso = toIso;
  prevDay = prevDayISO;
  parseDate = parseISODate;
  todayISO = todayISODate;

  // utils
  inYearRange(isoStr: string) {
    const d = this.parseDate(isoStr);
    const a = this.parseDate(this.yearStart());
    const b = this.parseDate(this.yearEndDisplay());
    return !!(d && a && b && d >= a && d <= b);
  }

  // state update helpers
  setStartBal(v: any) { this.st.update(s => ({ ...s, startBal: Number(v) || 0 })); this.touch(); }
  setStartDate(v: string) { if (!v || ptoYear(v) !== this.year()) return; this.st.update(s => ({ ...s, startDate: v })); this.touch(); }
  private changeRules(change: Partial<YearRules>) {
    const y = this.year();
    this.st.update(s => y === this.first() ? {...s, ...change} : {
      ...s, yearRules: {...s.yearRules, [y]: {...s.yearRules?.[y], ...change}}
    });
    this.touch();
  }
  setMode(mode: State['mode']) { this.changeRules({mode}); }
  setHoursPerYear(v: number) { this.changeRules({hoursPerYear: Number(v)||0}); }
  setHoursPerPeriod(v: number) { this.changeRules({hoursPerPeriod: Number(v)||0}); }
  setPeriod(period: State['period']) { this.changeRules({period}); }
  setCustomDays(v: number) { this.changeRules({customDays: Math.max(1,Math.floor(Number(v)||1))}); }
  setCarryCap(v: number|null) { this.changeRules({carryCap: v == null ? null : Number(v)}); }
  setCarryReset(carryReset: string) { this.changeRules({carryReset}); }

  setOverride(k: string, val: any) {
    const num = Number(val);
    this.st.update(s => {
      const overrides = { ...(s.overrides || {}) } as Record<string, number>;
      if (val === '' || Number.isNaN(num)) delete overrides[k];
      else overrides[k] = num;
      return { ...s, overrides };
    });
    this.touch();
  }
  getOverride(key: string, computedVal: number) {
    const v = this.st().overrides?.[key];
    return (v === undefined || v === null) ? computedVal : v;
  }

  private confirmDate(date: string, hours: number, moving = false): boolean {
    const matches = this.st().entries.filter(entry => entry.date === date);
    if (!matches.length) return true;
    const used = matches.reduce((sum, entry) => sum + Number(entry.hours), 0);
    const day = this.parseDate(date)!.toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric'
    });
    const action = moving ? 'Move this entry to that date' : 'Add another entry';
    return window.confirm(
      `You already have ${this.fmt(used)} hours of PTO on ${day}.\n\n` +
      `This would bring the day’s total to ${this.fmt(used + hours)} hours.\n\n` +
      `${action} anyway?`
    );
  }

  private addEntryRaw(e: Entry) {
    this.st.update(s => ({ ...s, entries: [...s.entries, e] }));
    this.touch();
  }
  addEntry(date: string, hours: number, note: string): boolean {
    if (!this.confirmDate(date, hours)) return false;
    const id = (globalThis.crypto as any)?.randomUUID?.() ?? 'e' + Math.random().toString(36).slice(2);
    this.addEntryRaw({ id, date, hours: +hours || 0, note: note || '' });
    return true;
  }
  updateEntry(e: Entry): boolean {
    const original = this.st().entries.find(entry => entry.id === e.id);
    if (!original || (original.date !== e.date && !this.confirmDate(e.date, e.hours, true))) return false;
    this.st.update(s => ({
      ...s,
      entries: s.entries.map((x: Entry) => x.id === e.id ? { ...e, hours: +e.hours || 0, note: e.note || '' } : x)
    }));
    this.touch();
    return true;
  }
  deleteEntry(id: string) {
    this.st.update(s => ({ ...s, entries: s.entries.filter((x: Entry) => x.id !== id) }));
    this.touch();
  }

  // expose sorted entries if needed by UI
  entriesSorted = () => sortEntries(this.view());

  // persistence
  serialize(): string {
    return JSON.stringify(this.st(), null, 2);
  }
  loadFromParsed(obj: any) {
    const idgen = () => (globalThis.crypto as any)?.randomUUID?.() ?? 'e' + Math.random().toString(36).slice(2);
    const base = this.defaultState();
    const merged: State = {
      ...base,
      ...obj,
      entries: (obj.entries || []).map((e: any) => ({ id: e.id || idgen(), date: e.date, hours: +e.hours || 0, note: e.note || '' })),
      overrides: obj.overrides || {}
    };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(merged.startDate) || !Number.isFinite(+this.parseDate(merged.startDate)!)) {
      throw new Error('Invalid starting date');
    }
    merged.firstPlanYear = firstYear(merged);
    if (merged.firstPlanYear < 1900 || !Number.isInteger(merged.firstPlanYear) ||
        merged.entries.some(e => !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) ||
        Object.keys(merged.yearRules ?? {}).some(k => !/^\d{4}$/.test(k))) {
      throw new Error('Invalid PTO year');
    }
    this.st.set(merged);
    if (!this.years().includes(this.year())) this.year.set(this.first());
    this.touch();
  }

  // book-keeping
  touch() {
    const { scrollX, scrollY } = window;
    // ensure all entries have ids
    this.st.update(s => {
      const idgen = () => (globalThis.crypto as any)?.randomUUID?.() ?? 'e' + Math.random().toString(36).slice(2);
      const entries = s.entries.map((e: Entry) => e.id ? e : ({ ...e, id: idgen() }));
      return { ...s, entries };
    });
    this.changed.update(v => v + 1);
    queueMicrotask(() => window.scrollTo(scrollX, scrollY));
  }

  defaultState(): State {

    return {
      startBal: 40,
      startDate: todayISODate(),
      mode: 'perYear',
      hoursPerYear: 120,
      hoursPerPeriod: 10,
      period: 'semiMonthly',
      customDays: 14,
      carryCap: null,
      carryReset: ptoYear(todayISODate()) + '-01-01',
      entries: [],
      overrides: {}
    };
  }
}
