import { queryOptions } from "@tanstack/react-query";

import { getSession, getSignInConfig } from "@/api/auth.functions";

export const sessionQueryOptions = () =>
  queryOptions({
    queryKey: ["session"],
    queryFn: () => getSession(),
    // Route guards re-check the session on navigation; within this window they reuse the cache.
    staleTime: 30_000,
    retry: false,
  });

/**
 * Public sign-in settings (today: the Turnstile site key). Not secret, but it
 * does change when the owner turns the human check on or off, so it is always
 * re-checked when the sign-in screen opens.
 */
export const signInConfigQueryOptions = () =>
  queryOptions({
    queryKey: ["auth", "sign-in-config"],
    queryFn: () => getSignInConfig(),
    staleTime: 0,
    retry: 1,
  });
