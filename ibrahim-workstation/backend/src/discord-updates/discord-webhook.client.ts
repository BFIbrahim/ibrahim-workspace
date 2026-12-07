import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { getDiscordWebhookUrl } from "../lib/env.js";

export type DiscordDeliveryResult =
  | { delivered: true; httpStatus: number }
  | { delivered: false; httpStatus: number | null; errorCode: string; errorMessage: string; uncertain: boolean };

@Injectable()
export class DiscordWebhookClient {
  isConfiguredFor(userId: string) {
    return Boolean(getDiscordWebhookUrl(userId));
  }

  async deliver(userId: string, content: string): Promise<DiscordDeliveryResult> {
    const webhookUrl = getDiscordWebhookUrl(userId);
    if (!webhookUrl) throw new ServiceUnavailableException("Discord webhook is not configured for this user.");

    let response: Response;
    try {
      response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      return {
        delivered: false,
        httpStatus: null,
        errorCode: "DELIVERY_OUTCOME_UNCERTAIN",
        errorMessage: "Discord did not confirm delivery. Check the channel before choosing a reconciliation action.",
        uncertain: true,
      };
    }

    if (response.ok) return { delivered: true, httpStatus: response.status };
    const uncertain = response.status >= 500;
    return {
      delivered: false,
      httpStatus: response.status,
      errorCode: response.status === 429 ? "DISCORD_RATE_LIMITED" : "DISCORD_HTTP_ERROR",
      errorMessage: uncertain
        ? "Discord returned a server error, so delivery is uncertain. Check the channel before retrying."
        : response.status === 429
          ? "Discord rate-limited this update. Wait before retrying."
          : `Discord rejected this update (HTTP ${response.status}). Review the message before retrying.`,
      uncertain,
    };
  }
}
