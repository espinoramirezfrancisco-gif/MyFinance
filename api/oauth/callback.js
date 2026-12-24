
import { createHmac } from "node:crypto";
import {
  redisGet,
  redisDel,
  redisSet
} from "../../lib/redis.js";

function createSession(email) {
  const payload = Buffer.from(
    JSON.stringify({
      email,
      exp: Math.floor(Date.now() / 1000) + 604800
    })
  ).toString("base64url");

  const signature = createHmac(
    "sha256",
    process.env.SESSION_SECRET
  )
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).send("Method not allowed");
  }

  try {
    const { code, state, error } = req.query;

    if (error || !code || !state) {
      return res.status(400).send("Google authorization failed");
    }

    // Validar estado OAuth
    const stateKey = `oauth:state:${state}`;
    const validState = await redisGet(stateKey);

    if (!validState) {
      return res.status(400).send("Invalid or expired OAuth state");
    }

    await redisDel(stateKey);

    // Intercambiar código por tokens
    const tokenResponse = await fetch(
      "https://oauth2.googleapis.com/token",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({
          code,
          client_id: process.env.GOOGLE_CLIENT_ID,
          client_secret: process.env.GOOGLE_CLIENT_SECRET,
          redirect_uri: process.env.GOOGLE_REDIRECT_URI,
          grant_type: "authorization_code"
        })
      }
    );

    const tokens = await tokenResponse.json();

    if (!tokenResponse.ok || !tokens.refresh_token) {
      console.error("Google token exchange failed:", tokens.error);
      return res.status(400).send(
        "Google did not provide a refresh token. Please authorize again."
      );
    }

    // Obtener identidad del usuario
    const userResponse = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: {
          Authorization: `Bearer ${tokens.access_token}`
        }
      }
    );

    if (!userResponse.ok) {
      return res.status(400).send("Could not verify Google account");
    }

    const user = await userResponse.json();

    const allowedEmail = (
      process.env.APP_ALLOWED_EMAIL || ""
    ).trim().toLowerCase();

    const email = (user.email || "").trim().toLowerCase();

    if (
      !user.verified_email ||
      !email ||
      email !== allowedEmail
    ) {
      return res.status(403).send("Google account not authorized");
    }

    // Guardar refresh token en Redis sin vencimiento
    await redisSet(
      `google:refresh:${email}`,
      tokens.refresh_token
    );

    // Crear sesión
    const session = createSession(email);

    res.setHeader(
      "Set-Cookie",
      `mf_session=${session}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`
    );

    return res.redirect("/");

  } catch (error) {
    console.error("OAuth callback error:", error.message);
    return res.status(500).send(
      "Google authorization could not be completed"
    );
  }
}
