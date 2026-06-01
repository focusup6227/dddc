import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Confirms Supabase email links that were minted server-side via the admin
 * `generateLink` API — customer welcome links and staff invites. Those links
 * carry a `token_hash` (verified with `verifyOtp`) rather than a PKCE `code`,
 * so they can't go through /auth/callback. We verify the OTP here to set the
 * session cookie, then forward to `next`.
 *
 * (Genuine PKCE links — browser-initiated OAuth, etc. — still use
 * /auth/callback and its `exchangeCodeForSession`.)
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = searchParams.get("next") ?? "/";

  if (!token_hash || !type) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent("Missing or invalid link.")}`,
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash });
  if (error) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(error.message)}`,
    );
  }

  return NextResponse.redirect(`${origin}${next.startsWith("/") ? next : "/"}`);
}
