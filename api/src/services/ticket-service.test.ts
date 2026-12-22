import { beforeEach, describe, expect, it } from 'vitest'
import { AppError } from '../domain/errors'
import { CurrentUser, Ticket, TicketReply, TicketStats, UserRecord, formatTicketRef } from '../domain/ticket'
import { ReplyRepository } from '../repositories/reply-repository'
import { TicketFilter, TicketRepository, TicketUpdate } from '../repositories/ticket-repository'
import { NewUser, UserRepository } from '../repositories/user-repository'
import { TicketService } from './ticket-service'

class FakeTicketRepository implements TicketRepository {
  items: Ticket[] = []
  seq = 0

  async create(data: { title: string; description: string; customerId: string }) {
    this.seq++
    const now = new Date(2024, 0, 1, 0, 0, this.seq)
    const ticket: Ticket = {
      id: `ticket-${this.seq}`,
      title: data.title,
      description: data.description,
      status: 'open',
      category: null,
      priority: null,
      triageStatus: 'pending',
      customerId: data.customerId,
      assigneeId: null,
      createdAt: now,
      updatedAt: now,
    }
    this.items.push(ticket)
    return ticket
  }

  async findById(id: string) {
    return this.items.find((t) => t.id === id) || null
  }

  async findByIdWithDetails(id: string) {
    const ticket = await this.findById(id)
    return ticket ? { ...ticket, replies: [], attachments: [] } : null
  }

  async list(filter: TicketFilter, page: number, pageSize: number) {
    let items = this.items.filter(
      (t) => (!filter.customerId || t.customerId === filter.customerId) && (!filter.status || t.status === filter.status),
    )
    items = [...items].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length }
  }

  async update(id: string, data: TicketUpdate) {
    const ticket = this.items.find((t) => t.id === id)!
    Object.assign(ticket, data, { updatedAt: new Date() })
    return ticket
  }

  async getStats(): Promise<TicketStats> {
    return {
      byStatus: { open: 0, in_progress: 0, resolved: 0 },
      byCategory: { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 },
    }
  }
}

class FakeReplyRepository implements ReplyRepository {
  items: TicketReply[] = []

  async create(data: { ticketId: string; authorId: string; body: string }) {
    const reply: TicketReply = { id: `reply-${this.items.length + 1}`, ...data, createdAt: new Date() }
    this.items.push(reply)
    return reply
  }
}

class FakeUserRepository implements UserRepository {
  users: UserRecord[] = []

  async findById(id: string) {
    return this.users.find((u) => u.id === id) || null
  }

  async findByEmail(email: string) {
    return this.users.find((u) => u.email === email) || null
  }

  async create(data: NewUser): Promise<UserRecord> {
    const user: UserRecord = {
      id: `u${this.users.length + 1}`,
      name: data.name,
      email: data.email,
      passwordHash: data.passwordHash,
      role: data.role ?? 'customer',
      createdAt: new Date(),
    }
    this.users.push(user)
    return user
  }
}

const customer: CurrentUser = { id: 'c1', role: 'customer' }
const otherCustomer: CurrentUser = { id: 'c2', role: 'customer' }
const agent: CurrentUser = { id: 'a1', role: 'agent' }
const otherAgent: CurrentUser = { id: 'a2', role: 'agent' }
const admin: CurrentUser = { id: 'adm', role: 'admin' }

async function expectAppError(promise: Promise<unknown>, status: number, code: string) {
  let caught: unknown
  try {
    await promise
  } catch (err) {
    caught = err
  }
  expect(caught).toBeInstanceOf(AppError)
  if (caught instanceof AppError) {
    expect(caught.status).toBe(status)
    expect(caught.code).toBe(code)
  }
}

