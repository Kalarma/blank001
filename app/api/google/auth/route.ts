import { NextResponse } from "next/server";
import { GOOGLE_CALENDAR_SCOPE, getRedirectUri } from "@/lib/google-oauth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return NextResponse.json(
      {
        error: "config",
        message:
          "GOOGLE_CLIENT_ID n'est pas configuré. Ajoute d'abord GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET (voir README).",
      },
      { status: 500 }
    );
  }

  const redirectUri = getRedirectUri(request);
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_CALENDAR_SCOPE);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");

  return NextResponse.redirect(url.toString());
}
