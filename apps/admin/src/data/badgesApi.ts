import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';

export type BadgeType =
  | 'milestone'
  | 'specialty'
  | 'performance'
  | 'quality'
  | 'consistency';

export type ConditionField =
  | 'total_rides'
  | 'total_food_orders'
  | 'consecutive_days_active'
  | 'total_earnings'
  | 'level'
  | 'xp_points'
  | 'rating'
  | 'average_rating'
  | 'weekly_rides'
  | 'monthly_rides'
  | 'recent_average_rating';

export type ConditionOperator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte';
export type LogicOperator = 'and' | 'or';

export interface BadgeCondition {
  id: string;
  field: ConditionField | '';
  operator: ConditionOperator;
  value: string;
}

export interface BadgeRequirements {
  logic: LogicOperator;
  conditions: BadgeCondition[];
}

export interface AdminBadge {
  id: string;
  key: string;
  name: string;
  description: string;
  type: BadgeType;
  xpReward: number;
  sortOrder: number;
  isActive: boolean;
  iconDataUrl: string | null;
  requirements: BadgeRequirements;
  createdAt: string;
  updatedAt: string;
}

export interface BadgeInput {
  key: string;
  name: string;
  description: string;
  type: BadgeType;
  xpReward: number;
  sortOrder: number;
  isActive: boolean;
  iconDataUrl: string | null;
  requirements: BadgeRequirements;
}

export const BADGE_TYPE_LABELS: Record<BadgeType, string> = {
  milestone: 'Mốc thành tựu',
  specialty: 'Chuyên môn',
  performance: 'Hiệu suất',
  quality: 'Chất lượng',
  consistency: 'Chuyên cần',
};

export const CONDITION_FIELD_LABELS: Record<ConditionField, string> = {
  total_rides: 'Tổng chuyến xe',
  total_food_orders: 'Tổng đơn đồ ăn',
  consecutive_days_active: 'Số ngày hoạt động liên tiếp',
  total_earnings: 'Tổng thu nhập',
  level: 'Cấp bậc',
  xp_points: 'Điểm XP',
  rating: 'Đánh giá',
  average_rating: 'Điểm đánh giá trung bình',
  weekly_rides: 'Số chuyến theo tuần',
  monthly_rides: 'Số chuyến theo tháng',
  recent_average_rating: 'Điểm đánh giá trung bình gần đây (100 chuyến)',
};

export const CONDITION_OPERATOR_LABELS: Record<ConditionOperator, string> = {
  eq: 'Bằng (==)',
  neq: 'Khác (!=)',
  gt: 'Lớn hơn (>)',
  gte: 'Lớn hơn hoặc bằng (>=)',
  lt: 'Nhỏ hơn (<)',
  lte: 'Nhỏ hơn hoặc bằng (<=)',
};

export const LOGIC_OPERATOR_LABELS: Record<LogicOperator, string> = {
  and: 'AND (tất cả điều kiện phải đúng)',
  or: 'OR (chỉ cần một điều kiện đúng)',
};

const BADGE_SELECT =
  'id, slug, name, description, icon_url, xp_reward, criteria_key, criteria_threshold, is_active';

type BadgeRow = {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon_url: string | null;
  xp_reward: number;
  criteria_key: string;
  criteria_threshold: number;
  is_active: boolean;
};

/** DB seed keys ↔ Admin ConditionField */
const CRITERIA_TO_FIELD: Record<string, ConditionField> = {
  trips_completed: 'total_rides',
  deliveries_completed: 'total_food_orders',
  rating_avg: 'average_rating',
  total_rides: 'total_rides',
  total_food_orders: 'total_food_orders',
  consecutive_days_active: 'consecutive_days_active',
  total_earnings: 'total_earnings',
  level: 'level',
  xp_points: 'xp_points',
  rating: 'rating',
  average_rating: 'average_rating',
  weekly_rides: 'weekly_rides',
  monthly_rides: 'monthly_rides',
  recent_average_rating: 'recent_average_rating',
};

const FIELD_TO_CRITERIA: Partial<Record<ConditionField, string>> = {
  total_rides: 'trips_completed',
  total_food_orders: 'deliveries_completed',
  average_rating: 'rating_avg',
  rating: 'rating_avg',
};

