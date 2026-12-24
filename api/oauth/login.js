
import { randomBytes } from "node:crypto";
import { redisSet } from "../../lib/redis.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).send("Method not allowed");
  }

  try {
    const state = randomBytes(32).toString("hex");

    await redisSet(`oauth:state:${state}`, "valid", 600);

    res.setHeader(
      "Set-Cookie",
      `mf_oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/api/oauth; Max-Age=600`
    );

    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: process.env.GOOGLE_REDIRECT_URI,
      response_type: "code",
      scope: "openid email https://www.googleapis.com/auth/drive.file",
      access_type: "offline",
      prompt: "consent",
      state
    });

    return res.redirect(
      `https://accounts.google.com/o/oauth2/v2/auth?${params}`
    );

  } catch (error) {
    console.error("OAuth login error:", error.message);
    return res.status(500).send("Could not start Google login");
  }
}
