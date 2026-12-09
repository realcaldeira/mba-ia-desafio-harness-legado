export type UserRole = 'customer' | 'agent' | 'admin'

export type TicketStatus = 'open' | 'in_progress' | 'resolved'

export type TicketCategory = 'billing' | 'technical' | 'account' | 'other'

export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent'

type TriageStatus = 'pending' | 'done' | 'failed'

export const TICKET_STATUSES: TicketStatus[] = ['open', 'in_progress', 'resolved']
export const TICKET_CATEGORIES: TicketCategory[] = ['billing', 'technical', 'account', 'other']
export const TICKET_PRIORITIES: TicketPriority[] = ['low', 'medium', 'high', 'urgent']

export interface Ticket {
  id: string
  title: string
  description: string
  status: TicketStatus
  category: TicketCategory | null
  priority: TicketPriority | null
  triageStatus: TriageStatus
  customerId: string
  assigneeId: string | null
  createdAt: Date
  updatedAt: Date
}

export interface CurrentUser {
  id: string
  role: UserRole
}

export interface PublicUser {
  id: string
  name: string
  email: string
  role: UserRole
}

export interface UserRecord extends PublicUser {
  passwordHash: string
  createdAt: Date
}

export interface TicketReply {
  id: string
  ticketId: string
  authorId: string
  body: string
  createdAt: Date
  author?: {
    id: string
    name: string
    role: UserRole
  }
}

export interface TicketAttachment {
  id: string
  ticketId: string
  uploaderId: string
  originalName: string
  storedName: string
  mimeType: string
  sizeBytes: number
  createdAt: Date
}

export interface TicketWithDetails extends Ticket {
  replies: TicketReply[]
  attachments: TicketAttachment[]
}

export interface UploadedFile {
  size: number
  mimetype: string
  originalname: string
  buffer: Buffer
}

export interface TicketStats {
  byStatus: Record<TicketStatus, number>
  byCategory: Record<TicketCategory | 'untriaged', number>
  byPriority: Record<TicketPriority | 'untriaged', number>
}

export function formatTicketRef(ticket: { id: string; title: string }): string {
  return `#${ticket.id.slice(0, 8)} (${ticket.title})`
}
