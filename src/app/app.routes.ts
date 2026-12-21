import { openPlan } from './pto-planner/plan-session.service';
import { Routes } from '@angular/router';
import { PtoPlannerComponent } from './pto-planner/pto-planner.component';
import { LoginComponent } from './auth/login/login.component';
import { authGuard } from './auth/auth.guard';
import { EntriesListComponent } from './pto-planner/components/entries-list/entries-list.component';

export const routes: Routes = [
  { path: '', redirectTo: 'planner', pathMatch: 'full' },
  { path: 'login', title: 'Sign in | Frostbeam', component: LoginComponent },
  { path: 'planner', title: 'Personal PTO planner | Frostbeam', component: PtoPlannerComponent, canActivate: [authGuard], resolve: { ready: openPlan } },
  { path: 'entries', title: 'All PTO entries | Frostbeam', component: EntriesListComponent, canActivate: [authGuard], resolve: { ready: openPlan } },
];
