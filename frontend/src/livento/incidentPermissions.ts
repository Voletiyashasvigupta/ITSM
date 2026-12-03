import type { PortalRole, PortalUser } from '../auth/AuthContext'

export type AssignableIncident = {
  assignedTo?: string | null
  assignedToSysId?: string | null
  assigneeId?: string | null
  assignmentGroup?: string | null
  assignmentGroupSysId?: string | null
}

const INCIDENT_RESOLVER_ROLES = new Set<PortalRole>([
  'MANAGER',
  'MANAGER_ADMIN',
  'ITSM_MANAGER',
  'ITSM_ANALYST',
  'CHANGE_MANAGER',
  'ADMIN',
])

const UNASSIGNED_GROUP_LEAD_USERNAMES: Record<string, string> = {
  'service desk tier 1': 'aarav',
  'b03a23ce2fbc17107528118a6fa4e371': 'aarav',
  'core banking dba': 'neha',
  'a23a63ce2fbc17107528118a6fa4e34a': 'neha',
  'network operations lead': 'rohan',
  '653a23ce2fbc17107528118a6fa4e3b0': 'rohan',
  'hardware support specialist': 'daniel',
  '4a3a63ce2fbc17107528118a6fa4e326': 'daniel',
}

function norm(value?: string | null): string {
  return (value || '').trim().toLowerCase()
}

function hasIncidentResolverRole(user: PortalUser): boolean {
  if (INCIDENT_RESOLVER_ROLES.has(user.role)) return true
  return Array.isArray(user.roles) && user.roles.some((r) => INCIDENT_RESOLVER_ROLES.has(r))
}

/**
 * Determines whether the signed-in user is the assigned manager/assignee
 * permitted to edit or transition the given incident.
 *
 * Generic admins (`MANAGER_ADMIN` / `ADMIN`) are NOT granted override edit
 * rights on incidents assigned to other managers or queues.
 */
export function canManageAssignedIncident(
  user: PortalUser | null | undefined,
  incident: AssignableIncident | null | undefined,
): boolean {
  if (!user || !incident || !hasIncidentResolverRole(user)) {
    return false
  }

  const callerIds = new Set(
    [user.id, user.servicenowSysId, user.username, user.fullName, user.email]
      .map(norm)
      .filter(Boolean),
  )

  const rawAssignedTo = norm(incident.assignedTo)
  const effectiveAssignedTo = rawAssignedTo === 'unassigned' ? '' : rawAssignedTo
  const assignedSysId = norm(incident.assignedToSysId)
  const assigneeId = norm(incident.assigneeId)

  const hasExplicitAssignee = Boolean(assignedSysId || assigneeId || effectiveAssignedTo)
  if (hasExplicitAssignee) {
    return (
      (Boolean(assignedSysId) && callerIds.has(assignedSysId)) ||
      (Boolean(assigneeId) && callerIds.has(assigneeId)) ||
      (Boolean(effectiveAssignedTo) && callerIds.has(effectiveAssignedTo))
    )
  }

  const callerUsername = norm(user.username)
  const groupName = norm(incident.assignmentGroup)
  const groupSysId = norm(incident.assignmentGroupSysId)
  const expectedLead =
    UNASSIGNED_GROUP_LEAD_USERNAMES[groupSysId] || UNASSIGNED_GROUP_LEAD_USERNAMES[groupName]
  if (expectedLead && callerUsername === expectedLead) {
    return true
  }

  if (groupName && Array.isArray(user.groups)) {
    return user.groups.some((g) => norm(g) === groupName)
  }

  return false
}
