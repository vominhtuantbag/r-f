import {
  getSupabase,
  isSupabaseMockMode,
  subscribeLandingLeads,
  subscribeSupportTickets,
} from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { canUseAppSettings } from './appSettingsRepo';

/* ─── Tickets ─── */

export type TicketStatus =
  | 'waiting_us'
  | 'waiting_rider'
  | 'new'
  | 'assigned'
  | 'in_progress'
  | 'escalated'
  | 'resolved';

export type TicketTopic = 'general' | 'food' | 'ride';

export interface SupportTicket {
  id: string;
  code: string;
  topic: TicketTopic;
  topicRef: string | null;
  riderName: string;
  riderPhone: string | null;
  status: TicketStatus;
  agentName: string | null;
  lastActivityAt: string;
  openedAt: string;
  overdueFirstReply: boolean;
  subject: string;
  messages: Array<{ id: string; from: 'rider' | 'agent'; body: string; at: string }>;
}

/** DB enum: open | pending | escalated | resolved | closed */
type DbTicketStatus = 'open' | 'pending' | 'escalated' | 'resolved' | 'closed';

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  waiting_us: 'Chờ ta phản hồi',
  waiting_rider: 'Chờ khách phản hồi',
  new: 'Mới tiếp nhận',
  assigned: 'Đã phân công',
  in_progress: 'Đang xử lý',
  escalated: 'Chuyển cấp',
  resolved: 'Đã giải quyết',
};

export function ticketTopicLabel(t: SupportTicket): string {
  if (t.topic === 'food') return `Hỗ trợ đơn đồ ăn ${t.topicRef ?? ''}`.trim();
  if (t.topic === 'ride') return `Hỗ trợ chuyến xe ${t.topicRef ?? ''}`.trim();
  return 'Hỗ trợ chung';
}

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString();
}

function hoursAgo(n: number): string {
  return new Date(Date.now() - n * 3600000).toISOString();
}

