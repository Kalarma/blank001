import { NextResponse } from "next/server";
import { getRedirectUri } from "@/lib/google-oauth";

export const dynamic = "force-dynamic";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function page(title: string, bodyHtml: string, status = 200) {
  return new NextResponse(
    `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: -apple-system, sans-serif; background: #020617; color: #f1f5f9;
    max-width: 560px; margin: 40px auto; padding: 0 20px; line-height: 1.5; }
  code, pre { background: #0f172a; padding: 12px; border-radius: 8px; display: block;
    overflow-x: auto; word-break: break-all; white-space: pre-wrap; }
  h1 { font-size: 1.25rem; }
  a { color: #818cf8; }
</style></head>
<body><h1>${escapeHtml(title)}</h1>${bodyHtml}</body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } }
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) {
    return page(
      "Connexion annulée",
      `<p>Google a renvoyé une erreur : <code>${escapeHtml(error)}</code>.</p>
       <p><a href="/api/google/auth">Réessayer</a></p>`,
      400
    );
  }

  const code = url.searchParams.get("code");
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!code || !clientId || !clientSecret) {
    return page(
      "Configuration incomplète",
      `<p>Il manque le code d'autorisation ou GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET.</p>`,
      400
    );
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: getRedirectUri(request),
    }),
  });

  const data = await tokenRes.json();

  if (!tokenRes.ok) {
    return page(
      "Échec de l'échange du code",
      `<p>Google a répondu avec une erreur :</p><pre>${escapeHtml(
        JSON.stringify(data, null, 2)
      )}</pre>`,
      400
    );
  }

  if (!data.refresh_token) {
    return page(
      "Pas de refresh token reçu",
      `<p>Google n'a pas renvoyé de refresh token (souvent parce qu'un accès a déjà
       été autorisé précédemment). Révoque l'accès sur
       <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener">
       myaccount.google.com/permissions</a> puis <a href="/api/google/auth">réessaie</a>.</p>`,
      400
    );
  }

  return page(
    "Connexion Google Agenda réussie",
    `<p>Copie cette valeur dans la variable d'environnement
     <code>GOOGLE_REFRESH_TOKEN</code> sur Vercel (Settings → Environment
     Variables), puis redéploie l'application :</p>
     <pre>${escapeHtml(data.refresh_token)}</pre>
     <p>⚠️ Ne partage jamais cette valeur : elle donne accès à ton agenda.
     Une fois copiée, tu peux fermer cette page.</p>`
  );
}
