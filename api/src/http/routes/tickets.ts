import { Router } from 'express'
import multer from 'multer'
import { AppError } from '../../domain/errors'
import { Ticket, TicketReply } from '../../domain/ticket'
import { AttachmentService } from '../../services/attachment-service'
import { TicketService } from '../../services/ticket-service'
import { asyncHandler } from '../errors'
import { getRequestUser, requireAuth } from '../middlewares/auth'

const upload = multer({ storage: multer.memoryStorage() })

function toTicketJson(t: Ticket) {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    category: t.category,
    priority: t.priority,
    triageStatus: t.triageStatus,
    customerId: t.customerId,
    assigneeId: t.assigneeId,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  }
}

function toReplyJson(r: TicketReply) {
  return {
    id: r.id,
    ticketId: r.ticketId,
    authorId: r.authorId,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    author: r.author,
  }
}

export function createTicketsRouter(ticketService: TicketService, attachmentService: AttachmentService) {
  const router = Router()

  router.use(requireAuth)

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const query = {
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        page: typeof req.query.page === 'string' ? req.query.page : undefined,
      }
      const result = await ticketService.list(getRequestUser(req), query)
      res.json({ ...result, items: result.items.map(toTicketJson) })
    }),
  )

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.create(getRequestUser(req), req.body)
      res.status(201).json(toTicketJson(ticket))
    }),
  )

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.getDetails(getRequestUser(req), String(req.params.id))
      if (!ticket) {
        throw new AppError(404, 'not_found', 'Chamado não encontrado')
      }
      res.json({
        ...toTicketJson(ticket),
        replies: ticket.replies.map(toReplyJson),
        attachments: ticket.attachments,
      })
    }),
  )

  router.post(
    '/:id/assign',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.assign(getRequestUser(req), String(req.params.id))
      res.json(toTicketJson(ticket))
    }),
  )

  router.post(
    '/:id/resolve',
    asyncHandler(async (req, res) => {
      const ticket = await ticketService.resolve(getRequestUser(req), String(req.params.id))
      res.json(toTicketJson(ticket))
    }),
  )

  router.post(
    '/:id/replies',
    asyncHandler(async (req, res) => {
      const reply = await ticketService.addReply(getRequestUser(req), String(req.params.id), req.body)
      res.status(201).json(toReplyJson(reply))
    }),
  )

  router.post(
    '/:id/attachments',
    upload.single('file'),
    asyncHandler(async (req, res) => {
      const attachment = await attachmentService.upload(getRequestUser(req), String(req.params.id), req.file)
      res.status(201).json(attachment)
    }),
  )

  router.post(
    '/:id/suggest-reply',
    asyncHandler(async (req, res) => {
      const result = await ticketService.suggestReply(getRequestUser(req), String(req.params.id))
      res.json(result)
    }),
  )

  return router
}
