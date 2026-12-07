import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Req } from "@nestjs/common";
import { Roles } from "../auth/auth.decorators.js";
import type { AuthRequest, AuthUser } from "../auth/auth.types.js";
import {
  accountIdSchema,
  accountPasswordResetSchema,
  accountUpdateSchema,
  changePasswordSchema,
  createAccountSchema,
  profileUpdateSchema,
  workspaceSettingsSchema,
} from "./settings.schemas.js";
import { SettingsService } from "./settings.service.js";

function requireUser(request: AuthRequest): AuthUser {
  if (!request.user) throw new BadRequestException("Authenticated user is required.");
  return request.user;
}

@Controller("settings")
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get("profile")
  profile(@Req() request: AuthRequest) {
    return this.settings.profile(requireUser(request).id);
  }

  @Patch("profile")
  updateProfile(@Body() body: unknown, @Req() request: AuthRequest) {
    const parsed = profileUpdateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid profile details.");
    return this.settings.updateProfile(requireUser(request).id, parsed.data);
  }

  @Post("password")
  changePassword(@Body() body: unknown, @Req() request: AuthRequest) {
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid password change request.");
    const user = requireUser(request);
    return this.settings.changePassword(user.id, request.sessionID, parsed.data.currentPassword, parsed.data.newPassword);
  }

  @Get("workspace")
  workspace() {
    return this.settings.getWorkspace();
  }

  @Patch("workspace")
  @Roles("ADMIN")
  updateWorkspace(@Body() body: unknown) {
    const parsed = workspaceSettingsSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid workspace settings.");
    return this.settings.updateWorkspace(parsed.data);
  }

  @Get("accounts")
  @Roles("ADMIN")
  accounts() {
    return this.settings.accounts();
  }

  @Post("accounts")
  @Roles("ADMIN")
  createAccount(@Body() body: unknown) {
    const parsed = createAccountSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid account details.");
    return this.settings.createAccount(parsed.data);
  }

  @Patch("accounts/:id")
  @Roles("ADMIN")
  updateAccount(@Param("id") id: string, @Body() body: unknown, @Req() request: AuthRequest) {
    const parsedId = accountIdSchema.safeParse(id);
    const parsed = accountUpdateSchema.safeParse(body);
    if (!parsedId.success || !parsed.success) throw new BadRequestException("Invalid account update.");
    return this.settings.updateAccount(requireUser(request), parsedId.data, parsed.data);
  }

  @Post("accounts/:id/password")
  @Roles("ADMIN")
  resetAccountPassword(@Param("id") id: string, @Body() body: unknown, @Req() request: AuthRequest) {
    const parsedId = accountIdSchema.safeParse(id);
    const parsed = accountPasswordResetSchema.safeParse(body);
    if (!parsedId.success || !parsed.success) throw new BadRequestException("Invalid password reset request.");
    return this.settings.resetAccountPassword(requireUser(request).id, parsedId.data, parsed.data.password);
  }
}
