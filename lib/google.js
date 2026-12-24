
import { redisGet } from "./redis.js";
import { decryptToken } from "./tokens.js";

export async function getGoogleAccessToken(email) {
  const encryptedToken = await redisGet(
    `google:refresh:${email}`
  );

  if (!encryptedToken) {
    throw new Error("Google account is not connected");
  }

  const refreshToken = decryptToken(encryptedToken);

  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        refresh_token: refreshToken,
        grant_type: "refresh_token"
      })
    }
  );

  const result = await response.json();

  if (!response.ok || !result.access_token) {
    console.error("Google refresh error:", result.error);
    throw new Error("Could not refresh Google access");
  }

  return result.access_token;
}