const ticketSeed: SupportTicket[] = [
  {
    id: 't1',
    code: 'SUP-RLAAF38W',
    topic: 'general',
    topicRef: null,
    riderName: 'Nguyễn Minh',
    riderPhone: '09••••••••34',
    status: 'waiting_us',
    agentName: null,
    lastActivityAt: daysAgo(4),
    openedAt: daysAgo(4),
    overdueFirstReply: true,
    subject: 'Không nhận được mã khuyến mãi',
    messages: [
      {
        id: 'm1',
        from: 'rider',
        body: 'Em không nhận được mã WELCOME50 sau khi đăng ký.',
        at: daysAgo(4),
      },
    ],
  },
  {
    id: 't2',
    code: 'SUP-FOOD9K2A',
    topic: 'food',
    topicRef: '#931580',
    riderName: 'Trần Thị Hoa',
    riderPhone: '09••••••••12',
    status: 'in_progress',
    agentName: 'Nhân viên hỗ trợ',
    lastActivityAt: daysAgo(1),
    openedAt: daysAgo(2),
    overdueFirstReply: false,
    subject: 'Thiếu món trong đơn',
    messages: [
      {
        id: 'm1',
        from: 'rider',
        body: 'Đơn #931580 thiếu 1 phần nước.',
        at: daysAgo(2),
      },
      {
        id: 'm2',
        from: 'agent',
        body: 'Xin chào, bên em đang kiểm tra với quán ạ.',
        at: daysAgo(1),
      },
    ],
  },
  {
    id: 't3',
    code: 'SUP-RIDE246X',
    topic: 'ride',
    topicRef: '#246',
    riderName: 'Lê Quốc Anh',
    riderPhone: '09••••••••88',
    status: 'escalated',
    agentName: 'Nhân viên hỗ trợ',
    lastActivityAt: hoursAgo(6),
    openedAt: daysAgo(1),
    overdueFirstReply: false,
    subject: 'Tài xế hủy giữa chừng',
    messages: [
      {
        id: 'm1',
        from: 'rider',
        body: 'Tài xế hủy chuyến sau khi đã đến điểm đón.',
        at: daysAgo(1),
      },
    ],
  },
  {
    id: 't4',
    code: 'SUP-NEW001A',
    topic: 'general',
    topicRef: null,
    riderName: 'Phạm Thu Hà',
    riderPhone: '09••••••••21',
    status: 'new',
    agentName: null,
    lastActivityAt: hoursAgo(2),
    openedAt: hoursAgo(2),
    overdueFirstReply: false,
    subject: 'Hỏi về phí chờ',
    messages: [
      { id: 'm1', from: 'rider', body: 'Phí chờ được tính thế nào ạ?', at: hoursAgo(2) },
    ],
  },
  {
    id: 't5',
    code: 'SUP-ASN77B',
    topic: 'ride',
    topicRef: '#512',
    riderName: 'Hoàng Đức',
    riderPhone: '09••••••••09',
    status: 'assigned',
    agentName: 'Max Koot',
    lastActivityAt: hoursAgo(8),
    openedAt: daysAgo(3),
    overdueFirstReply: false,
    subject: 'Quên đồ trên xe',
    messages: [
      {
        id: 'm1',
        from: 'rider',
        body: 'Em quên balo trên xe chuyến #512.',
        at: daysAgo(3),
      },
    ],
  },
  {
    id: 't6',
    code: 'SUP-WAIT55',
    topic: 'food',
    topicRef: '#440',
    riderName: 'Vũ Lan',
    riderPhone: '09••••••••66',
    status: 'waiting_rider',
    agentName: 'Nhân viên hỗ trợ',
    lastActivityAt: daysAgo(5),
    openedAt: daysAgo(6),
    overdueFirstReply: false,
    subject: 'Yêu cầu hoàn tiền',
    messages: [
      {
        id: 'm1',
        from: 'agent',
        body: 'Anh/chị vui lòng gửi ảnh xác nhận đơn hàng giúp em.',
        at: daysAgo(5),
      },
    ],
  },
  {
    id: 't7',
    code: 'SUP-DONE12',
    topic: 'general',
    topicRef: null,
    riderName: 'Đỗ Khoa',
    riderPhone: '09••••••••41',
    status: 'resolved',
    agentName: 'Support Agent',
    lastActivityAt: daysAgo(14),
    openedAt: daysAgo(20),
    overdueFirstReply: false,
    subject: 'Đã hoàn tiền thành công',
    messages: [
      {
        id: 'm1',
        from: 'agent',
        body: 'Đã hoàn 50.000 đ vào ví của bạn.',
        at: daysAgo(14),
      },
    ],
  },
];

let ticketStore = ticketSeed.map((t) => ({
  ...t,
  messages: t.messages.map((m) => ({ ...m })),
}));

function profileName(first: string | null | undefined, last: string | null | undefined): string {
  const name = `${last ?? ''} ${first ?? ''}`.trim();
  return name || 'Khách hàng';
}

function relatedToTopic(
  relatedType: string | null,
  relatedId: string | null,
): { topic: TicketTopic; topicRef: string | null } {
  if (relatedType === 'food_order') {
    return { topic: 'food', topicRef: relatedId ? `#${relatedId.slice(0, 8)}` : null };
  }
  if (relatedType === 'ride') {
    return { topic: 'ride', topicRef: relatedId ? `#${relatedId.slice(0, 8)}` : null };
  }
  return { topic: 'general', topicRef: null };
}

function dbStatusToUi(
  status: string,
  assigneeId: string | null,
  hasAgentReply: boolean,
): TicketStatus {
  if (status === 'resolved' || status === 'closed') return 'resolved';
  if (status === 'escalated') return 'escalated';
  if (status === 'pending') return hasAgentReply ? 'waiting_rider' : 'in_progress';
  // open
  if (assigneeId) return hasAgentReply ? 'in_progress' : 'assigned';
  return hasAgentReply ? 'waiting_rider' : 'new';
}

function uiStatusToDb(status: TicketStatus): DbTicketStatus {
  switch (status) {
    case 'resolved':
      return 'resolved';
    case 'escalated':
      return 'escalated';
    case 'waiting_rider':
    case 'in_progress':
      return 'pending';
    case 'waiting_us':
    case 'new':
    case 'assigned':
    default:
      return 'open';
  }
}