function cond(
  field: ConditionField,
  operator: ConditionOperator,
  value: string,
  i: number,
): BadgeCondition {
  return { id: `c-${i}`, field, operator, value };
}

function badge(
  partial: Omit<AdminBadge, 'requirements' | 'createdAt' | 'updatedAt' | 'iconDataUrl'> & {
    requirements: BadgeRequirements;
  },
): AdminBadge {
  return {
    ...partial,
    iconDataUrl: null,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  };
}

const seed: AdminBadge[] = [
  badge({
    id: 'badge-first-ride',
    key: 'chuyen_dau_tien',
    name: 'Chuyến đi đầu tiên',
    description: 'Hoàn thành chuyến xe đầu tiên trên nền tảng',
    type: 'milestone',
    xpReward: 50,
    sortOrder: 1,
    isActive: true,
    requirements: {
      logic: 'and',
      conditions: [cond('total_rides', 'gte', '1', 1)],
    },
  }),
  badge({
    id: 'badge-10-rides',
    key: 'muoi_chuyen',
    name: '10 chuyến',
    description: 'Hoàn thành 10 chuyến xe',
    type: 'milestone',
    xpReward: 100,
    sortOrder: 2,
    isActive: true,
    requirements: {
      logic: 'and',
      conditions: [cond('total_rides', 'gte', '10', 1)],
    },
  }),
  badge({
    id: 'badge-100-rides',
    key: 'tram_chuyen',
    name: '100 chuyến',
    description: 'Hoàn thành 100 chuyến xe',
    type: 'milestone',
    xpReward: 500,
    sortOrder: 3,
    isActive: true,
    requirements: {
      logic: 'and',
      conditions: [cond('total_rides', 'gte', '100', 1)],
    },
  }),
  badge({
    id: 'badge-food-pro',
    key: 'shipper_vang',
    name: 'Shipper vàng',
    description: 'Giao 50 đơn đồ ăn thành công',
    type: 'specialty',
    xpReward: 500,
    sortOrder: 4,
    isActive: true,
    requirements: {
      logic: 'and',
      conditions: [cond('total_food_orders', 'gte', '50', 1)],
    },
  }),
  badge({
    id: 'badge-week-star',
    key: 'ngoi_sao_tuan',
    name: 'Ngôi sao tuần',
    description: 'Hoàn thành nhiều chuyến trong tuần',
    type: 'performance',
    xpReward: 200,
    sortOrder: 5,
    isActive: true,
    requirements: {
      logic: 'and',
      conditions: [cond('weekly_rides', 'gte', '20', 1)],
    },
  }),
  badge({
    id: 'badge-month-hero',
    key: 'anh_hung_thang',
    name: 'Anh hùng tháng',
    description: 'Đạt mốc chuyến cao trong tháng',
    type: 'performance',
    xpReward: 1000,
    sortOrder: 6,
    isActive: true,
    requirements: {
      logic: 'and',
      conditions: [cond('monthly_rides', 'gte', '80', 1)],
    },
  }),
  badge({
    id: 'badge-5-star',
    key: 'nam_sao',
    name: '5 sao xuất sắc',
    description: 'Duy trì điểm đánh giá trung bình cao',
    type: 'quality',
    xpReward: 300,
    sortOrder: 7,
    isActive: true,
    requirements: {
      logic: 'and',
      conditions: [cond('average_rating', 'gte', '4.8', 1)],
    },
  }),
  badge({
    id: 'badge-recent-quality',
    key: 'chat_luong_gan_day',
    name: 'Chất lượng gần đây',
    description: 'Điểm trung bình cao trên 100 chuyến gần nhất',
    type: 'quality',
    xpReward: 400,
    sortOrder: 8,
    isActive: true,
    requirements: {
      logic: 'and',
      conditions: [cond('recent_average_rating', 'gte', '4.7', 1)],
    },
  }),
  badge({
    id: 'badge-streak-7',
    key: 'bay_ngay_lien_tuc',
    name: '7 ngày liên tục',
    description: 'Hoạt động liên tiếp 7 ngày',
    type: 'consistency',
    xpReward: 200,
    sortOrder: 9,
    isActive: true,
    requirements: {
      logic: 'and',
      conditions: [cond('consecutive_days_active', 'gte', '7', 1)],
    },
  }),
  badge({
    id: 'badge-streak-30',
    key: 'ba_muoi_ngay',
    name: '30 ngày chuyên cần',
    description: 'Hoạt động liên tiếp 30 ngày',
    type: 'consistency',
    xpReward: 800,
    sortOrder: 10,
    isActive: true,
    requirements: {
      logic: 'and',
      conditions: [cond('consecutive_days_active', 'gte', '30', 1)],
    },
  }),
  badge({
    id: 'badge-earner',
    key: 'thu_nhap_cao',
    name: 'Thu nhập cao',
    description: 'Đạt mốc tổng thu nhập trên hệ thống',
    type: 'specialty',
    xpReward: 600,
    sortOrder: 11,
    isActive: true,
    requirements: {
      logic: 'and',
      conditions: [cond('total_earnings', 'gte', '5000000', 1)],
    },
  }),
  badge({
    id: 'badge-level-up',
    key: 'len_cap',
    name: 'Lên cấp',
    description: 'Đạt cấp bậc nhất định trong hệ thống XP',
    type: 'milestone',
    xpReward: 150,
    sortOrder: 12,
    isActive: true,
    requirements: {
      logic: 'or',
      conditions: [
        cond('level', 'gte', '5', 1),
        cond('xp_points', 'gte', '2000', 2),
      ],
    },
  }),
];

