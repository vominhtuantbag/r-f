import {
  adminUsesLocalPersist,
  adminUsesMutableMock,
  assertWritableNotSample,
} from './adminDataMode';
import { kvLoad, kvSave } from './localKvStore';

/**
 * Module store helper for admin:
 * - mock env: mutable in-memory (SPA session)
 * - supabase / unconfigured: persist via localStorage KV until tables exist
 */
function blankSeed<T>(seed: T): T {
  if (Array.isArray(seed)) return [] as unknown as T;
  return structuredClone(seed);
}

export function createAdminModuleStore<T>(options: {
  key: string;
  seed: T;
  clone: (value: T) => T;
}): {
  load: () => T;
  save: (value: T) => void;
  resetToSeed: () => void;
  isSample: () => boolean;
} {
  // Live/supabase: bắt đầu rỗng (không hydrate seed demo). Mock env mới dùng seed.
  const initial = adminUsesMutableMock()
    ? options.clone(options.seed)
    : blankSeed(options.seed);
  let memory = initial;
  let lastMode: 'mock' | 'local' | null = null;

  function currentMode(): 'mock' | 'local' {
    if (adminUsesMutableMock()) return 'mock';
    return 'local';
  }

  function ensureMode(): void {
    const mode = currentMode();
    if (mode === lastMode) return;
    if (mode === 'local') {
      memory = kvLoad(options.key, blankSeed(options.seed));
    } else if (lastMode == null) {
      memory = options.clone(options.seed);
    }
    lastMode = mode;
  }

  return {
    isSample: () => false,
    load(): T {
      ensureMode();
      return options.clone(memory);
    },
    save(value: T): void {
      assertWritableNotSample('lưu thay đổi');
      ensureMode();
      memory = options.clone(value);
      if (adminUsesLocalPersist()) {
        kvSave(options.key, memory);
      }
    },
    resetToSeed(): void {
      assertWritableNotSample('khôi phục dữ liệu mẫu');
      memory = options.clone(options.seed);
      if (adminUsesLocalPersist()) {
        kvSave(options.key, memory);
      }
    },
  };
}

export function cloneJson<T>(value: T): T {
  return structuredClone(value);
}