type TicketRow = {
  id: string;
  code: string;
  user_id: string;
  assignee_id: string | null;
  subject: string;
  status: string;
  priority: string;
  related_type: string | null;
  related_id: string | null;
  refund_status: string;
  refund_amount_minor: number | null;
  created_at: string;
  updated_at: string;
};

type MessageRow = {
  id: string;
  ticket_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

type ProfileLite = {
  id: string;
  first_name: string;
  last_name: string;
  phone: string | null;
};

async function loadProfilesByIds(ids: string[]): Promise<Map<string, ProfileLite>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const map = new Map<string, ProfileLite>();
  if (!unique.length) return map;
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('id, first_name, last_name, phone')
    .in('id', unique);
  if (error) {
    console.warn('[support] profiles', error.message);
    return map;
  }
  for (const row of data ?? []) {
    map.set(String(row.id), {
      id: String(row.id),
      first_name: String(row.first_name ?? ''),
      last_name: String(row.last_name ?? ''),
      phone: row.phone == null ? null : String(row.phone),
    });
  }
  return map;
}

function mapDbTicket(
  row: TicketRow,
  messages: MessageRow[],
  profiles: Map<string, ProfileLite>,
): SupportTicket {
  const user = profiles.get(row.user_id);
  const assignee = row.assignee_id ? profiles.get(row.assignee_id) : undefined;
  const sorted = [...messages].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
  const hasAgentReply = sorted.some((m) => m.sender_id !== row.user_id);
  const uiStatus = dbStatusToUi(row.status, row.assignee_id, hasAgentReply);
  const openedAt = String(row.created_at);
  const lastActivityAt = sorted.length
    ? String(sorted[sorted.length - 1]!.created_at)
    : String(row.updated_at || row.created_at);
  const ageMs = Date.now() - new Date(openedAt).getTime();
  const overdueFirstReply =
    !hasAgentReply &&
    (row.status === 'open' || uiStatus === 'new' || uiStatus === 'waiting_us') &&
    ageMs > 15 * 60 * 1000;
  const { topic, topicRef } = relatedToTopic(row.related_type, row.related_id);

  return {
    id: String(row.id),
    code: String(row.code),
    topic,
    topicRef,
    riderName: profileName(user?.first_name, user?.last_name),
    riderPhone: user?.phone ?? null,
    status: overdueFirstReply && uiStatus === 'new' ? 'waiting_us' : uiStatus,
    agentName: assignee ? profileName(assignee.first_name, assignee.last_name) : null,
    lastActivityAt,
    openedAt,
    overdueFirstReply,
    subject: String(row.subject),
    messages: sorted.map((m) => ({
      id: String(m.id),
      from: m.sender_id === row.user_id ? ('rider' as const) : ('agent' as const),
      body: String(m.body),
      at: String(m.created_at),
    })),
  };
}

async function loadDbTickets(ticketId?: string): Promise<SupportTicket[]> {
  const sb = getSupabase();
  let query = sb
    .from('support_tickets')
    .select(
      'id, code, user_id, assignee_id, subject, status, priority, related_type, related_id, refund_status, refund_amount_minor, created_at, updated_at',
    )
    .order('updated_at', { ascending: false })
    .limit(200);
  if (ticketId) query = query.eq('id', ticketId);

  const { data: tickets, error } = await query;
  if (error) throw new Error(`Không tải ticket hỗ trợ: ${error.message}`);
  const rows = (tickets ?? []) as TicketRow[];
  if (!rows.length) return [];

  const ids = rows.map((t) => t.id);
  const { data: msgData, error: msgErr } = await sb
    .from('support_messages')
    .select('id, ticket_id, sender_id, body, created_at')
    .in('ticket_id', ids)
    .order('created_at', { ascending: true });
  if (msgErr) throw new Error(`Không tải tin nhắn hỗ trợ: ${msgErr.message}`);
  const messages = (msgData ?? []) as MessageRow[];

  const profileIds = [
    ...rows.map((t) => t.user_id),
    ...rows.map((t) => t.assignee_id).filter(Boolean) as string[],
    ...messages.map((m) => m.sender_id),
  ];
  const profiles = await loadProfilesByIds(profileIds);

  const byTicket = new Map<string, MessageRow[]>();
  for (const m of messages) {
    const list = byTicket.get(m.ticket_id) ?? [];
    list.push(m);
    byTicket.set(m.ticket_id, list);
  }

  return rows.map((row) => mapDbTicket(row, byTicket.get(row.id) ?? [], profiles));
}

