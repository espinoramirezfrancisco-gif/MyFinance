
import { createHmac } from "node:crypto";
import {
  redisGet,
  redisDel,
  redisSet
} from "../../lib/redis.js";
import { encryptToken } from "../../lib/tokens.js";

function createSession(email) {
  const payload = Buffer.from(JSON.stringify({
    email,
    exp: Math.floor(Date.now() / 1000) + 604800
  })).toString("base64url");

  const signature = createHmac(
    "sha256",
    process.env.SESSION_SECRET
  ).update(payload).digest("base64url");

  return `${payload}.${signature}`;
}

function getCookie(req, name) {
  const cookies = req.headers.cookie || "";
  const match = cookies.match(
    new RegExp(`(?:^|;\\s*)${name}=([^;]+)`)
  );

  return match ? match[1] : null;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).send("Method not allowed");
  }

  res.setHeader("Cache-Control", "no-store");

  try {
    const { code, state, error } = req.query;
    const browserState = getCookie(req, "mf_oauth_state");

    res.setHeader("Set-Cookie", [
      "mf_oauth_state=; HttpOnly; Secure; SameSite=Lax; Path=/api/oauth; Max-Age=0"
    ]);

    if (
      error ||
      !code ||
      !state ||
      !browserState ||
      state !== browserState
    ) {
      return res.status(400).send("Invalid OAuth authorization");
    }

    const stateKey = `oauth:state:${state}`;
    const validState = await redisGet(stateKey);

    if (!validState) {
      return res.status(400).send("Expired OAuth authorization");
    }

    await redisDel(stateKey);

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

    if (!tokenResponse.ok || !tokens.access_token) {
      console.error("Google token exchange failed:", tokens.error);
      return res.status(400).send("Google token exchange failed");
    }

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

    if (tokens.refresh_token) {
      await redisSet(
        `google:refresh:${email}`,
        encryptToken(tokens.refresh_token)
      );
    } else {
      const existing = await redisGet(`google:refresh:${email}`);

      if (!existing) {
        return res.status(400).send("Google refresh token missing");
      }
    }

    const session = createSession(email);

    res.setHeader("Set-Cookie", [
      "mf_oauth_state=; HttpOnly; Secure; SameSite=Lax; Path=/api/oauth; Max-Age=0",
      `mf_session=${session}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`
    ]);

    return res.redirect("/");

  } catch (error) {
    console.error("OAuth callback error:", error.message);
    return res.status(500).send("Google authorization failed");
  }
}
