const { USERS, createToken, getPassword, readBody, sendJson } = require("./_shared");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "허용되지 않는 요청입니다." });

  try {
    const body = await readBody(req);
    const userId = String(body.userId || "");

    if (String(body.password || "") !== getPassword() || !USERS[userId]) {
      return sendJson(res, 401, { error: "비밀번호 또는 사용자가 올바르지 않습니다." });
    }

    return sendJson(res, 200, {
      token: createToken(userId),
      user: USERS[userId]
    });
  } catch (error) {
    return sendJson(res, error.status || 500, {
      error: error.status ? error.message : "서버 오류가 발생했습니다."
    });
  }
};
