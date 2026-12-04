import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import {
  computeMonthlyResetLevel,
  defaultLevelTitle,
  levelShortCode,
} from '../lib/levelReset';
import { canUseAppSettings, fetchAppSetting, upsertAppSetting } from './appSettingsRepo';

export interface LevelBenefits {
  commissionDiscountPercent: number;
  priorityRequests: boolean;
  premiumSupport: boolean;
  featuredStatus: boolean;
}

export interface AdminLevel {
  id: string;
  levelNumber: number;
  name: string;
  description: string;
  xpRequired: number;
  iconDataUrl: string | null;
  benefits: LevelBenefits;
  createdAt: string;
  updatedAt: string;
}

export interface LevelInput {
  levelNumber: number;
  name: string;
  description: string;
  xpRequired: number;
  iconDataUrl: string | null;
  benefits: LevelBenefits;
}

export interface LevelResetConfig {
  enabled: boolean;
  cron: string;
  dropSublevels: number;
  floorLevel: number;
  updatedAt: string | null;
}

const LEVEL_SELECT = 'level, title, xp_required';
const RESET_SETTINGS_KEY = 'level_reset_config';

type LevelRow = {
  level: number;
  title: string;
  xp_required: number;
};

const XP_CURVE = [
  0, 100, 250, 500, 1_000, // Bronze 1-5
  2_000, 3_500, 5_500, 8_000, 12_000, // Silver 6-10
  18_000, 26_000, 36_000, 48_000, 65_000, // Gold 11-15
  85_000, 110_000, 140_000, 175_000, 220_000, // Platinum 16-20
  280_000, 360_000, 460_000, 600_000, 800_000, // Diamond 21-25
];

function descFor(level: number): string {
  if (level === 1) return 'Tài xế mới · Chào mừng gia nhập nền tảng';
  if (level <= 5) return 'Tài xế mới · Đang làm quen với nền tảng';
  if (level <= 8) return 'Tài xế đang phát triển · Duy trì hoạt động ổn định';
  if (level <= 10) return 'Tài xế chuyên nghiệp · Giảm 2% chiết khấu hoa hồng';
  if (level <= 12) return 'Tài xế vàng · Giảm 5% chiết khấu hoa hồng';
  if (level <= 15) return 'Tài xế vàng cao cấp · Giảm 5% chiết khấu hoa hồng';
  if (level <= 18) return 'Tài xế bạch kim · Giảm 7% chiết khấu hoa hồng';
  if (level <= 20) return 'Bậc thầy · Giảm 7% chiết khấu hoa hồng';
  if (level <= 23) return 'Tài xế kim cương · Giảm 10% chiết khấu hoa hồng';
  return 'Tài xế tinh anh · Giảm 10% chiết khấu hoa hồng';
}

function benefitsFor(level: number): LevelBenefits {
  let commission = 0;
  if (level >= 21) commission = 10;
  else if (level >= 16) commission = 7;
  else if (level >= 11) commission = 5;
  else if (level >= 9) commission = 2;
  return {
    commissionDiscountPercent: commission,
    priorityRequests: level >= 11,
    premiumSupport: level >= 16,
    featuredStatus: level >= 21,
  };
}

function buildSeed(): AdminLevel[] {
  const now = '2025-01-01T00:00:00.000Z';
  return Array.from({ length: 25 }, (_, i) => {
    const levelNumber = i + 1;
    return {
      id: `lvl-${levelNumber}`,
      levelNumber,
      name: defaultLevelTitle(levelNumber),
      description: descFor(levelNumber),
      xpRequired: XP_CURVE[i] ?? 0,
      iconDataUrl: null,
      benefits: benefitsFor(levelNumber),
      createdAt: now,
      updatedAt: now,
    };
  });
}

let store: AdminLevel[] = buildSeed();
let resetConfig: LevelResetConfig = {
  enabled: false,
  cron: '0 0 1 * *',
  dropSublevels: 15,
  floorLevel: 1,
  updatedAt: null,
};

function assertWritable(): void {
  assertAdminWritable();
}

function rowToAdmin(row: LevelRow): AdminLevel {
  const levelNumber = Number(row.level);
  const now = '1970-01-01T00:00:00.000Z';
  return {
    id: String(levelNumber),
    levelNumber,
    name: row.title,
    // description / icon / benefits are Admin UI-only — not in gamification_levels
    description: descFor(levelNumber),
    xpRequired: Number(row.xp_required) || 0,
    iconDataUrl: null,
    benefits: benefitsFor(levelNumber),
    createdAt: now,
    updatedAt: now,
  };
}

function parseLevelId(id: string): number | null {
  const raw = id.startsWith('lvl-') ? id.slice(4) : id;
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n >= 1 ? n : null;
}

