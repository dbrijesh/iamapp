/**
 * ──────────────────────────────────────────────────────────────
 *  AWS Cognito + Azure IDP – configuration
 *
 *  Fill in the values from the AWS Management Console:
 *    Cognito  ▸  User Pools  ▸  <your pool>  ▸  App client settings
 *
 *  IMPORTANT  –  the redirectSignIn / redirectSignOut URLs here
 *  must exactly match the Callback / Sign-out URLs that are
 *  registered on the App Client in the Console.
 * ──────────────────────────────────────────────────────────────
 */
export const AUTH_CONFIG = {
  /** User Pool ID  –  e.g. us-east-1_AbCdEfGh */
  userPoolId: 'YOUR_USER_POOL_ID',

  /** App Client ID  –  the long alphanumeric ID */
  userPoolClientId: 'YOUR_USER_POOL_CLIENT_ID',

  /** AWS region where the User Pool lives  –  e.g. us-east-1 */
  region: 'YOUR_REGION',

  /**
   * Cognito OAuth domain.
   * Example  –  myapp.auth.us-east-1.amazoncognito.com
   * Do NOT include "https://" or a trailing slash.
   */
  oauthDomain: 'YOUR_OAUTH_DOMAIN',

  /**
   * OAuth 2.0 scopes enabled on the App Client.
   * At minimum "openid" is required; add "email" / "profile" as needed.
   */
  scopes: ['openid', 'email', 'profile'],

  /**
   * Callback URL registered under
   *   App Client  ▸  Hosted-UI  ▸  Allowed Callback URLs
   *
   * Local dev  –  http://localhost:4200/callback
   * Production –  https://your-domain.com/callback
   */
  redirectSignIn: 'http://localhost:4200/callback',

  /**
   * Sign-out URL registered under
   *   App Client  ▸  Hosted-UI  ▸  Allowed Sign-out URLs
   *
   * The browser lands here after Cognito destroys the hosted-UI session.
   */
  redirectSignOut: 'http://localhost:4200',
} as const;
