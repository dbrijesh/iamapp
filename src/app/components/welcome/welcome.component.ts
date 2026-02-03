import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-welcome',
  standalone: true,
  templateUrl: './welcome.component.html',
  styleUrls: ['./welcome.component.scss'],
})
export class WelcomeComponent implements OnInit {
  /** Raw decoded ID-token claims. */
  user: Record<string, unknown> | null = null;

  /** Flattened list of human-readable claim cards. */
  claims: { label: string; value: string }[] = [];

  constructor(
    private readonly auth: AuthService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.user = this.auth.getUser();
    if (!this.user) {
      void this.router.navigate(['/login']);
      return;
    }
    this.buildClaims();
  }

  /** Best-effort display name derived from the token claims. */
  get displayName(): string {
    return (
      (this.user?.['name'] as string) ||
      (this.user?.['cognito:username'] as string) ||
      (this.user?.['preferred_username'] as string) ||
      (this.user?.['email'] as string) ||
      'User'
    );
  }

  /** 1-2 upper-case initials for the avatar circle. */
  get initials(): string {
    const parts = this.displayName.split(/[\s@.]+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase();
  }

  /** Wipes local state and redirects to Cognito /logout. */
  signOut(): void {
    this.auth.signOut();
  }

  // ── private ───────────────────────────────────────────────

  /**
   * Pulls a curated set of claims out of the decoded ID token and
   * formats timestamps into locale strings so the welcome page has
   * something meaningful to render.
   */
  private buildClaims(): void {
    const u = this.user!;

    const entries: [string, unknown][] = [
      ['Email', u['email']],
      ['Email Verified', u['email_verified'] !== undefined ? String(u['email_verified']) : undefined],
      ['User ID', u['sub']],
      ['Username', u['cognito:username'] ?? u['preferred_username']],
      ['Full Name', u['name']],
      [
        'Groups',
        Array.isArray(u['cognito:groups'])
          ? (u['cognito:groups'] as string[]).join(', ')
          : undefined,
      ],
      ['Auth Time', u['auth_time'] ? new Date(Number(u['auth_time']) * 1e3).toLocaleString() : undefined],
      ['Token Issued', u['iat'] ? new Date(Number(u['iat']) * 1e3).toLocaleString() : undefined],
      ['Token Expires', u['exp'] ? new Date(Number(u['exp']) * 1e3).toLocaleString() : undefined],
    ];

    this.claims = entries
      .filter(([, v]) => v != null && v !== '')
      .map(([label, value]) => ({ label: label as string, value: String(value) }));
  }
}
