
import { redisGet } from "./redis.js";

export async function getGoogleAccessToken(email) {
  const refreshToken = await redisGet(`google:refresh:${email}`);

  if (!refreshToken) {
    throw new Error("Google account is not connected");
  }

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
    throw new Error("Could not refresh Google access");
  }

  return result.access_token;
}
