import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { SettingsModule } from "../settings/settings.module.js";
import { DiscordUpdatesRepository } from "../repositories/discord-updates.repository.js";
import { DiscordUpdatesController } from "./discord-updates.controller.js";
import { DiscordUpdatesService } from "./discord-updates.service.js";
import { DiscordWebhookClient } from "./discord-webhook.client.js";

@Module({
  imports: [PrismaModule, SettingsModule],
  controllers: [DiscordUpdatesController],
  providers: [DiscordUpdatesRepository, DiscordUpdatesService, DiscordWebhookClient],
})
export class DiscordUpdatesModule {}