async function loadLandingLeadTickets(): Promise<SupportTicket[]> {
  if (!canUseAppSettings()) return [];
  try {
    const { data, error } = await getSupabase()
      .from('landing_leads')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error || !data) return [];
    return data.map((row) => ({
      id: `lead-${row.id}`,
      code: `LEAD-${row.id.slice(0, 8).toUpperCase()}`,
      topic: 'general' as const,
      topicRef: row.topic,
      riderName: row.name,
      riderPhone: row.phone,
      status: row.status === 'resolved' ? ('resolved' as const) : ('new' as const),
      agentName: null,
      lastActivityAt: row.updated_at || row.created_at,
      openedAt: row.created_at,
      overdueFirstReply: row.status === 'new',
      subject: `Liên hệ Landing: ${row.message.slice(0, 80)}`,
      messages: [
        {
          id: `lead-msg-${row.id}`,
          from: 'rider' as const,
          body: [
            row.message,
            row.email ? `Email: ${row.email}` : null,
            row.phone ? `SĐT: ${row.phone}` : null,
          ]
            .filter(Boolean)
            .join('\n'),
          at: row.created_at,
        },
      ],
    }));
  } catch {
    return [];
  }
}

function sortByActivity(a: SupportTicket, b: SupportTicket): number {
  return new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime();
}

export async function loadTickets(): Promise<SupportTicket[]> {
  const leads = await loadLandingLeadTickets();
  if (isSupabaseMockMode()) {
    return [...leads, ...ticketStore].sort(sortByActivity);
  }
  const dbTickets = await loadDbTickets();
  return [...leads, ...dbTickets].sort(sortByActivity);
}

/** Realtime: support tickets + landing leads appear in Admin support inbox. */
export function subscribeSupportInbox(onChange: () => void): () => void {
  if (isSupabaseMockMode()) return () => undefined;
  if (!canUseAppSettings()) return () => undefined;
  const leadSub = subscribeLandingLeads(() => onChange());
  const ticketSub = subscribeSupportTickets(() => onChange());
  return () => {
    void leadSub.unsubscribe();
    void ticketSub.unsubscribe();
  };
}

export async function getTicket(id: string): Promise<SupportTicket | null> {
  if (id.startsWith('lead-')) {
    const leads = await loadLandingLeadTickets();
    return leads.find((t) => t.id === id) ?? null;
  }
  if (isSupabaseMockMode()) {
    return ticketStore.find((t) => t.id === id) ?? null;
  }
  const rows = await loadDbTickets(id);
  return rows[0] ?? null;
}

function isLeadId(id: string): boolean {
  return id.startsWith('lead-');
}

function leadUuid(id: string): string {
  return id.slice('lead-'.length);
}

export async function resolveTicket(id: string): Promise<void> {
  assertMockWritable();
  if (isLeadId(id)) {
    if (canUseAppSettings()) {
      const { error } = await getSupabase()
        .from('landing_leads')
        .update({ status: 'resolved', updated_at: new Date().toISOString() })
        .eq('id', leadUuid(id));
      if (error) throw new Error(`Không giải quyết lead: ${error.message}`);
      return;
    }
    throw new Error('Không tìm thấy ticket.');
  }
  if (!isSupabaseMockMode()) {
    const { error } = await getSupabase()
      .from('support_tickets')
      .update({ status: 'resolved' })
      .eq('id', id);
    if (error) throw new Error(`Không giải quyết ticket: ${error.message}`);
    return;
  }
  const idx = ticketStore.findIndex((t) => t.id === id);
  if (idx < 0) throw new Error('Không tìm thấy ticket.');
  ticketStore[idx] = {
    ...ticketStore[idx]!,
    status: 'resolved',
    lastActivityAt: new Date().toISOString(),
  };
}

