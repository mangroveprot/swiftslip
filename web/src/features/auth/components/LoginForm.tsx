import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { signIn } from "@/api/auth.functions";
import { BrandLockup } from "@/components/common/BrandLockup";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Checkbox } from "@/components/ui/checkbox";
import { SESSION } from "@/config/app";
import { resetOnboardingSession } from "@/features/profile/onboarding";
import { profileQueryOptions } from "@/features/profile/queries";
import { sessionQueryOptions, signInConfigQueryOptions } from "../queries";
import { TurnstilePlaceholder, TurnstileWidget } from "./TurnstileWidget";

/** Shared input shell: flat, hairline border, roomy touch target. */
const INPUT =
  "w-full rounded-lg border bg-field px-3.5 py-2.5 text-[0.9375rem] text-foreground outline-none " +
  "transition placeholder:text-foreground/35 disabled:cursor-not-allowed disabled:opacity-60";
const INPUT_OK =
  "border-input hover:border-foreground/25 focus:border-ring focus:ring-1 focus:ring-ring/25";
const INPUT_BAD =
  "border-destructive/70 focus:border-destructive focus:ring-1 focus:ring-destructive/25";

export function LoginForm() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const idRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [idNumber, setIdNumber] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  /** "Keep me signed in": 30 days instead of 12 hours. On unless unticked. */
  const [remember, setRemember] = useState(true);
  const [capsLock, setCapsLock] = useState(false);
  /** Per-field messages from our own empty-field checks. */
  const [fieldErrors, setFieldErrors] = useState<{ idNumber?: string; password?: string }>({});
  /** Form-level message: bad credentials or a server/session failure. */
  const [formError, setFormError] = useState("");
  /** True when the pair was rejected, marks both fields invalid. */
  const [rejected, setRejected] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Cloudflare Turnstile token, or null until the human check passes. */
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  /** Bumped to throw the used/failed widget away and start a fresh check. */
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const signInConfig = useQuery(signInConfigQueryOptions());
  const turnstileSiteKey = signInConfig.data?.turnstileSiteKey ?? null;
  const captchaRequired = Boolean(turnstileSiteKey);

  function resetErrors() {
    setFieldErrors({});
    setFormError("");
    setRejected(false);
  }

  /** A token is single-use: after a failed sign-in, check again. */
  function resetCaptcha() {
    setCaptchaToken(null);
    setCaptchaResetKey((key) => key + 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;

    // Client-side validation first, so an empty field never costs a round trip.
    const next: { idNumber?: string; password?: string } = {};
    if (!idNumber.trim()) next.idNumber = "Enter your ID number.";
    if (!password) next.password = "Enter your password.";
    if (next.idNumber || next.password) {
      setFieldErrors(next);
      setFormError("");
      setRejected(false);
      (next.idNumber ? idRef : passwordRef).current?.focus();
      return;
    }

    // The submit button is disabled until the check passes, but Enter in a
    // field can still submit the form in some browsers.
    if (captchaRequired && !captchaToken) return;

    setBusy(true);
    resetErrors();
    try {
      const result = await signIn({
        data: {
          idNumber: idNumber.trim(),
          password,
          rememberMe: remember,
          turnstileToken: captchaToken ?? undefined,
        },
      });
      if (!result.ok) {
        setBusy(false);
        setRejected(true);
        // The token was consumed by the rejected attempt: start a fresh one.
        resetCaptcha();
        // Deliberately vague, never reveal which half was wrong.
        setFormError("That ID number and password don't match an account.");
        return;
      }
      // Confirm the cookie actually stuck before leaving the page.
      const confirmed = await queryClient.fetchQuery({ ...sessionQueryOptions(), staleTime: 0 });
      if (!confirmed) {
        setBusy(false);
        setFormError("Your session could not be started. Please try again.");
        return;
      }
      // This is a new sign-in, not a refresh of the old one: forget the
      // previous "welcome already seen" flag and any half-finished welcome
      // step, and drop the cached profile so a different account cannot be
      // judged by the last account's name / signature. `/choose` refetches it
      // before deciding whether to open the welcome.
      resetOnboardingSession();
      queryClient.removeQueries({ queryKey: profileQueryOptions().queryKey });
      // Everyone lands on the chooser: it auto-redirects when only one app is
      // granted (staff on SwiftSlip alone never see a picker) and shows the
      // choice only when there is actually more than one to pick from.
      await navigate({ to: "/choose" });
    } catch (err) {
      // Server-thrown messages (e.g. a pending migration) are worth showing.
      setBusy(false);
      // A CAPTCHA failure, a throttle or a server error all leave no usable
      // token behind; ask for a fresh check before the next attempt.
      resetCaptcha();
      setFormError(
        err instanceof Error && err.message ? err.message : "Sign-in failed. Please try again.",
      );
    }
  }

  function checkCapsLock(e: KeyboardEvent<HTMLInputElement>) {
    if (typeof e.getModifierState === "function") setCapsLock(e.getModifierState("CapsLock"));
  }

  const idInvalid = Boolean(fieldErrors.idNumber) || rejected;
  const passwordInvalid = Boolean(fieldErrors.password) || rejected;
  const describedBy = (fieldErrorId: string, hasFieldError: boolean) =>
    [hasFieldError ? fieldErrorId : null, rejected ? "signin-error" : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <main className="relative flex min-h-dvh items-center justify-center px-4 py-10 sm:px-6">
      {/* The login page sits outside the app shell, so it needs its own copy of
          the same theme switch the sidebar and the chooser header carry. Adding
          it is also what makes the page *follow* the choice: mounting it mounts
          `useTheme`, which repaints from the saved preference and stays
          subscribed to the OS while on "system", before, only the one-shot
          pre-paint script in index.html ever ran here. */}
      <ThemeToggle className="absolute top-4 right-4 sm:top-6 sm:right-6" />

      <div className="w-full max-w-[25rem] rounded-xl border border-border/80 bg-card p-7 sm:p-9">
        <BrandLockup wordAs="h1" />
        <p className="mt-4 text-sm leading-relaxed text-foreground/70">
          Sign in with your ID number and password.
        </p>

        <form onSubmit={submit} noValidate className="mt-7 space-y-5">
          {formError ? (
            <p
              id="signin-error"
              role="alert"
              className="flex items-start gap-2 mb-5 text-sm font-medium text-destructive"
            >
              <AlertCircle className="mt-[2px] size-4 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </p>
          ) : null}
          <div>
            <label
              htmlFor="id-number"
              className={`block text-[0.8125rem] font-medium ${idInvalid ? "text-destructive" : "text-foreground/80"}`}
            >
              ID number
            </label>
            <input
              id="id-number"
              ref={idRef}
              type="text"
              inputMode="text"
              autoComplete="username"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              autoFocus
              disabled={busy}
              value={idNumber}
              onChange={(e) => {
                setIdNumber(e.target.value);
                if (fieldErrors.idNumber || rejected) resetErrors();
              }}
              aria-invalid={idInvalid}
              aria-describedby={describedBy("id-number-error", Boolean(fieldErrors.idNumber))}
              placeholder="2026-XXX"
              className={`mt-2 font-mono tabular-nums ${INPUT} ${idInvalid ? INPUT_BAD : INPUT_OK}`}
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label
                htmlFor="password"
                className={`text-[0.8125rem] font-medium ${passwordInvalid ? "text-destructive" : "text-foreground/80"}`}
              >
                Password
              </label>
              {capsLock ? (
                <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
                  Caps Lock is on
                </span>
              ) : null}
            </div>
            <div className="relative mt-2">
              <input
                id="password"
                ref={passwordRef}
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                enterKeyHint="go"
                disabled={busy}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password || rejected) resetErrors();
                }}
                onKeyUp={checkCapsLock}
                onKeyDown={checkCapsLock}
                onBlur={() => setCapsLock(false)}
                aria-invalid={passwordInvalid}
                aria-describedby={describedBy("password-error", Boolean(fieldErrors.password))}
                placeholder="••••••••"
                className={`${INPUT} pr-12 ${passwordInvalid ? INPUT_BAD : INPUT_OK}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                aria-controls="password"
                title={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-lg text-foreground/45 transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:outline-none"
              >
                {showPassword ? (
                  <EyeOff className="size-[18px]" aria-hidden="true" />
                ) : (
                  <Eye className="size-[18px]" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Checkbox
              id="remember-me"
              checked={remember}
              disabled={busy}
              onCheckedChange={(value) => setRemember(value === true)}
            />
            <label
              htmlFor="remember-me"
              className="cursor-pointer text-[0.8125rem] font-medium text-foreground/80"
            >
              Remember me
            </label>
          </div>

          {turnstileSiteKey ? (
            <TurnstileWidget
              siteKey={turnstileSiteKey}
              resetKey={captchaResetKey}
              onToken={setCaptchaToken}
            />
          ) : signInConfig.isPending ? (
            <TurnstilePlaceholder />
          ) : signInConfig.isError ? (
            <TurnstilePlaceholder failed onRetry={() => void signInConfig.refetch()} />
          ) : null}

          <div className="space-y-2">
            <button
              type="submit"
              disabled={busy || (captchaRequired && !captchaToken)}
              aria-busy={busy}
              className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:-translate-y-px hover:bg-primary/90 focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none active:translate-y-0 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
            >
              {busy ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </button>
            {captchaRequired && !captchaToken ? (
              <p className="text-center text-xs text-foreground/60" role="status">
                Verify you are human to sign in.
              </p>
            ) : null}
          </div>
        </form>

        <p className="mt-7 border-t border-border pt-5 text-center text-xs leading-relaxed text-foreground/60">
          Forgot your password? Contact your administrator.
        </p>
      </div>
    </main>
  );
}