export function formatXpVi(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n);
}

export { levelShortCode, computeMonthlyResetLevel };

export async function loadLevels(): Promise<AdminLevel[]> {
  if (isSupabaseMockMode()) {
    return [...store].sort((a, b) => a.levelNumber - b.levelNumber);
  }

  const { data, error } = await getSupabase()
    .from('gamification_levels')
    .select(LEVEL_SELECT)
    .order('level', { ascending: true });
  if (error) throw new Error(`Không tải cấp bậc: ${error.message}`);
  return ((data as LevelRow[] | null) ?? []).map(rowToAdmin);
}

export async function getLevel(id: string): Promise<AdminLevel | null> {
  if (isSupabaseMockMode()) {
    return store.find((l) => l.id === id) ?? null;
  }

  const level = parseLevelId(id);
  if (level == null) return null;

  const { data, error } = await getSupabase()
    .from('gamification_levels')
    .select(LEVEL_SELECT)
    .eq('level', level)
    .maybeSingle();
  if (error) throw new Error(`Không tải cấp bậc: ${error.message}`);
  if (!data) return null;
  return rowToAdmin(data as LevelRow);
}

export async function saveLevel(
  input: LevelInput,
  editId?: string | null,
): Promise<AdminLevel> {
  const levelNumber = Math.floor(Number(input.levelNumber));
  const name = input.name.trim();
  if (!Number.isFinite(levelNumber) || levelNumber < 1) {
    throw new Error('Cấp số phải từ 1 trở lên.');
  }
  if (!name) throw new Error('Vui lòng nhập tên cấp bậc.');
  const xpRequired = Math.max(0, Math.floor(Number(input.xpRequired) || 0));

  assertWritable();

  if (!isSupabaseMockMode()) {
    const sb = getSupabase();
    const editLevel = editId ? parseLevelId(editId) : null;

    const { data: existing, error: dupErr } = await sb
      .from('gamification_levels')
      .select('level')
      .eq('level', levelNumber)
      .maybeSingle();
    if (dupErr) throw new Error(`Không kiểm tra cấp trùng: ${dupErr.message}`);
    if (existing && Number(existing.level) !== editLevel) {
      throw new Error('Cấp số đã tồn tại. Vui lòng chọn số khác.');
    }

    const payload = { level: levelNumber, title: name, xp_required: xpRequired };

    if (editLevel != null) {
      if (editLevel === levelNumber) {
        const { data, error } = await sb
          .from('gamification_levels')
          .update({ title: name, xp_required: xpRequired })
          .eq('level', editLevel)
          .select(LEVEL_SELECT)
          .maybeSingle();
        if (error) throw new Error(`Không cập nhật cấp bậc: ${error.message}`);
        if (!data) throw new Error('Không tìm thấy cấp bậc.');
        const mapped = rowToAdmin(data as LevelRow);
        mapped.description = input.description.trim();
        mapped.iconDataUrl = input.iconDataUrl;
        mapped.benefits = {
          commissionDiscountPercent: Math.min(
            100,
            Math.max(0, Number(input.benefits.commissionDiscountPercent) || 0),
          ),
          priorityRequests: Boolean(input.benefits.priorityRequests),
          premiumSupport: Boolean(input.benefits.premiumSupport),
          featuredStatus: Boolean(input.benefits.featuredStatus),
        };
        return mapped;
      }

      const { data: inserted, error: insErr } = await sb
        .from('gamification_levels')
        .insert(payload)
        .select(LEVEL_SELECT)
        .maybeSingle();
      if (insErr) throw new Error(`Không đổi cấp số: ${insErr.message}`);
      const { error: delErr } = await sb
        .from('gamification_levels')
        .delete()
        .eq('level', editLevel);
      if (delErr) {
        // Roll back the new row if old PK cannot be removed (likely FK refs).
        await sb.from('gamification_levels').delete().eq('level', levelNumber);
        throw new Error(
          `Không đổi cấp số (có thể đang được tài xế sử dụng): ${delErr.message}`,
        );
      }
      if (!inserted) throw new Error('Không cập nhật được cấp bậc.');
      const mapped = rowToAdmin(inserted as LevelRow);
      mapped.description = input.description.trim();
      mapped.iconDataUrl = input.iconDataUrl;
      mapped.benefits = {
        commissionDiscountPercent: Math.min(
          100,
          Math.max(0, Number(input.benefits.commissionDiscountPercent) || 0),
        ),
        priorityRequests: Boolean(input.benefits.priorityRequests),
        premiumSupport: Boolean(input.benefits.premiumSupport),
        featuredStatus: Boolean(input.benefits.featuredStatus),
      };
      return mapped;
    }

    const { data, error } = await sb
      .from('gamification_levels')
      .insert(payload)
      .select(LEVEL_SELECT)
      .maybeSingle();
    if (error) throw new Error(`Không tạo cấp bậc: ${error.message}`);
    if (!data) throw new Error('Không tạo được cấp bậc.');
    const mapped = rowToAdmin(data as LevelRow);
    mapped.description = input.description.trim();
    mapped.iconDataUrl = input.iconDataUrl;
    mapped.benefits = {
      commissionDiscountPercent: Math.min(
        100,
        Math.max(0, Number(input.benefits.commissionDiscountPercent) || 0),
      ),
      priorityRequests: Boolean(input.benefits.priorityRequests),
      premiumSupport: Boolean(input.benefits.premiumSupport),
      featuredStatus: Boolean(input.benefits.featuredStatus),
    };
    return mapped;
  }

  const dupNum = store.find((l) => l.levelNumber === levelNumber && l.id !== editId);
  if (dupNum) throw new Error('Cấp số đã tồn tại. Vui lòng chọn số khác.');

  const discount = Math.min(
    100,
    Math.max(0, Number(input.benefits.commissionDiscountPercent) || 0),
  );
  const now = new Date().toISOString();

  if (editId) {
    const idx = store.findIndex((l) => l.id === editId);
    if (idx < 0) throw new Error('Không tìm thấy cấp bậc.');
    const prev = store[idx]!;
    const next: AdminLevel = {
      ...prev,
      levelNumber,
      name,
      description: input.description.trim(),
      xpRequired,
      iconDataUrl: input.iconDataUrl,
      benefits: {
        commissionDiscountPercent: discount,
        priorityRequests: Boolean(input.benefits.priorityRequests),
        premiumSupport: Boolean(input.benefits.premiumSupport),
        featuredStatus: Boolean(input.benefits.featuredStatus),
      },
      updatedAt: now,
    };
    store[idx] = next;
    return next;
  }

  const row: AdminLevel = {
    id: `lvl-${Date.now()}`,
    levelNumber,
    name,
    description: input.description.trim(),
    xpRequired,
    iconDataUrl: input.iconDataUrl,
    benefits: {
      commissionDiscountPercent: discount,
      priorityRequests: Boolean(input.benefits.priorityRequests),
      premiumSupport: Boolean(input.benefits.premiumSupport),
      featuredStatus: Boolean(input.benefits.featuredStatus),
    },
    createdAt: now,
    updatedAt: now,
  };
  store = [...store, row];
  return row;
}

