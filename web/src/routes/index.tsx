import { createFileRoute, redirect } from "@tanstack/react-router";

import { LoginForm } from "@/features/auth/components/LoginForm";
import { sessionQueryOptions, signInConfigQueryOptions } from "@/features/auth/queries";
import { seo, pageTitle } from "@/lib/seo";

export const Route = createFileRoute("/")({
  // Already signed in? Skip the login page, /choose takes it from there:
  // one granted app redirects straight in, several show the picker.
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.ensureQueryData({
      ...sessionQueryOptions(),
      revalidateIfStale: true,
    });
    if (session) {
      throw redirect({ to: "/choose" });
    }
    // The Turnstile widget needs the public site key before the form paints,
    // otherwise the card grows by a whole widget once it arrives. This is one
    // tiny public request; a failure must never stop the login page rendering,
    // the form shows its own "Try again" row instead.
    await context.queryClient
      .ensureQueryData({ ...signInConfigQueryOptions(), revalidateIfStale: true })
      .catch(() => undefined);
  },
  head: () =>
    seo({
      title: pageTitle("Sign in"),
      description:
        "Sign in with your ID number and password to open the SwiftSlip employee forms and time records portal.",
    }),
  component: LoginForm,
});
