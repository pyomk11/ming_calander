const { TOGETHER, USERS, sendJson } = require("./_shared");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "허용되지 않는 요청입니다." });
  return sendJson(res, 200, { users: USERS, together: TOGETHER });
};
