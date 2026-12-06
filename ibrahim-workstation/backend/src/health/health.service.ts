import { Injectable } from "@nestjs/common";

@Injectable()
export class HealthService {
  getHealth() {
    // Process liveness only. Never claim database readiness without a query.
    return { status: "ok", service: "Ibrahim Workstation API", scope: "application" } as const;
  }
}
