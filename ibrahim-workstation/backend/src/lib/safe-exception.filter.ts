import { Catch, HttpException, Logger } from "@nestjs/common";
import type { ExceptionFilter, ArgumentsHost } from "@nestjs/common";
import type { Response } from "express";

@Catch()
export class SafeExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const parserStatus = typeof error === "object" && error !== null && "status" in error ? error.status : undefined;
    const status = error instanceof HttpException ? error.getStatus() : parserStatus === 400 || parserStatus === 413 ? parserStatus : 500;
    const message = status < 500 && error instanceof HttpException ? error.message : status === 400 ? "Invalid request data." : status === 413 ? "Request is too large." : status === 503 ? "Service unavailable." : "Request failed. Please try again later.";
    if (status >= 500) Logger.error("Request failed; sensitive error details suppressed.", "API");
    response.status(status).json({ statusCode: status, message });
  }
}
