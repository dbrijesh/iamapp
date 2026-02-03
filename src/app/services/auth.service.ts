import { Injectable } from '@angular/core';
import { AUTH_CONFIG } from '../config/auth.config';

// ── sessionStorage keys  (prefixed to avoid collisions) ─────
const K_VERIFIER = 'cga_pkce_verifier';
const K_TOKENS = 'cga_tokens';
const K_USER = 'cga_user';
const K_PENDING = 'cga_pending_auth';

/**
 * End-to-end OAuth 2.0 PKCE sign-in flow against an AWS Cognito
 * User Pool that federates to Azure AD.
 *
 * Session persistence strategy
 *   – Every piece of state lives in **sessionStorage** only.
 *   – sessionStorage is scoped to the browser tab and is wiped
 *     when the tab (or the entire browser window) is closed.
 *   – This means closing the browser is an automatic sign-out;
 *     no explicit "on-close" handler is needed.
 *
 * Sign-in round-trip
 *   1  initiateLogin()          –  sets a "pending" flag, then
 *                                  redirects to the Cognito /logout
 *                                  endpoint so that any left-over
 *                                  hosted-UI session cookie is destroyed.
 *   2  consumePendingAndRedirect()
 *                               –  on the next page-load it reads back
 *                                  the flag, generates PKCE tokens and
 *                                  redirects to Cognito /login.
 *   3  exchangeCode(code)       –  called by the /callback route;
 *                                  POSTs the auth code + verifier to
 *                                  /oauth2/token and persists the result.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  // ── PKCE helpers ────────────────────────────────────────────

  /** 86-char base64url random string  (RFC 7636 §4.1) */
  private generateVerifier(): string {
    const buf = new Uint8Array(64);
    crypto.getRandomValues(buf);
    return btoa(String.fromCharCode(...buf)).replace(/[^A-Za-z0-9]/g, '').slice(0, 86);
  }

  /** BASE64URL( SHA-256( verifier ) )  →  code_challenge */
  private async deriveChallenge(verifier: string): Promise<string> {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return btoa(String.fromCharCode(...new Uint8Array(hash)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  // ── Sign-in flow (steps 1 & 2) ─────────────────────────────

  /**
   * Step 1 – entry point triggered by the "Sign In" button.
   *
   * Sets a session flag, then navigates to the Cognito /logout
   * endpoint so that any stale hosted-UI session cookie is cleared
   * before the Azure login page is shown.
   */
  initiateLogin(): void {
    sessionStorage.setItem(K_PENDING, 'true');

    const { oauthDomain, userPoolClientId, redirectSignOut } = AUTH_CONFIG;
    window.location.href =
      `https://${oauthDomain}/logout` +
      `?client_id=${userPoolClientId}` +
      `&logout_uri=${encodeURIComponent(redirectSignOut)}`;
  }

  /**
   * Step 2 – called on every login-page load.
   *
   * If the pending flag is present (we just bounced back from /logout)
   * it generates the PKCE verifier + challenge, stores the verifier
   * in sessionStorage, and redirects to the Cognito /login endpoint.
   *
   * Returns `true` when the flag was consumed (the page is about to
   * navigate away – the caller should stop rendering).
   */
  async consumePendingAndRedirect(): Promise<boolean> {
    if (sessionStorage.getItem(K_PENDING) !== 'true') return false;
    sessionStorage.removeItem(K_PENDING);

    await this.redirectToOAuth();
    return true; // page navigating – caller should bail
  }

  /**
   * Builds the Cognito /login URL with PKCE parameters and
   * performs a full-page navigation.  Never returns to the caller.
   */
  private async redirectToOAuth(): Promise<void> {
    const verifier = this.generateVerifier();
    sessionStorage.setItem(K_VERIFIER, verifier);

    const challenge = await this.deriveChallenge(verifier);
    const { oauthDomain, userPoolClientId, scopes, redirectSignIn } = AUTH_CONFIG;

    const params = new URLSearchParams({
      client_id: userPoolClientId,
      response_type: 'code',
      scope: scopes.join(' '),
      redirect_uri: redirectSignIn,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });

    window.location.href = `https://${oauthDomain}/login?${params}`;
  }

  // ── Token exchange (step 3 – callback) ──────────────────────

  /**
   * POSTs the authorization code and PKCE verifier to Cognito's
   * /oauth2/token endpoint.  On success it stores the raw token
   * bundle **and** the decoded ID-token claims in sessionStorage.
   *
   * @throws if the HTTP request fails or the verifier is missing.
   */
  async exchangeCode(code: string): Promise<void> {
    const verifier = sessionStorage.getItem(K_VERIFIER);
    if (!verifier) throw new Error('PKCE code-verifier not found in session.');

    const { oauthDomain, userPoolClientId, redirectSignIn } = AUTH_CONFIG;

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: userPoolClientId,
      redirect_uri: redirectSignIn,
      code_verifier: verifier,
    });

    const res = await fetch(`https://${oauthDomain}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    if (!res.ok) throw new Error(`Token exchange failed (${res.status}): ${await res.text()}`);

    const tokens: Record<string, unknown> = await res.json();
    sessionStorage.setItem(K_TOKENS, JSON.stringify(tokens));
    sessionStorage.removeItem(K_VERIFIER);

    // Decode the ID token (payload only, no crypto verification –
    // the token was just issued by Cognito over TLS so this is safe
    // for display purposes).
    const claims = this.decodeJwt(tokens['id_token'] as string);
    sessionStorage.setItem(K_USER, JSON.stringify(claims));
  }

  // ── Session queries ─────────────────────────────────────────

  /** `true` when a token set exists in **this** tab's sessionStorage. */
  isAuthenticated(): boolean {
    return sessionStorage.getItem(K_TOKENS) !== null;
  }

  /** Decoded ID-token claims, or `null` when not signed in. */
  getUser(): Record<string, unknown> | null {
    const raw = sessionStorage.getItem(K_USER);
    return raw ? JSON.parse(raw) : null;
  }

  /** Raw token bundle (`access_token`, `id_token`, …), or `null`. */
  getTokens(): Record<string, unknown> | null {
    const raw = sessionStorage.getItem(K_TOKENS);
    return raw ? JSON.parse(raw) : null;
  }

  // ── Sign-out ────────────────────────────────────────────────

  /**
   * Wipes every key from sessionStorage and then navigates to
   * the Cognito /logout URL so that the hosted-UI session cookie
   * is also destroyed.  After the redirect the user lands on
   * `redirectSignOut` (the app root) with a clean state.
   */
  signOut(): void {
    sessionStorage.clear();

    const { oauthDomain, userPoolClientId, redirectSignOut } = AUTH_CONFIG;
    window.location.href =
      `https://${oauthDomain}/logout` +
      `?client_id=${userPoolClientId}` +
      `&logout_uri=${encodeURIComponent(redirectSignOut)}`;
  }

  // ── Utility ─────────────────────────────────────────────────

  /** Decodes the payload segment of a JWT (base64url → JSON). */
  private decodeJwt(token: string): Record<string, unknown> {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64));
  }
}
