
import { getSession } from "../../lib/auth.js";
import { saveDriveData } from "../../lib/drive.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const email = getSession(req);

  if (!email) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (req.headers.origin !== "https://myfinance-three-red.vercel.app") {
    return res.status(403).json({ error: "Invalid origin" });
  }

  try {
    const data = req.body;

    if (
      !data ||
      !Array.isArray(data.budgets) ||
      !Array.isArray(data.movements) ||
      !Array.isArray(data.provisions) ||
      !Array.isArray(data.netWorth)
    ) {
      return res.status(400).json({
        error: "Invalid financial data structure"
      });
    }

    await saveDriveData(email, data);

    return res.status(200).json({
      success: true,
      message: "Financial data saved successfully"
    });

  } catch (error) {
    console.error("Drive save error:", error.message);

    return res.status(500).json({
      error: "Could not save financial data"
    });
  }
}
