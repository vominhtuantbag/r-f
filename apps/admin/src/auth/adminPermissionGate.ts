import {
  DRIVER_CREATE_DENIED_VI,
  DRIVER_MANAGE_PERMISSION,
  hasAnyPermission,
  PERMISSION_DENIED_VI,
} from './permissions';

type GateState = {
  fullAccess: boolean;
  ids: Set<string>;
};

let gate: GateState = { fullAccess: false, ids: new Set() };

/** Đồng bộ snapshot quyền từ PermissionsProvider (để guard API/handlers ngoài React). */
export function setAdminPermissionGate(next: GateState): void {
  gate = { fullAccess: next.fullAccess, ids: new Set(next.ids) };
}

export function clearAdminPermissionGate(): void {
  gate = { fullAccess: false, ids: new Set() };
}

export function adminHasPermission(...anyOf: string[]): boolean {
  return hasAnyPermission(gate.ids, gate.fullAccess, anyOf);
}

export function assertAdminPermission(...anyOf: string[]): void {
  if (!adminHasPermission(...anyOf)) {
    throw new Error(PERMISSION_DENIED_VI);
  }
}

export function assertCanManageDrivers(): void {
  if (!adminHasPermission(DRIVER_MANAGE_PERMISSION)) {
    throw new Error(DRIVER_CREATE_DENIED_VI);
  }
}
