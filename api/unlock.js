const { getPassword, readBody, sendJson } = require("./_shared");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "허용되지 않는 요청입니다." });

  try {
    const body = await readBody(req);
    if (String(body.password || "") !== getPassword()) {
      return sendJson(res, 401, { error: "비밀번호가 맞지 않습니다." });
    }
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    return sendJson(res, error.status || 500, {
      error: error.status ? error.message : "서버 오류가 발생했습니다."
    });
  }
};
