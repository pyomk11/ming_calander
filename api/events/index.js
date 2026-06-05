const crypto = require("crypto");
const {
  normalizeEventInput,
  readBody,
  readEvents,
  requireAuth,
  sendJson,
  writeEvents
} = require("../_shared");

module.exports = async function handler(req, res) {
  const currentUser = requireAuth(req, res);
  if (!currentUser) return;

  try {
    if (req.method === "GET") {
      const events = await readEvents();
      return sendJson(res, 200, { events });
    }

    if (req.method === "POST") {
      const body = await readBody(req);
      const normalized = normalizeEventInput(body, currentUser);
      if (normalized.error) return sendJson(res, 400, { error: normalized.error });

      const events = await readEvents();
      const event = {
        id: crypto.randomUUID(),
        ...normalized,
        createdBy: currentUser.id,
        createdAt: new Date().toISOString()
      };
      events.push(event);
      await writeEvents(events);
      return sendJson(res, 201, { event });
    }

    return sendJson(res, 405, { error: "허용되지 않는 요청입니다." });
  } catch (error) {
    return sendJson(res, error.status || 500, {
      error: error.status ? error.message : "서버 오류가 발생했습니다."
    });
  }
};