export async function closeTicket(id: string): Promise<void> {
  assertMockWritable();
  if (isLeadId(id)) {
    await resolveTicket(id);
    return;
  }
  if (!isSupabaseMockMode()) {
    const { error } = await getSupabase()
      .from('support_tickets')
      .update({ status: 'closed' })
      .eq('id', id);
    if (error) throw new Error(`Không đóng ticket: ${error.message}`);
    return;
  }
  const idx = ticketStore.findIndex((t) => t.id === id);
  if (idx < 0) throw new Error('Không tìm thấy ticket.');
  ticketStore[idx] = {
    ...ticketStore[idx]!,
    status: 'resolved',
    lastActivityAt: new Date().toISOString(),
  };
}

export async function assignTicket(id: string, assigneeId: string | null): Promise<void> {
  assertMockWritable();
  if (isLeadId(id)) {
    throw new Error('Lead Landing không hỗ trợ phân công nhân viên.');
  }
  if (!isSupabaseMockMode()) {
    const patch: { assignee_id: string | null; status?: DbTicketStatus } = {
      assignee_id: assigneeId,
    };
    if (assigneeId) patch.status = 'open';
    const { error } = await getSupabase().from('support_tickets').update(patch).eq('id', id);
    if (error) throw new Error(`Không phân công ticket: ${error.message}`);
    return;
  }
  const idx = ticketStore.findIndex((t) => t.id === id);
  if (idx < 0) throw new Error('Không tìm thấy ticket.');
  const agent = assigneeId
    ? agentStore.find((a) => a.id === assigneeId)?.name ?? 'Nhân viên hỗ trợ'
    : null;
  ticketStore[idx] = {
    ...ticketStore[idx]!,
    agentName: agent,
    status: assigneeId ? 'assigned' : 'new',
    lastActivityAt: new Date().toISOString(),
  };
}

export async function updateTicketStatus(id: string, status: TicketStatus): Promise<void> {
  assertMockWritable();
  if (status === 'resolved') {
    await resolveTicket(id);
    return;
  }
  if (isLeadId(id)) {
    throw new Error('Lead Landing chỉ hỗ trợ đánh dấu đã giải quyết.');
  }
  if (!isSupabaseMockMode()) {
    const { error } = await getSupabase()
      .from('support_tickets')
      .update({ status: uiStatusToDb(status) })
      .eq('id', id);
    if (error) throw new Error(`Không cập nhật trạng thái ticket: ${error.message}`);
    return;
  }
  const idx = ticketStore.findIndex((t) => t.id === id);
  if (idx < 0) throw new Error('Không tìm thấy ticket.');
  ticketStore[idx] = {
    ...ticketStore[idx]!,
    status,
    lastActivityAt: new Date().toISOString(),
  };
}

