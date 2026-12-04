/**
 * Cloudflare Turnstile, server side (managed mode).
 *
 * The browser gets a short-lived token from the widget and sends it with the
 * sign-in body. Only this service talks to Cloudflare: the secret key never
 * reaches the bundle, and the token is checked exactly once, before the
 * password is looked at.
 *
 * Unset keys mean "no human check": a deployment that has not configured
 * Turnstile keeps signing in exactly as before.
 */
import { config } from '../../../core/config';
import { logger } from '../../../common/shared/services';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Every token the sign-in widget is allowed to produce carries this action. */
const EXPECTED_ACTION = 'signin';

/** Cloudflare is a network hop; never let a slow one hold a login open. */
const VERIFY_TIMEOUT_MS = 5_000;

type SiteVerifyBody = {
  success?: boolean;
  action?: string;
  'error-codes'?: string[];
};

export type TurnstileCheck =
  /** No Turnstile configured, or a valid token. */
  | { ok: true }
  /**
   * `invalid`: the token is missing, expired, already used or forged.
   * `unavailable`: Cloudflare could not answer, so nobody can be verified
   * right now. The two get different messages on the sign-in screen.
   */
  | { ok: false; reason: 'invalid' | 'unavailable' };

class TurnstileService {
  static get enabled(): boolean {
    return config.turnstile.enabled;
  }

  /** The public site key the sign-in screen renders, or `null` when off. */
  static get siteKey(): string | null {
    return config.turnstile.siteKey ?? null;
  }

  /**
   * Check one widget token. Never throws: the caller decides what a failed
   * check means, and this service's answer is part of a normal sign-in.
   */
  static async verify(
    token: string | undefined,
    ip: string,
  ): Promise<TurnstileCheck> {
    const secret = config.turnstile.secretKey;
    // Off, or misconfigured (the config loader requires both halves together).
    if (!secret) return { ok: true };
    if (!token) return { ok: false, reason: 'invalid' };

    let response: Response;
    try {
      response = await fetch(VERIFY_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          secret,
          response: token,
          // Helps Cloudflare judge the request; not used as a trust boundary.
          remoteip: ip || undefined,
        }),
        signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
      });
    } catch (error) {
      logger.warn(
        `Turnstile could not be reached: ${(error as Error).message}`,
      );
      return { ok: false, reason: 'unavailable' };
    }

    if (!response.ok) {
      logger.warn(`Turnstile answered HTTP ${response.status}.`);
      return { ok: false, reason: 'unavailable' };
    }

    let body: SiteVerifyBody;
    try {
      body = (await response.json()) as SiteVerifyBody;
    } catch {
      logger.warn('Turnstile answered with something that is not JSON.');
      return { ok: false, reason: 'unavailable' };
    }

    if (body.success !== true) {
      logger.warn(
        `Turnstile rejected a token: ${(body['error-codes'] ?? []).join(', ') || 'no error code'}`,
      );
      return { ok: false, reason: 'invalid' };
    }

    // The widget is rendered with `action: "signin"`. A token for anything else
    // must not open a session, even though the site key is public.
    if (body.action !== undefined && body.action !== EXPECTED_ACTION) {
      logger.warn(`Turnstile token had action "${body.action}".`);
      return { ok: false, reason: 'invalid' };
    }

    return { ok: true };
  }
}

export default TurnstileService;
