export type AccessRole = 'expert' | 'manager'

export type AccessPermission =
  | 'customers:own'
  | 'orders:own'
  | 'payments:own'
  | 'followups:own'
  | 'reports:own'
  | 'reports:team'
  | 'team:manage'

const rolePermissions: Record<
  AccessRole,
  readonly AccessPermission[]
> = {
  expert: [
    'customers:own',
    'orders:own',
    'payments:own',
    'followups:own',
    'reports:own'
  ],
  manager: [
    'reports:team',
    'team:manage'
  ]
}

export function hasPermission(
  role: AccessRole,
  permission: AccessPermission
): boolean {
  return rolePermissions[role].includes(permission)
}

export function canAccessRecord(
  role: AccessRole,
  recordOwnerId: string,
  currentUserId: string
): boolean {
  if (role === 'manager') return false
  return recordOwnerId === currentUserId
}

export function canViewTeamReports(
  role: AccessRole
): boolean {
  return hasPermission(role, 'reports:team')
}
