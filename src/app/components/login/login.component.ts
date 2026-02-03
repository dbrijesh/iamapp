import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
})
export class LoginComponent implements OnInit {
  /** Disables the button and shows a spinner while navigating. */
  loading = false;

  constructor(
    private readonly auth: AuthService,
    private readonly router: Router,
  ) {}

  async ngOnInit(): Promise<void> {
    // Already have a valid token set in this tab? Skip straight to welcome.
    if (this.auth.isAuthenticated()) {
      void this.router.navigate(['/welcome']);
      return;
    }

    // Did we just return from the Cognito /logout bounce?
    // If so, consumePendingAndRedirect() will kick off the OAuth redirect.
    this.loading = true;
    const handled = await this.auth.consumePendingAndRedirect();
    if (!handled) this.loading = false;
    // handled === true  →  page is navigating to Cognito; nothing else to do.
  }

  /**
   * Button handler.  Starts the logout  →  OAuth round-trip that
   * guarantees the Azure login screen is shown.
   */
  signIn(): void {
    this.loading = true;
    this.auth.initiateLogin(); // full-page navigation – never returns
  }
}
