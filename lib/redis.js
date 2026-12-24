
const redisUrl = process.env.MYFINANCE_REDIS_KV_REST_API_URL;
const redisToken = process.env.MYFINANCE_REDIS_KV_REST_API_TOKEN;

async function command(args) {
  if (!redisUrl || !redisToken) {
    throw new Error("Redis configuration missing");
  }

  const response = await fetch(redisUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${redisToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(args)
  });

  if (!response.ok) {
    throw new Error(`Redis HTTP error: ${response.status}`);
  }

  const result = await response.json();

  if (result.error) {
    throw new Error("Redis command failed");
  }

  return result.result;
}

export async function redisSet(key, value, seconds) {
  const args = seconds
    ? ["SET", key, value, "EX", seconds]
    : ["SET", key, value];

  return command(args);
}

export async function redisGet(key) {
  return command(["GET", key]);
}

export async function redisDel(key) {
  return command(["DEL", key]);
}
