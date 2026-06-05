const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");

const USERS = {
  ming: { id: "ming", name: "밍규", color: "#2f7fd1" },
  yeon: { id: "yeon", name: "여니", color: "#e8556f" }
};

const TOGETHER = { id: "both", name: "함께", color: "#2f9d72" };
const EVENTS_KEY = process.env.EVENTS_KEY || "ming-yeoni-calendar:events";
const LOCAL_EVENTS_FILE = path.join(__dirname, "..", "data", "events.json");
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30;

function sendJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(body));
}

function getPassword() {
  return process.env.COUPLE_PASSWORD || "0514";
}

function getTokenSecret() {
  return process.env.SESSION_SECRET || process.env.COUPLE_PASSWORD || "local-dev-secret";
}

function base64Url(input) {
  return Buffer.from(input).toString("base64url");
}

function signPayload(payload) {
  return crypto.createHmac("sha256", getTokenSecret()).update(payload).digest("base64url");
}

function createToken(userId) {
  const payload = base64Url(JSON.stringify({ userId, exp: Date.now() + TOKEN_TTL_MS }));
  return `${payload}.${signPayload(payload)}`;
}

function verifyToken(token) {
  const [payload, signature] = String(token || "").split(".");
  if (!payload || !signature) return null;

  const expected = signPayload(payload);
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data.exp || Date.now() > data.exp) return null;
    if (!USERS[data.userId]) return null;
    return USERS[data.userId];
  } catch {
    return null;
  }
}

function getAuthUser(req) {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? verifyToken(match[1]) : null;
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body.trim()) return JSON.parse(req.body);

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};

  const raw = Buffer.concat(chunks).toString("utf8");
  if (raw.length > 64 * 1024) {
    const error = new Error("요청이 너무 큽니다.");
    error.status = 413;
    throw error;
  }

  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error("JSON 형식이 올바르지 않습니다.");
    error.status = 400;
    throw error;
  }
}

function hasRedisConfig() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

function createStorageError(message) {
  const error = new Error(message);
  error.status = 500;
  return error;
}

function assertStorageConfigured() {
  if (process.env.VERCEL && !hasRedisConfig()) {
    throw createStorageError("Vercel 환경변수에 Upstash Redis 정보가 설정되지 않았습니다.");
  }
}

async function redisCommand(command) {
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL.replace(/\/+$/, "");
  const response = await fetch(`${baseUrl}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify([command])
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) {
    throw createStorageError(data.error || "Redis 요청을 처리하지 못했습니다.");
  }
  const firstResult = Array.isArray(data) ? data[0] : data;
  if (firstResult?.error) {
    throw createStorageError(firstResult.error);
  }
  return firstResult?.result;
}

async function ensureLocalDataFile() {
  await fs.mkdir(path.dirname(LOCAL_EVENTS_FILE), { recursive: true });
  try {
    await fs.access(LOCAL_EVENTS_FILE);
  } catch {
    await fs.writeFile(LOCAL_EVENTS_FILE, "[]\n", "utf8");
  }
}

async function readEvents() {
  assertStorageConfigured();

  if (hasRedisConfig()) {
    const raw = await redisCommand(["GET", EVENTS_KEY]);
    if (!raw) return [];
    const events = JSON.parse(raw);
    return Array.isArray(events) ? events : [];
  }

  await ensureLocalDataFile();
  const raw = await fs.readFile(LOCAL_EVENTS_FILE, "utf8");
  const events = JSON.parse(raw || "[]");
  return Array.isArray(events) ? events : [];
}

async function writeEvents(events) {
  assertStorageConfigured();

  if (hasRedisConfig()) {
    await redisCommand(["SET", EVENTS_KEY, JSON.stringify(events)]);
    return;
  }

  await ensureLocalDataFile();
  await fs.writeFile(LOCAL_EVENTS_FILE, `${JSON.stringify(events, null, 2)}\n`, "utf8");
}

function normalizeEventInput(input, currentUser, existingEvent = null) {
  const title = String(input.title || "").trim();
  const rawDate = input.date === null || input.date === "" ? null : String(input.date || "");
  const ownerId = String(input.ownerId || existingEvent?.ownerId || currentUser.id);

  if (!title) return { error: "일정 제목을 입력해 주세요." };
  if (title.length > 80) return { error: "일정 제목은 80자 이하로 입력해 주세요." };
  if (rawDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return { error: "날짜 형식이 올바르지 않습니다." };
  }
  if (!["ming", "yeon", "both"].includes(ownerId)) {
    return { error: "일정 구분이 올바르지 않습니다." };
  }
  if (ownerId !== "both" && ownerId !== currentUser.id) {
    return { error: "다른 사람의 개인 일정은 추가하거나 수정할 수 없습니다." };
  }
  if (rawDate === null && ownerId !== "both") {
    return { error: "날짜 미정 항목은 함께 할 것만 추가할 수 있습니다." };
  }

  return {
    title,
    date: rawDate,
    ownerId,
    updatedAt: new Date().toISOString()
  };
}

function canModify(event, currentUser) {
  return event.ownerId === "both" || event.ownerId === currentUser.id;
}

function requireAuth(req, res) {
  const currentUser = getAuthUser(req);
  if (!currentUser) {
    sendJson(res, 401, { error: "다시 로그인해 주세요." });
    return null;
  }
  return currentUser;
}

module.exports = {
  USERS,
  TOGETHER,
  canModify,
  createToken,
  getPassword,
  normalizeEventInput,
  readBody,
  readEvents,
  requireAuth,
  sendJson,
  writeEvents
};
