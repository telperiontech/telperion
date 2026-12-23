import { Routes } from '@angular/router';

import { authGuard } from './core/auth';
import { HistoryPage } from './history/history-page';
import { Login } from './login/login';
import { NowPage } from './now/now-page';
import { UsePage } from './use/use-page';

export const routes: Routes = [
  { path: 'login', component: Login, title: 'Log in · Switchyard' },
  { path: '', component: NowPage, canActivate: [authGuard], title: 'Switchyard' },
  { path: 'history', component: HistoryPage, canActivate: [authGuard], title: 'History · Switchyard' },
  { path: 'use', component: UsePage, canActivate: [authGuard], title: 'Use · Switchyard' },
  { path: '**', redirectTo: '' },
];
