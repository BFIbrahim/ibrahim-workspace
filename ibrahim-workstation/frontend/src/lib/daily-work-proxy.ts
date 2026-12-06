const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function proxyDailyWorkRequest(request: Request, segments: string[] = []) {
  const isCollection = segments.length === 0;
  const isStart = segments.length === 1 && segments[0] === "start";
  const isPlan = segments.length === 2 && datePattern.test(segments[0]) && segments[1] === "plan";
  const isTaskCollection = segments.length === 2 && datePattern.test(segments[0]) && segments[1] === "tasks";
  const isTask = segments.length === 3 && datePattern.test(segments[0]) &&
    segments[1] === "tasks" && idPattern.test(segments[2]);
  const isCarryForward = segments.length === 2 && datePattern.test(segments[0]) && segments[1] === "carry-forward";
  const isEnd = segments.length === 2 && datePattern.test(segments[0]) && segments[1] === "end";
  const allowed =
    (isCollection && request.method === "GET") ||
    (isStart && request.method === "POST") ||
    (isPlan && request.method === "PATCH") ||
    (isTaskCollection && request.method === "POST") ||
    (isTask && request.method === "PATCH") ||
    (isCarryForward && request.method === "POST") ||
    (isEnd && request.method === "POST");
  if (!allowed) return Response.json({ message: "Not found." }, { status: 404 });

  const headers = new Headers();
  for (const name of ["cookie", "origin", "x-csrf-token", "content-type"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const path = ["daily-work", ...segments].join("/");
  const query = new URL(request.url).search;
  try {
    const baseUrl = (process.env.API_BASE_URL ?? "http://localhost:4000/api").replace(/\/$/, "");
    const response = await fetch(`${baseUrl}/${path}${query}`, {
      method: request.method,
      headers,
      body: ["POST", "PATCH"].includes(request.method) ? await request.text() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      redirect: "manual",
    });
    const responseHeaders = new Headers();
    const contentType = response.headers.get("content-type");
    const cacheControl = response.headers.get("cache-control");
    if (contentType) responseHeaders.set("content-type", contentType);
    if (cacheControl) responseHeaders.set("cache-control", cacheControl);
    for (const cookie of response.headers.getSetCookie()) responseHeaders.append("set-cookie", cookie);
    return new Response(response.status === 204 ? null : await response.arrayBuffer(), {
      status: response.status,
      headers: responseHeaders,
    });
  } catch {
    return Response.json(
      { message: "Daily work service is unavailable." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
