
import { createHmac, timingSafeEqual } from "node:crypto";

export function getSession(req) {
  const cookie = req.headers.cookie || "";
  const match = cookie.match(/(?:^|;\s*)mf_session=([^;]+)/);

  if (!match) return null;

  const parts = match[1].split(".");
  if (parts.length !== 2) return null;

  const [payload, signature] = parts;

  const expected = createHmac(
    "sha256",
    process.env.SESSION_SECRET
  ).update(payload).digest("base64url");

  const a = Buffer.from(signature);
  const b = Buffer.from(expected);

  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const data = JSON.parse(
      Buffer.from(payload, "base64url").toString()
    );

    if (!data.email || data.exp < Date.now() / 1000) {
      return null;
    }

    const allowed = (
      process.env.APP_ALLOWED_EMAIL || ""
    ).trim().toLowerCase();

    if (data.email.toLowerCase() !== allowed) {
      return null;
    }

    return data.email;
  } catch {
    return null;
  }
}