let store: AdminBadge[] = seed.map((b) => ({
  ...b,
  requirements: {
    logic: b.requirements.logic,
    conditions: b.requirements.conditions.map((c) => ({ ...c })),
  },
}));

function assertWritable(): void {
  assertAdminWritable();
}

function typeFromCriteria(key: string): BadgeType {
  if (key.includes('rating') || key === 'average_rating' || key === 'rating_avg') {
    return 'quality';
  }
  if (key.includes('deliver') || key.includes('food') || key.includes('earning')) {
    return 'specialty';
  }
  if (key.includes('week') || key.includes('month') || key.includes('performance')) {
    return 'performance';
  }
  if (key.includes('day') || key.includes('streak') || key.includes('consecutive')) {
    return 'consistency';
  }
  return 'milestone';
}

function criteriaKeyFromField(field: ConditionField): string {
  return FIELD_TO_CRITERIA[field] ?? field;
}

function fieldFromCriteriaKey(key: string): ConditionField {
  return CRITERIA_TO_FIELD[key] ?? 'total_rides';
}

function requirementsFromRow(row: BadgeRow): BadgeRequirements {
  const field = fieldFromCriteriaKey(row.criteria_key);
  return {
    logic: 'and',
    conditions: [
      {
        id: `c-db-${row.id}`,
        field,
        operator: 'gte',
        value: String(row.criteria_threshold),
      },
    ],
  };
}

function rowToAdmin(row: BadgeRow, sortOrder = 0): AdminBadge {
  const now = '1970-01-01T00:00:00.000Z';
  return {
    id: row.id,
    key: row.slug,
    name: row.name,
    description: row.description,
    type: typeFromCriteria(row.criteria_key),
    xpReward: Number(row.xp_reward) || 0,
    sortOrder,
    isActive: Boolean(row.is_active),
    iconDataUrl: row.icon_url,
    requirements: requirementsFromRow(row),
    createdAt: now,
    updatedAt: now,
  };
}

function firstCondition(req: BadgeRequirements): BadgeCondition | null {
  return req.conditions.find((c) => c.field) ?? null;
}

function toDbPayload(input: BadgeInput, slug: string) {
  const first = firstCondition(input.requirements);
  if (!first?.field) {
    throw new Error('Vui lòng thêm ít nhất một điều kiện hợp lệ.');
  }
  const threshold = Number(first.value);
  if (!Number.isFinite(threshold)) {
    throw new Error('Ngưỡng điều kiện phải là một số.');
  }
  return {
    slug,
    name: input.name.trim(),
    description: input.description.trim(),
    icon_url: input.iconDataUrl,
    xp_reward: Math.max(0, Math.floor(Number(input.xpReward) || 0)),
    criteria_key: criteriaKeyFromField(first.field),
    criteria_threshold: threshold,
    is_active: Boolean(input.isActive),
  };
}

