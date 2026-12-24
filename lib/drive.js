
import { redisGet, redisSet } from "./redis.js";
import { getGoogleAccessToken } from "./google.js";

const FILE_NAME = "MyFinance-data.json";

async function driveRequest(url, options = {}) {
  const response = await fetch(url, options);

  if (!response.ok) {
    throw new Error(`Google Drive error: ${response.status}`);
  }

  return response;
}

export async function getDriveFileId(email, accessToken, create = false) {
  const key = `drive:file:${email}`;
  const savedId = await redisGet(key);

  if (savedId) return savedId;

  const params = new URLSearchParams({
    q: `name='${FILE_NAME}' and trashed=false`,
    fields: "files(id,name)",
    pageSize: "1",
    spaces: "drive"
  });

  const response = await driveRequest(
    `https://www.googleapis.com/drive/v3/files?${params}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  const result = await response.json();

  if (result.files?.length) {
    const id = result.files[0].id;
    await redisSet(key, id);
    return id;
  }

  if (!create) return null;

  const boundary = "myfinance_upload_boundary";
  const initialData = {
    budgets: [],
    movements: [],
    provisions: [],
    netWorth: []
  };

  const metadata = {
    name: FILE_NAME,
    mimeType: "application/json"
  };

  const body =
    `--${boundary}\r\n` +
    "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
    JSON.stringify(metadata) +
    `\r\n--${boundary}\r\n` +
    "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
    JSON.stringify(initialData) +
    `\r\n--${boundary}--`;

  const createResponse = await driveRequest(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`
      },
      body
    }
  );

  const created = await createResponse.json();

  await redisSet(key, created.id);

  return created.id;
}

export async function readDriveData(email) {
  const accessToken = await getGoogleAccessToken(email);

  const fileId = await getDriveFileId(email, accessToken);

  if (!fileId) {
    return {
      budgets: [],
      movements: [],
      provisions: [],
      netWorth: []
    };
  }

  const response = await driveRequest(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  return response.json();
}

export async function saveDriveData(email, data) {
  const accessToken = await getGoogleAccessToken(email);

  const fileId = await getDriveFileId(email, accessToken, true);

  await driveRequest(
    `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(data)
    }
  );

  return true;
}
