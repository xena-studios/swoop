// A stand-in for api.curseforge.com: records what the Worker sent (URL, headers, body) and
// answers with `curseforge.answer`, which a test can swap for errors or slowness.

export interface Sent {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | null;
}

type Answer = (url: URL, sent: Sent) => Response | Promise<Response>;

/** Minecraft's: projects and files carry CurseForge's game id. Lists (a project's files,
 *  several projects or files) come as arrays, one thing as an object. */
const ok: Answer = (url, sent) => {
  const item = { gameId: 432, path: url.pathname, query: url.search };
  const list =
    /\/files$/.test(url.pathname) ||
    (sent.method === "POST" && /^\/v1\/mods(\/files)?$/.test(url.pathname));
  return Response.json({ data: list ? [item] : item });
};

export const curseforge = {
  sent: [] as Sent[],
  answer: ok,
  reset() {
    this.sent = [];
    this.answer = ok;
  },
};

export async function answerCurseforge(url: URL, init?: RequestInit): Promise<Response> {
  const headers: Record<string, string> = {};
  new Headers(init?.headers).forEach((v, k) => {
    headers[k] = v;
  });
  const sent: Sent = {
    url: url.toString(),
    method: init?.method ?? "GET",
    headers,
    body: typeof init?.body === "string" ? init.body : null,
  };
  curseforge.sent.push(sent);
  const signal = init?.signal;
  const answer = Promise.resolve(curseforge.answer(url, sent));
  if (!signal) return answer;
  // Honour the Worker's timeout, as a real fetch does.
  return Promise.race([
    answer,
    new Promise<Response>((_, reject) => {
      if (signal.aborted) reject(signal.reason);
      signal.addEventListener("abort", () => reject(signal.reason));
    }),
  ]);
}
