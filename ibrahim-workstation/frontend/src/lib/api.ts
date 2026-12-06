import "server-only";

export async function getApiStatus(): Promise<"available" | "unavailable"> {
  const baseUrl = process.env.API_BASE_URL ?? "http://localhost:4000/api";
  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return "unavailable";
    const data: unknown = await response.json();
    if (typeof data === "object" && data !== null &&
        "status" in data && data.status === "ok" &&
        "service" in data && data.service === "Ibrahim Workstation API" &&
        "scope" in data && data.scope === "application") return "available";
    return "unavailable";
  } catch {
    // The page explicitly reports unavailability; never pretend the API is up.
    return "unavailable";
  }
}

export async function getDatabaseStatus(): Promise<"available" | "unavailable"> {
  const baseUrl = process.env.API_BASE_URL ?? "http://localhost:4000/api";
  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/health/ready`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return "unavailable";
    const data: unknown = await response.json();
    return typeof data === "object" && data !== null &&
      "status" in data && data.status === "ok" &&
      "scope" in data && data.scope === "database" ? "available" : "unavailable";
  } catch {
    return "unavailable";
  }
}
