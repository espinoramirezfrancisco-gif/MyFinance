
import { getSession } from "../../lib/auth.js";
import { readDriveData } from "../../lib/drive.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const email = getSession(req);

  if (!email) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const data = await readDriveData(email);

    res.setHeader("Cache-Control", "no-store");

    return res.status(200).json(data);
  } catch (error) {
    console.error("Drive read error:", error.message);
    return res.status(500).json({
      error: "Could not read financial data"
    });
  }
}
