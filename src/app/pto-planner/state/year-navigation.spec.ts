import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../auth/auth.service';
import { PtoPlannerComponent } from '../pto-planner.component';
import { EntriesListComponent } from '../components/entries-list/entries-list.component';
import { PtoDataService } from '../pto-data.service';
import { openPlan, PlanSession } from '../plan-session.service';
import { State } from '../pto.types';

describe('Planning across years', () => {
  it('selects a year, adds leave, returns to the planner immediately and reloads', async () => {
    const y = new Date().getFullYear();
    let data: Partial<State> = { startDate:y+'-01-01', startBal:40, mode:'perPeriod',
      period:'semiMonthly', hoursPerPeriod:5, entries:[] };
    const backend = {
      uid: async () => 'sample',
      load: jasmine.createSpy('load').and.callFake(async () => structuredClone(data)),
      save: async (plan: State) => { data = structuredClone(plan); }
    };
    TestBed.configureTestingModule({providers:[
      provideRouter([
        {path:'planner', component:PtoPlannerComponent, resolve:{ready:openPlan}},
        {path:'entries', component:EntriesListComponent, resolve:{ready:openPlan}}
      ]),
      {provide:AuthService,useValue:{user:()=>({id:'sample'})}},
      {provide:PtoDataService,useValue:backend}
    ]});
    const harness = await RouterTestingHarness.create();
    const planner = await harness.navigateByUrl('/planner',PtoPlannerComponent);
    await harness.fixture.whenStable();
    const menu = harness.routeNativeElement!.querySelector<HTMLSelectElement>('#pto-year')!;
    menu.selectedIndex = 1;
    menu.dispatchEvent(new Event('change'));
    harness.detectChanges();
    expect(planner.store.year()).toBe(y+1);
    expect(planner.store.view().startBal).toBe(160);
    const list = await harness.navigateByUrl('/entries',EntriesListComponent);
    expect(list.store.year()).toBe(y+1);
    list.newDate.set((y+1)+'-01-10');
    list.newNote.set('Test trip');
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.add-fields button')!.click();
    const back = await harness.navigateByUrl('/planner',PtoPlannerComponent);
    expect(back.store.totalPlanned()).toBe('8.00');
    expect(backend.load).toHaveBeenCalledTimes(1);
    const session = TestBed.inject(PlanSession);
    await session.save();
    session.reset();
    await session.open();
    back.store.year.set(y+1);
    expect(back.store.entriesSorted()[0].note).toBe('Test trip');
    back.store.year.set(y);
    expect(back.store.totalPlanned()).toBe('0.00');
    expect(back.store.eoyBalance()).toBe(160);
  });
});
