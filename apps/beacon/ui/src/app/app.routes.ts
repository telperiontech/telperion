import { Routes } from '@angular/router';
import { Drafts } from '@telperion/ng-pack/draft';

import { authGuard } from './core/auth';
import { Login } from './login/login';
import { Overview } from './overview/overview';

export const routes: Routes = [
  { path: 'login', component: Login, title: 'Log in · Telperion Beacon' },
  { path: '', component: Overview, canActivate: [authGuard], title: 'Telperion Beacon' },
  {
    path: 'packages/:name',
    canActivate: [authGuard],
    loadComponent: () => import('./package/package-page').then(m => m.PackagePage),
    title: 'Package · Beacon',
  },
  {
    path: 'packages/:name/changelog',
    canActivate: [authGuard],
    loadComponent: () => import('./package/changelog-page').then(m => m.ChangelogPage),
    title: 'Changelog · Beacon',
  },
  {
    path: 'plans',
    canActivate: [authGuard],
    loadComponent: () => import('./plans/plans-page').then(m => m.PlansPage),
    title: 'Plans · Beacon',
  },
  {
    path: 'plans/new',
    ...Drafts.guard('recipe', 'run'),
    canActivate: [authGuard],
    loadComponent: () => import('./plans/plan-builder').then(m => m.PlanBuilder),
    title: 'New plan · Beacon',
  },
  {
    path: 'runs',
    canActivate: [authGuard],
    loadComponent: () => import('./runs/runs-page').then(m => m.RunsPage),
    title: 'Runs · Beacon',
  },
  {
    path: 'runs/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./runs/run-page').then(m => m.RunPage),
    title: 'Run · Beacon',
  },
  {
    path: 'status',
    canActivate: [authGuard],
    loadComponent: () => import('./status/status-page').then(m => m.StatusPage),
    title: 'Polling · Beacon',
  },
  {
    path: 'audit',
    canActivate: [authGuard],
    loadComponent: () => import('./audit/audit-page').then(m => m.AuditPage),
    title: 'Audit · Beacon',
  },
  {
    path: 'config',
    canActivate: [authGuard],
    loadComponent: () => import('./config/config-page').then(m => m.ConfigPage),
    title: 'Config · Beacon',
  },
  {
    path: 'tokens',
    canActivate: [authGuard],
    loadComponent: () => import('./tokens/tokens-page').then(m => m.TokensPage),
    title: 'API tokens · Beacon',
  },
  { path: '**', redirectTo: '' },
];
