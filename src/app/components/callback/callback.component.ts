import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-callback',
  standalone: true,
  templateUrl: './callback.component.html',
  styleUrls: ['./callback.component.scss'],
})
export class CallbackComponent implements OnInit {
  /** While `true` the spinner is shown; flipped to `false` only on error. */
  loading = true;

  /** Non-empty when the token exchange (or Cognito itself) reported an error. */
  error = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly auth: AuthService,
  ) {}

  async ngOnInit(): Promise<void> {
    const params = this.route.snapshot.queryParams;

    // Cognito returns error + error_description instead of a code
    // when the upstream IDP denies access.
    if (params['error']) {
      this.error = (params['error_description'] as string) ?? (params['error'] as string);
      this.loading = false;
      return;
    }

    const code = params['code'] as string | undefined;
    if (!code) {
      // Nothing useful in the URL – go back to login.
      void this.router.navigate(['/login']);
      return;
    }

    try {
      await this.auth.exchangeCode(code);
      void this.router.navigate(['/welcome']);
    } catch (e: unknown) {
      this.error = (e as Error).message;
      this.loading = false;
    }
  }

  /** Navigates back to the login page for a fresh attempt. */
  retry(): void {
    void this.router.navigate(['/login']);
  }
}
