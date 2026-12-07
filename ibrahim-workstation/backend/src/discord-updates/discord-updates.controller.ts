import { BadRequestException, Body, Controller, Get, Post, Param, Query, Req } from "@nestjs/common";
import type { AuthRequest } from "../auth/auth.types.js";
import {
  discordReconcileSchema,
  discordSendSchema,
  discordUpdateIdSchema,
  discordUpdatesQuerySchema,
} from "../validators/discord-updates.schemas.js";
import { DiscordUpdatesService } from "./discord-updates.service.js";

@Controller("discord-updates")
export class DiscordUpdatesController {
  constructor(private readonly discordUpdates: DiscordUpdatesService) {}

  @Get()
  getDay(@Query() query: Record<string, unknown>, @Req() request: AuthRequest) {
    const parsed = discordUpdatesQuerySchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException("Invalid Discord update date.");
    if (!request.user) throw new BadRequestException("Authenticated user is required.");
    return this.discordUpdates.getDay(request.user, parsed.data.date);
  }

  @Post()
  send(@Body() body: unknown, @Req() request: AuthRequest) {
    const parsed = discordSendSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid Discord update.");
    if (!request.user) throw new BadRequestException("Authenticated user is required.");
    return this.discordUpdates.send(
      request.user,
      parsed.data.date,
      parsed.data.kind,
      parsed.data.content,
    );
  }

  @Post(":id/reconcile")
  reconcile(@Param("id") id: string, @Body() body: unknown, @Req() request: AuthRequest) {
    const parsedId = discordUpdateIdSchema.safeParse(id);
    const parsed = discordReconcileSchema.safeParse(body);
    if (!parsedId.success || !parsed.success) {
      throw new BadRequestException("Invalid Discord delivery reconciliation.");
    }
    if (!request.user) throw new BadRequestException("Authenticated user is required.");
    return this.discordUpdates.reconcile(request.user, parsedId.data, parsed.data.outcome);
  }
}