export function emptyCondition(): BadgeCondition {
  return {
    id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    field: '',
    operator: 'gte',
    value: '',
  };
}

export function emptyRequirements(): BadgeRequirements {
  return { logic: 'and', conditions: [emptyCondition()] };
}

export function requirementsToJson(req: BadgeRequirements): string {
  const payload = {
    logic: req.logic,
    conditions: req.conditions
      .filter((c) => c.field)
      .map((c) => ({
        field: c.field,
        operator: c.operator,
        value: c.value === '' ? null : Number.isFinite(Number(c.value)) ? Number(c.value) : c.value,
      })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseRequirementsJson(raw: string): BadgeRequirements {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('JSON không hợp lệ. Vui lòng kiểm tra lại cú pháp.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('JSON phải là một đối tượng chứa điều kiện.');
  }
  const obj = parsed as Record<string, unknown>;
  const logic = obj.logic === 'or' ? 'or' : obj.logic === 'and' ? 'and' : null;
  if (!logic) throw new Error('Trường «logic» phải là «and» hoặc «or».');
  if (!Array.isArray(obj.conditions)) {
    throw new Error('Trường «conditions» phải là một mảng.');
  }
  const validFields = new Set(Object.keys(CONDITION_FIELD_LABELS));
  const validOps = new Set(Object.keys(CONDITION_OPERATOR_LABELS));
  const conditions: BadgeCondition[] = obj.conditions.map((item, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Điều kiện thứ ${i + 1} không hợp lệ.`);
    }
    const row = item as Record<string, unknown>;
    const field = String(row.field ?? '');
    const operator = String(row.operator ?? '');
    if (!validFields.has(field)) {
      throw new Error(`Trường dữ liệu không hợp lệ ở điều kiện thứ ${i + 1}.`);
    }
    if (!validOps.has(operator)) {
      throw new Error(`Toán tử không hợp lệ ở điều kiện thứ ${i + 1}.`);
    }
    return {
      id: `c-json-${i}-${Date.now()}`,
      field: field as ConditionField,
      operator: operator as ConditionOperator,
      value: row.value == null ? '' : String(row.value),
    };
  });
  return {
    logic,
    conditions: conditions.length ? conditions : [emptyCondition()],
  };
}

export function shortCode(key: string): string {
  const parts = key.split(/[_-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return key.slice(0, 2).toUpperCase() || '??';
}

export async function loadBadges(): Promise<AdminBadge[]> {
  if (isSupabaseMockMode()) {
    return [...store].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'vi'));
  }

  const { data, error } = await getSupabase()
    .from('gamification_badges')
    .select(BADGE_SELECT)
    .order('name', { ascending: true });
  if (error) throw new Error(`Không tải thành tích: ${error.message}`);
  return ((data as BadgeRow[] | null) ?? []).map((row, i) => rowToAdmin(row, i + 1));
}

export async function getBadge(id: string): Promise<AdminBadge | null> {
  if (isSupabaseMockMode()) {
    return store.find((b) => b.id === id) ?? null;
  }

  const { data, error } = await getSupabase()
    .from('gamification_badges')
    .select(BADGE_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Không tải thành tích: ${error.message}`);
  if (!data) return null;
  return rowToAdmin(data as BadgeRow);
}

export async function saveBadge(input: BadgeInput, editId?: string | null): Promise<AdminBadge> {
  const key = input.key.trim().toLowerCase().replace(/\s+/g, '_');
  const name = input.name.trim();
  if (!key) throw new Error('Vui lòng nhập mã thành tích.');
  if (!/^[a-z0-9_]+$/.test(key)) {
    throw new Error('Mã thành tích chỉ gồm chữ thường, số và dấu gạch dưới.');
  }
  if (!name) throw new Error('Vui lòng nhập tên thành tích.');

  assertWritable();

  if (!isSupabaseMockMode()) {
    const sb = getSupabase();
    const { data: dupRows, error: dupErr } = await sb
      .from('gamification_badges')
      .select('id')
      .eq('slug', key)
      .limit(5);
    if (dupErr) throw new Error(`Không kiểm tra mã trùng: ${dupErr.message}`);
    const conflict = (dupRows ?? []).find((r) => String(r.id) !== editId);
    if (conflict) throw new Error('Mã thành tích đã tồn tại. Vui lòng chọn mã khác.');

    const payload = toDbPayload(input, key);

    if (editId) {
      const { data, error } = await sb
        .from('gamification_badges')
        .update(payload)
        .eq('id', editId)
        .select(BADGE_SELECT)
        .maybeSingle();
      if (error) throw new Error(`Không cập nhật thành tích: ${error.message}`);
      if (!data) throw new Error('Không tìm thấy thành tích.');
      const mapped = rowToAdmin(data as BadgeRow, input.sortOrder);
      // Preserve richer Admin UI fields not stored in DB
      mapped.type = input.type;
      mapped.sortOrder = input.sortOrder;
      mapped.requirements = {
        logic: input.requirements.logic,
        conditions: input.requirements.conditions.map((c) => ({ ...c })),
      };
      return mapped;
    }

    const { data, error } = await sb
      .from('gamification_badges')
      .insert(payload)
      .select(BADGE_SELECT)
      .maybeSingle();
    if (error) throw new Error(`Không tạo thành tích: ${error.message}`);
    if (!data) throw new Error('Không tạo được thành tích.');
    const mapped = rowToAdmin(data as BadgeRow, input.sortOrder);
    mapped.type = input.type;
    mapped.sortOrder = input.sortOrder;
    mapped.requirements = {
      logic: input.requirements.logic,
      conditions: input.requirements.conditions.map((c) => ({ ...c })),
    };
    return mapped;
  }

  const dup = store.find((b) => b.key === key && b.id !== editId);
  if (dup) throw new Error('Mã thành tích đã tồn tại. Vui lòng chọn mã khác.');

  const now = new Date().toISOString();
  const requirements: BadgeRequirements = {
    logic: input.requirements.logic,
    conditions: input.requirements.conditions.map((c) => ({ ...c })),
  };

  if (editId) {
    const idx = store.findIndex((b) => b.id === editId);
    if (idx < 0) throw new Error('Không tìm thấy thành tích.');
    const prev = store[idx]!;
    const next: AdminBadge = {
      ...prev,
      key,
      name,
      description: input.description.trim(),
      type: input.type,
      xpReward: input.xpReward,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
      iconDataUrl: input.iconDataUrl,
      requirements,
      updatedAt: now,
    };
    store[idx] = next;
    return next;
  }

  const row: AdminBadge = {
    id: `badge-${Date.now()}`,
    key,
    name,
    description: input.description.trim(),
    type: input.type,
    xpReward: input.xpReward,
    sortOrder: input.sortOrder,
    isActive: input.isActive,
    iconDataUrl: input.iconDataUrl,
    requirements,
    createdAt: now,
    updatedAt: now,
  };
  store = [...store, row];
  return row;
}

export async function setBadgeActive(id: string, isActive: boolean): Promise<void> {
  assertWritable();
  if (!isSupabaseMockMode()) {
    const { error } = await getSupabase()
      .from('gamification_badges')
      .update({ is_active: isActive })
      .eq('id', id);
    if (error) throw new Error(`Không cập nhật trạng thái thành tích: ${error.message}`);
    return;
  }
  const idx = store.findIndex((b) => b.id === id);
  if (idx < 0) throw new Error('Không tìm thấy thành tích.');
  store[idx] = { ...store[idx]!, isActive, updatedAt: new Date().toISOString() };
}

export async function deleteBadge(id: string): Promise<void> {
  assertWritable();
  if (!isSupabaseMockMode()) {
    const { error } = await getSupabase().from('gamification_badges').delete().eq('id', id);
    if (error) throw new Error(`Không xóa thành tích: ${error.message}`);
    return;
  }
  store = store.filter((b) => b.id !== id);
}

export function fileToDataUrl(file: File, maxBytes = 2 * 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`Ảnh vượt quá ${Math.round(maxBytes / 1024)} KB.`));
      return;
    }
    if (!file.type.startsWith('image/') && file.type !== 'image/svg+xml') {
      reject(new Error('Vui lòng chọn tệp ảnh PNG/JPG/SVG.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.readAsDataURL(file);
  });
}
