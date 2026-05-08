type MediaProvider = "emby" | "jellyfin";

type MediaServerConfig = {
  provider: MediaProvider;
  name: string;
  baseUrl: string;
  apiToken: string | null;
};

type MediaUserRecord = {
  id?: string;
  Id?: string;
  name?: string;
  Name?: string;
  username?: string;
  Username?: string;
};

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.trim().replace(/\/+$/, "");
}

function buildAuthHeaders(server: MediaServerConfig) {
  if (!server.apiToken?.trim()) {
    throw new Error(`El servidor ${server.name} no tiene token/API key configurado.`);
  }

  const token = server.apiToken.trim();

  if (server.provider === "emby") {
    return {
      "X-Emby-Token": token,
    } as Record<string, string>;
  }

  return {
    Authorization: `MediaBrowser Token=${token}`,
    "X-Emby-Token": token,
  } as Record<string, string>;
}

async function mediaRequest<T>(
  server: MediaServerConfig,
  path: string,
  init?: RequestInit,
) {
  const headers = new Headers(init?.headers);

  headers.set("Content-Type", "application/json");

  for (const [key, value] of Object.entries(buildAuthHeaders(server))) {
    headers.set(key, value);
  }

  const response = await fetch(`${normalizeBaseUrl(server.baseUrl)}${path}`, {
    ...init,
    headers,
  });

  const text = await response.text();
  let json: T | null = null;

  if (text) {
    try {
      json = JSON.parse(text) as T;
    } catch {
      json = null;
    }
  }

  if (!response.ok) {
    throw new Error(
      `Error ${response.status} en ${server.provider.toUpperCase()} ${path}: ${text || response.statusText}`,
    );
  }

  return json;
}

function extractUserId(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as MediaUserRecord;
  return record.id ?? record.Id ?? null;
}

function extractUsers(payload: unknown) {
  if (Array.isArray(payload)) {
    return payload as MediaUserRecord[];
  }

  if (!payload || typeof payload !== "object") {
    return [];
  }

  const objectPayload = payload as { Items?: unknown };

  if (Array.isArray(objectPayload.Items)) {
    return objectPayload.Items as MediaUserRecord[];
  }

  return [];
}

async function findRemoteUserIdByName(server: MediaServerConfig, username: string) {
  const usersPayload = await mediaRequest<unknown>(server, "/Users", {
    method: "GET",
  });

  const users = extractUsers(usersPayload);
  const normalized = username.trim().toLowerCase();

  const match = users.find((user) => {
    const value = user.Name ?? user.name ?? user.Username ?? user.username;
    return value?.trim().toLowerCase() === normalized;
  });

  return match ? extractUserId(match) : null;
}

async function updateRemoteUserPassword(
  server: MediaServerConfig,
  remoteUserId: string,
  password: string,
) {
  const body = JSON.stringify({
    CurrentPw: "",
    NewPw: password,
    ResetPassword: true,
  });

  if (server.provider === "emby") {
    await mediaRequest(server, `/Users/${remoteUserId}/Password`, {
      method: "POST",
      body,
    });
    return;
  }

  await mediaRequest(server, `/Users/Password?userId=${encodeURIComponent(remoteUserId)}`, {
    method: "POST",
    body,
  });
}

export async function createRemoteUserOnServer(input: {
  server: MediaServerConfig;
  username: string;
  password: string;
}) {
  const username = input.username.trim();

  let remoteUserId: string | null = null;

  try {
    const createdUser = await mediaRequest<unknown>(input.server, "/Users/New", {
      method: "POST",
      body: JSON.stringify({
        Name: username,
      }),
    });

    remoteUserId = extractUserId(createdUser);
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    const alreadyExists =
      message.includes("already") ||
      message.includes("exists") ||
      message.includes("duplicate") ||
      message.includes("taken");

    if (!alreadyExists) {
      throw error;
    }
  }

  if (!remoteUserId) {
    remoteUserId = await findRemoteUserIdByName(input.server, username);
  }

  if (!remoteUserId) {
    throw new Error(
      `No se pudo obtener el ID remoto del usuario ${username} en ${input.server.name}.`,
    );
  }

  await updateRemoteUserPassword(input.server, remoteUserId, input.password);

  return {
    remoteUserId,
  };
}
