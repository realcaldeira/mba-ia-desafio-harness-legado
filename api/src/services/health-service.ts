import { HealthRepository } from '../repositories/health-repository'

export class HealthService {
  constructor(private health: HealthRepository) {}

  checkDatabase(): Promise<void> {
    return this.health.checkDatabase()
  }
}
