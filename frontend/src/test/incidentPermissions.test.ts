import { describe, expect, it } from 'vitest'
import type { PortalUser } from '../auth/AuthContext'
import { canManageAssignedIncident } from '../livento/incidentPermissions'

const yashasviAdmin: PortalUser = {
  id: 'usr-admin',
  username: 'yashasvi',
  fullName: 'Yashasvi',
  email: 'admin@northstar.local',
  role: 'MANAGER_ADMIN',
  roles: ['MANAGER_ADMIN'],
  servicenowSysId: '589f9cfb2fb053507528118a6fa4e34c',
}

const aaravManager: PortalUser = {
  id: 'usr-aarav',
  username: 'aarav',
  fullName: 'Aarav Sharma',
  email: 'servicedesk.tier1@northstar.local',
  role: 'MANAGER',
  roles: ['MANAGER'],
  servicenowSysId: 'dad7ed032ff4db107528118a6fa4e3a7',
}

const rohanManager: PortalUser = {
  id: 'usr-rohan',
  username: 'rohan',
  fullName: 'Rohan Mehta',
  email: 'network.ops@northstar.local',
  role: 'MANAGER',
  roles: ['MANAGER'],
  servicenowSysId: '4cd72d032ff4db107528118a6fa4e30a',
}

const alexEmployee: PortalUser = {
  id: 'usr-alex',
  username: 'alex',
  fullName: 'Alex Rivera',
  email: 'alex.rivera@northstar.local',
  role: 'EMPLOYEE',
  roles: ['EMPLOYEE'],
  servicenowSysId: 'sn-alex-1',
}

describe('canManageAssignedIncident', () => {
  it('blocks generic admin (MANAGER_ADMIN) from editing an incident assigned to another manager', () => {
    expect(
      canManageAssignedIncident(yashasviAdmin, {
        assignedTo: 'Incident Manager',
        assignedToSysId: '63b4c2cd0bb23200ecfd818393673a95',
        assignmentGroup: 'Incident Management',
      }),
    ).toBe(false)

    expect(
      canManageAssignedIncident(yashasviAdmin, {
        assignedTo: 'Aarav Sharma',
        assignedToSysId: 'dad7ed032ff4db107528118a6fa4e3a7',
        assignmentGroup: 'Service Desk Tier 1',
      }),
    ).toBe(false)
  })

  it('allows the assigned manager (role MANAGER) to edit and transition their assigned incident', () => {
    expect(
      canManageAssignedIncident(aaravManager, {
        assignedTo: 'Aarav Sharma',
        assignedToSysId: 'dad7ed032ff4db107528118a6fa4e3a7',
        assignmentGroup: 'Service Desk Tier 1',
      }),
    ).toBe(true)

    expect(
      canManageAssignedIncident(rohanManager, {
        assignedTo: 'Aarav Sharma',
        assignedToSysId: 'dad7ed032ff4db107528118a6fa4e3a7',
        assignmentGroup: 'Service Desk Tier 1',
      }),
    ).toBe(false)
  })

  it('uses assignment group lead fallback only when assigned_to is empty', () => {
    expect(
      canManageAssignedIncident(aaravManager, {
        assignedTo: '',
        assignmentGroup: 'Service Desk Tier 1',
      }),
    ).toBe(true)

    expect(
      canManageAssignedIncident(yashasviAdmin, {
        assignedTo: '',
        assignmentGroup: 'Service Desk Tier 1',
      }),
    ).toBe(false)
  })

  it('never grants edit rights to plain employees', () => {
    expect(
      canManageAssignedIncident(alexEmployee, {
        assignedTo: 'Alex Rivera',
        assignedToSysId: 'sn-alex-1',
      }),
    ).toBe(false)
  })
})
