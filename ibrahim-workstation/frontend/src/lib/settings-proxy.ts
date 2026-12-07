const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function proxySettingsRequest(request: Request, segments: string[] = []) {
  const endpoint = segments.join("/");
  const methods: Record<string, readonly string[]> = {
    profile: ["GET", "PATCH"],
    password: ["POST"],
    workspace: ["GET", "PATCH"],
    accounts: ["GET", "POST"],
  };
  const allowed =
    methods[endpoint]?.includes(request.method) ||
    (segments.length === 2 && segments[0] === "accounts" && idPattern.test(segments[1]) && request.method === "PATCH") ||
    (segments.length === 3 && segments[0] === "accounts" && idPattern.test(segments[1]) &&
      segments[2] === "password" && request.method === "POST");
  if (!allowed) return Response.json({ message: "Not found." }, { status: 404 });

  const headers = new Headers();
  for (const name of ["cookie", "origin", "x-csrf-token", "content-type"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const baseUrl = (process.env.API_BASE_URL ?? "http://localhost:4000/api").replace(/\/$/, "");
    const response = await fetch(`${baseUrl}/settings/${endpoint}`, {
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
      { message: "Settings service is unavailable." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
