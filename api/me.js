const { requireAuth, sendJson } = require("./_shared");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "허용되지 않는 요청입니다." });

  const user = requireAuth(req, res);
  if (!user) return;

  return sendJson(res, 200, { user });
};
