const {
  canModify,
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
    const id = String(req.query.id || "");
    const events = await readEvents();
    const index = events.findIndex((event) => event.id === id);
    if (index === -1) return sendJson(res, 404, { error: "찾을 수 없습니다." });

    const existing = events[index];
    if (!canModify(existing, currentUser)) {
      return sendJson(res, 403, { error: "이 일정은 수정하거나 삭제할 수 없습니다." });
    }

    if (req.method === "PUT") {
      const body = await readBody(req);
      const normalized = normalizeEventInput(
        { ...existing, ...body, ownerId: existing.ownerId },
        currentUser,
        existing
      );
      if (normalized.error) return sendJson(res, 400, { error: normalized.error });

      events[index] = { ...existing, ...normalized };
      await writeEvents(events);
      return sendJson(res, 200, { event: events[index] });
    }

    if (req.method === "DELETE") {
      await writeEvents(events.filter((event) => event.id !== id));
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 405, { error: "허용되지 않는 요청입니다." });
  } catch (error) {
    return sendJson(res, error.status || 500, {
      error: error.status ? error.message : "서버 오류가 발생했습니다."
    });
  }
};
