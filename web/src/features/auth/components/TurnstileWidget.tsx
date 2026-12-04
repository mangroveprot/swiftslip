/**
 * Cloudflare Turnstile, browser side (managed mode).
 *
 * The widget is rendered explicitly once Cloudflare's api.js has loaded, so
 * the login screen controls where it sits and when it is thrown away. Managed
 * mode is chosen on the Cloudflare dashboard: most visits only see "Verifying…"
 * then "Success!", and a suspicious one gets the checkbox.
 *
 * The token is handed to the form, which sends it with the sign-in body. A
 * failed sign-in consumes the token, so the form bumps `resetKey` to start a
 * fresh check.
 */
import { AlertCircle, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useTheme } from "@/lib/use-theme";
import { cn } from "@/lib/utils";

/** Cloudflare's page-level API (https://developers.cloudflare.com/turnstile/). */
type TurnstileOptions = {
  sitekey: string;
  action?: string;
  theme?: "light" | "dark" | "auto";
  appearance?: "always" | "execute" | "interaction-only";
  size?: "normal" | "compact" | "flexible";
  language?: string;
  retry?: "auto" | "never";
  "refresh-expired"?: "auto" | "manual" | "never";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: (code: string) => boolean | void;
};

type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileOptions) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_ID = "cf-turnstile";
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** The widget is 300 px wide at its smallest; below that it is scaled down. */
const NATURAL_WIDTH = 300;
const NATURAL_HEIGHT = 65;

let scriptPromise: Promise<void> | null = null;

/** Load Cloudflare's api.js once for the whole page. */
function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    const script = existing ?? document.createElement("script");

    script.addEventListener("load", () => {
      if (window.turnstile) resolve();
      else reject(new Error("Turnstile loaded without its API."));
    });
    script.addEventListener("error", () => {
      reject(new Error("Turnstile could not be loaded."));
    });

    if (!existing) {
      script.id = SCRIPT_ID;
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }).catch((error: unknown) => {
    // A blocked or offline script may work on the next try; do not cache the
    // failure (or the failed tag) for the rest of the session.
    document.getElementById(SCRIPT_ID)?.remove();
    scriptPromise = null;
    throw error;
  });

  return scriptPromise;
}

/**
 * The bordered row that occupies the widget's place while it loads (or when
 * it could not load at all), so the Sign In button never jumps.
 */
export function TurnstilePlaceholder({
  failed = false,
  onRetry,
  className,
}: {
  failed?: boolean;
  onRetry?: (() => void) | undefined;
  className?: string;
}) {
  return (
    <div
      role={failed ? "alert" : "status"}
      className={cn(
        "flex min-h-[65px] w-full items-center justify-center gap-2.5 rounded-lg border border-input bg-field px-4 text-sm text-foreground/70",
        className,
      )}
    >
      {failed ? (
        <AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
      ) : (
        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
      )}
      <span>{failed ? "Could not load the human check." : "Checking your browser…"}</span>
      {failed && onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-md px-2 py-1 text-sm font-medium text-foreground underline-offset-4 transition hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function TurnstileWidget({
  siteKey,
  resetKey,
  onToken,
  className,
}: {
  siteKey: string;
  /** Bump to remove the current widget and start a fresh check. */
  resetKey: number;
  /** The token, or `null` while pending, expired, failed or reset. */
  onToken: (token: string | null) => void;
  className?: string;
}) {
  const { resolved } = useTheme();
  const outerRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  /** Local retry counter for a failed api.js load. */
  const [attempt, setAttempt] = useState(0);

  // Keep the latest callback without re-rendering the widget when the parent
  // re-creates its handler.
  const tokenRef = useRef(onToken);
  useEffect(() => {
    tokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    setPhase("loading");
    const target = targetRef.current;
    let cancelled = false;
    let widgetId: string | undefined;
    let observer: ResizeObserver | undefined;

    /**
     * Cloudflare's smallest widget is 300 px wide, which is wider than the
     * sign-in card on a small phone. Scale the whole widget down instead of
     * letting it spill out of the card; on normal widths it stays untouched.
     */
    function fit() {
      const outer = outerRef.current;
      const scale = scaleRef.current;
      if (!outer || !scale) return;
      const width = outer.clientWidth;
      if (width > 0 && width < NATURAL_WIDTH) {
        const factor = width / NATURAL_WIDTH;
        scale.style.transformOrigin = "top left";
        scale.style.transform = `scale(${factor})`;
        outer.style.height = `${Math.ceil(NATURAL_HEIGHT * factor)}px`;
        outer.style.overflow = "hidden";
      } else {
        scale.style.transform = "";
        outer.style.height = "";
        outer.style.overflow = "";
      }
    }

    void loadTurnstile()
      .then(() => {
        if (cancelled || !target || !window.turnstile) return;
        widgetId = window.turnstile.render(target, {
          sitekey: siteKey,
          action: "signin",
          theme: resolved,
          appearance: "always",
          size: "flexible",
          language: "en",
          retry: "auto",
          "refresh-expired": "auto",
          callback: (token) => tokenRef.current(token),
          "expired-callback": () => tokenRef.current(null),
          "error-callback": () => {
            // The widget itself shows "Could not verify" and a retry action;
            // the form just must not submit the token it no longer has.
            tokenRef.current(null);
          },
        });
        if (cancelled) return;
        setPhase("ready");
        fit();
        if (typeof ResizeObserver !== "undefined" && outerRef.current) {
          observer = new ResizeObserver(fit);
          observer.observe(outerRef.current);
        }
      })
      .catch(() => {
        if (cancelled) return;
        tokenRef.current(null);
        setPhase("error");
      });

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (widgetId && window.turnstile) {
        try {
          window.turnstile.remove(widgetId);
        } catch {
          /* already gone */
        }
      }
      if (target) target.replaceChildren();
    };
  }, [siteKey, resolved, resetKey, attempt]);

  return (
    <div ref={outerRef} className={className}>
      <div ref={scaleRef} className="relative w-full">
        <div ref={targetRef} className="min-h-[65px] w-full" />
        {phase !== "ready" ? (
          <TurnstilePlaceholder
            failed={phase === "error"}
            onRetry={phase === "error" ? () => setAttempt((value) => value + 1) : undefined}
            className="absolute inset-0"
          />
        ) : null}
      </div>
    </div>
  );
}