export async function createTicket(input: {
  userId: string;
  subject: string;
  body?: string;
  relatedType?: 'ride' | 'food_order' | 'wallet' | 'other' | null;
  relatedId?: string | null;
  priority?: string;
}): Promise<SupportTicket> {
  assertMockWritable();
  const subject = input.subject.trim();
  if (!subject) throw new Error('Vui lòng nhập tiêu đề ticket.');
  if (!input.userId) throw new Error('Thiếu người dùng của ticket.');

  if (!isSupabaseMockMode()) {
    const code = `SUP-${Date.now().toString(36).toUpperCase()}`;
    const { data, error } = await getSupabase()
      .from('support_tickets')
      .insert({
        code,
        user_id: input.userId,
        subject,
        status: 'open',
        priority: input.priority ?? 'normal',
        related_type: input.relatedType ?? null,
        related_id: input.relatedId ?? null,
      })
      .select(
        'id, code, user_id, assignee_id, subject, status, priority, related_type, related_id, refund_status, refund_amount_minor, created_at, updated_at',
      )
      .maybeSingle();
    if (error) throw new Error(`Không tạo ticket: ${error.message}`);
    if (!data) throw new Error('Không tạo được ticket.');

    if (input.body?.trim()) {
      const { data: auth } = await getSupabase().auth.getUser();
      const senderId = auth.user?.id ?? input.userId;
      const { error: msgErr } = await getSupabase().from('support_messages').insert({
        ticket_id: data.id,
        sender_id: senderId,
        body: input.body.trim(),
      });
      if (msgErr) console.warn('[support] message insert', msgErr.message);
    }

    const rows = await loadDbTickets(String(data.id));
    if (!rows[0]) throw new Error('Không tải được ticket vừa tạo.');
    return rows[0];
  }

  const now = new Date().toISOString();
  const row: SupportTicket = {
    id: `t-${Date.now()}`,
    code: `SUP-${Date.now().toString(36).toUpperCase()}`,
    topic:
      input.relatedType === 'food_order'
        ? 'food'
        : input.relatedType === 'ride'
          ? 'ride'
          : 'general',
    topicRef: input.relatedId ? `#${input.relatedId.slice(0, 8)}` : null,
    riderName: 'Khách hàng',
    riderPhone: null,
    status: 'new',
    agentName: null,
    lastActivityAt: now,
    openedAt: now,
    overdueFirstReply: false,
    subject,
    messages: input.body?.trim()
      ? [{ id: `m-${Date.now()}`, from: 'rider', body: input.body.trim(), at: now }]
      : [],
  };
  ticketStore = [row, ...ticketStore];
  return row;
}

/* ─── Canned replies ─── */

export interface CannedReply {
  id: string;
  title: string;
  body: string;
  showInReplyBox: boolean;
  createdAt: string;
  updatedAt: string;
}

export const CANNED_BODY_MAX = 5000;

let cannedStore: CannedReply[] = [];

export async function loadCannedReplies(): Promise<CannedReply[]> {
  return [...cannedStore].sort((a, b) => a.title.localeCompare(b.title, 'vi'));
}

export async function saveCannedReply(input: {
  title: string;
  body: string;
  showInReplyBox: boolean;
}, editId?: string | null): Promise<CannedReply> {
  const title = input.title.trim();
  if (!title) throw new Error('Vui lòng nhập tiêu đề.');
  if (input.body.length > CANNED_BODY_MAX) {
    throw new Error(`Nội dung tối đa ${CANNED_BODY_MAX.toLocaleString('vi-VN')} ký tự.`);
  }
  assertMockWritable();
  const now = new Date().toISOString();
  if (editId) {
    const idx = cannedStore.findIndex((c) => c.id === editId);
    if (idx < 0) throw new Error('Không tìm thấy câu trả lời mẫu.');
    const next = {
      ...cannedStore[idx]!,
      title,
      body: input.body,
      showInReplyBox: input.showInReplyBox,
      updatedAt: now,
    };
    cannedStore[idx] = next;
    return next;
  }
  const row: CannedReply = {
    id: `cr-${Date.now()}`,
    title,
    body: input.body,
    showInReplyBox: input.showInReplyBox,
    createdAt: now,
    updatedAt: now,
  };
  cannedStore = [...cannedStore, row];
  return row;
}

export async function deleteCannedReply(id: string): Promise<void> {
  assertMockWritable();
  cannedStore = cannedStore.filter((c) => c.id !== id);
}

/* ─── Support agents ─── */

export type SupportAgentRole = 'support' | 'dispatcher' | 'admin';

export interface SupportAgent {
  id: string;
  name: string;
  email: string;
  role: SupportAgentRole;
  maxRefundMinor: number | null;
  canRefund: boolean;
  isActive: boolean;
  note: string;
  createdAt: string;
}

export interface SupportAgentInput {
  name: string;
  email: string;
  password: string;
  role: SupportAgentRole;
  maxRefundMinor: number | null;
  canRefund: boolean;
  isActive: boolean;
  note: string;
}

