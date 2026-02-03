import { bootstrapApplication } from '@angular/platform-browser';
import { Amplify } from 'aws-amplify';
import { AUTH_CONFIG } from './app/config/auth.config';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// ── Amplify bootstrap ─────────────────────────────────────────
// Registers the Cognito User Pool so that Amplify Auth helpers
// (e.g. token refresh via fetchAuthSession) can locate it.
// The OAuth PKCE sign-in and initial token exchange are handled
// by AuthService with raw fetch calls for full control over
// sessionStorage-only persistence.
Amplify.configure({
  Auth: {
    Cognito: {
      userPoolId: AUTH_CONFIG.userPoolId,
      userPoolClientId: AUTH_CONFIG.userPoolClientId,
    },
  },
});

// ── Angular bootstrap ─────────────────────────────────────────
bootstrapApplication(App, appConfig).catch(console.error);