export async function deleteLevel(id: string): Promise<void> {
  assertWritable();
  if (!isSupabaseMockMode()) {
    const level = parseLevelId(id);
    if (level == null) throw new Error('Không tìm thấy cấp bậc.');
    const { error } = await getSupabase()
      .from('gamification_levels')
      .delete()
      .eq('level', level);
    if (error) throw new Error(`Không xóa cấp bậc: ${error.message}`);
    return;
  }
  store = store.filter((l) => l.id !== id);
}

export async function getLevelResetConfig(): Promise<LevelResetConfig> {
  if (!isSupabaseMockMode() && canUseAppSettings()) {
    try {
      const remote = await fetchAppSetting<Partial<LevelResetConfig>>(RESET_SETTINGS_KEY);
      if (remote) {
        resetConfig = {
          enabled: Boolean(remote.enabled),
          cron: typeof remote.cron === 'string' ? remote.cron : resetConfig.cron,
          dropSublevels:
            typeof remote.dropSublevels === 'number'
              ? remote.dropSublevels
              : resetConfig.dropSublevels,
          floorLevel:
            typeof remote.floorLevel === 'number' ? remote.floorLevel : resetConfig.floorLevel,
          updatedAt: remote.updatedAt ?? null,
        };
      }
    } catch (e) {
      console.warn('[levelsApi] getLevelResetConfig', e);
    }
  }
  return { ...resetConfig };
}

export async function saveLevelResetConfig(enabled: boolean): Promise<LevelResetConfig> {
  assertWritable();
  const next: LevelResetConfig = {
    ...resetConfig,
    enabled,
    updatedAt: new Date().toISOString(),
  };
  if (!isSupabaseMockMode() && canUseAppSettings()) {
    await upsertAppSetting(RESET_SETTINGS_KEY, next);
    resetConfig = next;
    return { ...next };
  }
  resetConfig = next;
  return { ...resetConfig };
}

/**
 * Preview / apply monthly reset for a driver level.
 * Live stub would call supabase.rpc('apply_monthly_level_reset').
 */
export function previewResetForLevel(currentLevel: number): number {
  if (!resetConfig.enabled) return currentLevel;
  return computeMonthlyResetLevel(currentLevel);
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