export const AGENT_ROLE_LABELS: Record<SupportAgentRole, string> = {
  support: 'Nhân viên hỗ trợ',
  dispatcher: 'Điều phối viên',
  admin: 'Quản trị viên',
};

const agentSeed: SupportAgent[] = [
  {
    id: 'sa-1',
    name: 'Max Koot',
    email: 'maxkoot9@gmail.com',
    role: 'support',
    maxRefundMinor: 100_000,
    canRefund: true,
    isActive: true,
    note: '',
    createdAt: daysAgo(40),
  },
  {
    id: 'sa-2',
    name: 'Nhân viên hỗ trợ',
    email: 'support@demo.local',
    role: 'support',
    maxRefundMinor: 500_000,
    canRefund: true,
    isActive: true,
    note: 'Tài khoản demo',
    createdAt: daysAgo(90),
  },
];

let agentStore = agentSeed.map((a) => ({ ...a }));

function assertMockWritable(): void {
  assertAdminWritable();
}

export function shortInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || '??';
}

export function formatRefundLimit(a: SupportAgent): string {
  if (!a.canRefund || a.maxRefundMinor == null) return 'Không cấp quyền hoàn tiền';
  return `Tối đa ${new Intl.NumberFormat('vi-VN').format(a.maxRefundMinor)} đ`;
}

export async function loadSupportAgents(): Promise<SupportAgent[]> {
  return [...agentStore].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

export async function getSupportAgent(id: string): Promise<SupportAgent | null> {
  return agentStore.find((a) => a.id === id) ?? null;
}

export async function saveSupportAgent(
  input: SupportAgentInput,
  editId?: string | null,
): Promise<SupportAgent> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name) throw new Error('Vui lòng nhập họ và tên.');
  if (!email || !email.includes('@')) throw new Error('Email không hợp lệ.');
  if (!editId && !input.password.trim()) throw new Error('Vui lòng nhập mật khẩu.');
  if (input.password && input.password.length < 6) {
    throw new Error('Mật khẩu phải có ít nhất 6 ký tự.');
  }
  const dup = agentStore.find((a) => a.email === email && a.id !== editId);
  if (dup) throw new Error('Email đã tồn tại.');

  assertMockWritable();
  if (editId) {
    const idx = agentStore.findIndex((a) => a.id === editId);
    if (idx < 0) throw new Error('Không tìm thấy nhân viên hỗ trợ.');
    const next: SupportAgent = {
      ...agentStore[idx]!,
      name,
      email,
      role: input.role,
      maxRefundMinor: input.canRefund ? input.maxRefundMinor : null,
      canRefund: input.canRefund,
      isActive: input.isActive,
      note: input.note.trim(),
    };
    agentStore[idx] = next;
    return next;
  }

  const row: SupportAgent = {
    id: `sa-${Date.now()}`,
    name,
    email,
    role: input.role,
    maxRefundMinor: input.canRefund ? input.maxRefundMinor : null,
    canRefund: input.canRefund,
    isActive: input.isActive,
    note: input.note.trim(),
    createdAt: new Date().toISOString(),
  };
  agentStore = [...agentStore, row];
  return row;
}

export async function deleteSupportAgent(id: string): Promise<void> {
  assertMockWritable();
  agentStore = agentStore.filter((a) => a.id !== id);
}

export interface ResponseTargets {
  firstReplyMinutes: number;
  resolveHours: number;
}

let responseTargets: ResponseTargets = {
  firstReplyMinutes: 15,
  resolveHours: 24,
};

export async function loadResponseTargets(): Promise<ResponseTargets> {
  return { ...responseTargets };
}

export async function saveResponseTargets(input: ResponseTargets): Promise<ResponseTargets> {
  assertMockWritable();
  if (input.firstReplyMinutes < 1) throw new Error('Thời gian phản hồi đầu phải từ 1 phút.');
  if (input.resolveHours < 1) throw new Error('Thời gian giải quyết phải từ 1 giờ.');
  responseTargets = { ...input };
  return { ...responseTargets };
}
