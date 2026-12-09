import cors from 'cors'
import express from 'express'
import { env } from '../config/env'
import { AttachmentService } from '../services/attachment-service'
import { AuthService } from '../services/auth-service'
import { HealthService } from '../services/health-service'
import { StatsService } from '../services/stats-service'
import { TicketService } from '../services/ticket-service'
import { errorHandler, notFoundHandler } from './errors'
import { createAttachmentsRouter } from './routes/attachments'
import { createAuthRouter } from './routes/auth'
import { createHealthRouter } from './routes/health'
import { createStatsRouter } from './routes/stats'
import { createTicketsRouter } from './routes/tickets'

export interface AppDependencies {
  authService: AuthService
  ticketService: TicketService
  attachmentService: AttachmentService
  statsService: StatsService
  healthService: HealthService
}

export function createApp(deps: AppDependencies) {
  const app = express()

  app.use(cors({ origin: env.CORS_ORIGINS }))
  app.use(express.json())

  app.use('/api/health', createHealthRouter(deps.healthService))
  app.use('/api/auth', createAuthRouter(deps.authService))
  app.use('/api/tickets', createTicketsRouter(deps.ticketService, deps.attachmentService))
  app.use('/api/attachments', createAttachmentsRouter(deps.attachmentService))
  app.use('/api/stats', createStatsRouter(deps.statsService))

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
