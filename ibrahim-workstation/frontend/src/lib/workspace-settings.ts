import "server-only";
import { cookies } from "next/headers";

export async function getWorkspaceTimeZone() {
  try {
    const sessionCookie = (await cookies()).get("iw.sid");
    const headers = sessionCookie ? { cookie: `${sessionCookie.name}=${sessionCookie.value}` } : undefined;
    const baseUrl = (process.env.API_BASE_URL ?? "http://localhost:4000/api").replace(/\/$/, "");
    const response = await fetch(`${baseUrl}/settings/workspace`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (typeof data !== "object" || data === null || !("timeZone" in data) || typeof data.timeZone !== "string") return null;
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: data.timeZone });
      return data.timeZone;
    } catch (error) {
      if (error instanceof RangeError) return null;
      throw error;
    }
  } catch {
    return null;
  }
}