describe('TicketService', () => {
  let tickets: FakeTicketRepository
  let replies: FakeReplyRepository
  let users: FakeUserRepository
  let service: TicketService

  beforeEach(() => {
    tickets = new FakeTicketRepository()
    replies = new FakeReplyRepository()
    users = new FakeUserRepository()
    service = new TicketService(tickets, replies, users)
  })

  const valid = { title: 'Problema no app', description: 'O aplicativo fecha sozinho ao abrir' }

  it('cria chamado aberto e pendente de triagem', async () => {
    const ticket = await service.create(customer, valid)
    expect(ticket.status).toBe('open')
    expect(ticket.triageStatus).toBe('pending')
    expect(ticket.category).toBeNull()
    expect(ticket.priority).toBeNull()
    expect(ticket.customerId).toBe('c1')
  })

  it('não deixa atendente abrir chamado', async () => {
    await expectAppError(service.create(agent, valid), 403, 'forbidden')
  })

  it('valida título e descrição', async () => {
    await expectAppError(service.create(customer, { title: 'Oi', description: valid.description }), 422, 'validation_error')
    await expectAppError(service.create(customer, { title: valid.title, description: 'curta' }), 422, 'validation_error')
  })

  it('cliente só lista os próprios chamados', async () => {
    await service.create(customer, valid)
    await service.create(otherCustomer, valid)
    const result = await service.list(customer, {})
    expect(result.total).toBe(1)
    expect(result.items[0].customerId).toBe('c1')
    const all = await service.list(agent, {})
    expect(all.total).toBe(2)
    expect(all.pageSize).toBe(20)
  })

  it('recusa status repetido na query, como no legado', async () => {
    await expectAppError(service.list(agent, { status: ['open', 'resolved'] }), 422, 'validation_error')
  })

  it('cliente recebe 404 no chamado de outro cliente', async () => {
    const ticket = await service.create(otherCustomer, valid)
    await expectAppError(service.getById(customer, ticket.id), 404, 'not_found')
  })

  it('atendente assume chamado aberto', async () => {
    const ticket = await service.create(customer, valid)
    const updated = await service.assign(agent, ticket.id)
    expect(updated.status).toBe('in_progress')
    expect(updated.assigneeId).toBe('a1')
  })

  it('não assume chamado resolvido', async () => {
    const ticket = await service.create(customer, valid)
    await service.assign(agent, ticket.id)
    await service.resolve(agent, ticket.id)
    await expectAppError(service.assign(agent, ticket.id), 409, 'invalid_transition')
  })

  it('cliente não assume chamado', async () => {
    const ticket = await service.create(customer, valid)
    await expectAppError(service.assign(customer, ticket.id), 403, 'forbidden')
  })

  it('só quem assumiu resolve', async () => {
    const ticket = await service.create(customer, valid)
    await service.assign(agent, ticket.id)
    await expectAppError(service.resolve(otherAgent, ticket.id), 403, 'forbidden')
    const resolved = await service.resolve(admin, ticket.id)
    expect(resolved.status).toBe('resolved')
  })

  it('não resolve chamado que não está em andamento', async () => {
    const ticket = await service.create(customer, valid)
    await expectAppError(service.resolve(admin, ticket.id), 409, 'invalid_transition')
  })

  it('resposta do cliente reabre chamado resolvido mantendo o responsável', async () => {
    const ticket = await service.create(customer, valid)
    await service.assign(agent, ticket.id)
    await service.resolve(agent, ticket.id)
    await service.addReply(customer, ticket.id, { body: 'Voltou a acontecer' })
    const reopened = await tickets.findById(ticket.id)
    expect(reopened!.status).toBe('open')
    expect(reopened!.assigneeId).toBe('a1')
  })

  it('resposta do atendente não reabre', async () => {
    const ticket = await service.create(customer, valid)
    await service.assign(agent, ticket.id)
    await service.resolve(agent, ticket.id)
    await service.addReply(agent, ticket.id, { body: 'Qualquer coisa, estamos aqui' })
    expect((await tickets.findById(ticket.id))!.status).toBe('resolved')
  })

  it('não aceita resposta vazia', async () => {
    const ticket = await service.create(customer, valid)
    await expectAppError(service.addReply(customer, ticket.id, { body: '' }), 422, 'validation_error')
    expect(replies.items).toHaveLength(0)
  })

  it('formata a referência do chamado', () => {
    expect(formatTicketRef({ id: 'abcdef123456', title: 'Teste' })).toBe('#abcdef12 (Teste)')
  })

  it('gera sugestão de resposta para atendente usando nome do cliente', async () => {
    const createdCustomer = await users.create({ name: 'Carlos', email: 'carlos@x.com', passwordHash: 'hash' })
    const ticket = await service.create({ id: createdCustomer.id, role: 'customer' }, valid)
    const result = await service.suggestReply(agent, ticket.id)
    expect(result.suggestion).toContain('Carlos')
    expect(result.suggestion).toContain(valid.title)
  })
})
