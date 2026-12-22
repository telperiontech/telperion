import { Routes } from '@angular/router';

import { authGuard } from './core/auth';
import { Login } from './login/login';
import { NowPage } from './now/now-page';

export const routes: Routes = [
  { path: 'login', component: Login, title: 'Log in · Switchyard' },
  { path: '', component: NowPage, canActivate: [authGuard], title: 'Switchyard' },
  { path: '**', redirectTo: '' },
];
