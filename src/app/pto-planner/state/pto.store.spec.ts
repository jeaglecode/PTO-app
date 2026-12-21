import { PtoStore } from './pto.store';
import { ptoYear } from '../logic/years';

describe('PTO year rollover', () => {
  let store: PtoStore;
  beforeEach(() => {
    store = new PtoStore();
    store.loadFromParsed({ startDate: '2026-01-01', startBal: 40, mode: 'perPeriod',
      period: 'semiMonthly', hoursPerPeriod: 5, carryReset: '2026-01-01', entries: [] });
    store.year.set(2026);
  });

  it('counts Dec 31 usage in the next year and posts the final accrual once', () => {
    expect(ptoYear('2026-12-31')).toBe(2027);
    store.addEntry('2026-12-30', 8, 'Old');
    store.setOverride('2026-12-31', 7);
    expect(store.eoyBalance()).toBe(154);
    store.year.set(2027);
    store.addEntry('2026-12-31', 3, 'New');
    expect(store.view().startBal).toBe(154);
    expect(store.totalPlanned()).toBe('3.00');
    expect(store.windows()[0].items.length).toBe(1);
    expect(store.eoyBalance()).toBe(271);
    store.year.set(2026);
    expect(store.totalPlanned()).toBe('8.00');
    expect(store.eoyBalance()).toBe(154);
    store.addEntry('2026-11-10', 4, '');
    store.year.set(2027);
    expect(store.view().startBal).toBe(150);
    expect(store.eoyBalance()).toBe(267);
  });

  it('retains legacy dates, changes to future rates and all entries on reload', () => {
    const old = {...store.st(),entries:[{date:'2025-09-01',hours:6,note:'Previous'}]};
    store.loadFromParsed(old);
    expect(store.eoyBalance()).toBe(154);
    store.year.set(2027);
    store.setHoursPerPeriod(6);
    store.addEntry('2027-04-01',8,'Trip');
    const next = new PtoStore();
    next.loadFromParsed(JSON.parse(store.serialize()));
    next.year.set(2026);
    expect(next.eoyBalance()).toBe(154);
    next.year.set(2027);
    expect(next.eoyBalance()).toBe(290);
    next.year.set(2028);
    expect(next.view().startBal).toBe(290);
    next.year.set(2025);
    next.deleteEntry(next.entriesSorted()[0].id);
    expect(next.eoyBalance()).toBe(40);
  });

  it('applies the Jan 1 cap once, after Dec 31 leave', () => {
    store.year.set(2027);
    store.setCarryCap(100);
    store.addEntry('2026-12-31',8,'');
    expect(store.eoyBalance()).toBe(220);
    store.setCarryCap(null);
    expect(store.eoyBalance()).toBe(272);
  });

  it('keeps biweekly paydays aligned and supports leap years and negative balances', () => {
    store.setPeriod('biweekly');
    store.year.set(2027);
    expect(store.windows()[0].accrualDate).toBe('2027-01-14');
    store.setMode('perYear');
    store.setHoursPerYear(120);
    store.addEntry('2027-09-01',500,'');
    const closing = store.eoyBalance();
    expect(closing).toBeLessThan(0);
    store.year.set(2028);
    expect(store.view().startBal).toBeCloseTo(closing);
    expect(store.eoyBalance()).toBeCloseTo(closing+120);
  });

  it('shows the balance after each entry, including same-day accruals and edits', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    store.setOverride('2026-01-15', 7);
    store.addEntry('2026-01-15', 4, 'Morning');
    store.addEntry('2026-01-14', 8, 'Earlier');
    store.addEntry('2026-01-15', 2, 'Afternoon');
    const values = () => store.entriesWithBalances().map(r => r.remaining);
    expect(store.entriesWithBalances().map(r => r.entry.note))
      .toEqual(['Earlier', 'Morning', 'Afternoon']);
    expect(values()).toEqual([32, 35, 33]);
    const earlier = store.entriesWithBalances()[0].entry;
    store.updateEntry({...earlier, hours: 45});
    expect(values()).toEqual([-5, -2, -4]);
    store.deleteEntry(earlier.id);
    expect(values()).toEqual([43, 41]);
    expect(store.serialize()).not.toContain('remaining');
  });

  it('applies the cap between entries and excludes later accruals', () => {
    store.year.set(2027);
    store.setCarryCap(100);
    store.addEntry('2026-12-31', 8, '');
    store.addEntry('2027-01-01', 3, '');
    expect(store.entriesWithBalances().map(r => r.remaining)).toEqual([152, 97]);
  });

  it('warns before a second day entry and preserves the plan on cancel', () => {
    const prompt = spyOn(window, 'confirm').and.returnValues(false, true);
    const day = '2026-12-21';
    store.addEntry(day, 8, 'Trip');
    expect(prompt).not.toHaveBeenCalled();
    const saved = store.serialize();
    const tick = store.changed();
    expect(store.addEntry(day, 8, '')).toBeFalse();
    expect(prompt.calls.first().args[0]).toContain('16.00 hours');
    expect(store.serialize()).toBe(saved);
    expect(store.changed()).toBe(tick);
    expect(store.addEntry(day, 2, 'Extra')).toBeTrue();
    expect(store.totalPlanned()).toBe('10.00');
    store.updateEntry({...store.entriesSorted()[0], note: 'Edited'});
    expect(prompt).toHaveBeenCalledTimes(2);
  });

  it('confirms moving an existing entry onto an occupied date', () => {
    const prompt = spyOn(window, 'confirm').and.returnValues(false, true);
    store.addEntry('2026-12-21', 4, '');
    store.addEntry('2026-12-22', 2, '');
    const moved = {...store.entriesSorted()[1], date: '2026-12-21'};
    expect(store.updateEntry(moved)).toBeFalse();
    expect(store.entriesSorted()[1].date).toBe('2026-12-22');
    expect(store.updateEntry(moved)).toBeTrue();
    expect(prompt).toHaveBeenCalledTimes(2);
  });
});
