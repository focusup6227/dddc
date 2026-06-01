import "server-only";
import Stripe from "stripe";

declare global {
  var __stripe: Stripe | undefined;
}

export function getStripe(): Stripe {
  if (!global.__stripe) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
      throw new Error("STRIPE_SECRET_KEY is not set");
    }
    global.__stripe = new Stripe(key, {
      // Pin a stable API version; bump deliberately.
      apiVersion: "2024-12-18.acacia" as Stripe.LatestApiVersion,
      typescript: true,
    });
  }
  return global.__stripe;
}

export function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

/**
 * Build a link to our /auth/confirm route from a Supabase admin-minted token
 * hash. Links created server-side via `admin.generateLink` (invites, magic
 * links) carry a `token_hash` and complete via `verifyOtp`, NOT the PKCE
 * `?code=` flow that /auth/callback expects — so they must route through
 * /auth/confirm instead, or the recipient lands on "Missing auth code."
 */
export function confirmUrl(
  type: "invite" | "magiclink",
  tokenHash: string,
  next: string,
): string {
  const params = new URLSearchParams({ token_hash: tokenHash, type, next });
  return `${appUrl()}/auth/confirm?${params.toString()}`;
}
