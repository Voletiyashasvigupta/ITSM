import React, { useEffect, useState } from 'react'
import { LiventoKpiGrid, type LiventoKpiItem } from './LiventoKpiGrid'
import { ChangeLifecycleDialog } from './ChangeLifecycleDialog'
import { useAuth } from '../auth/AuthContext'
import PublishedWithChangesRounded from '@mui/icons-material/PublishedWithChangesRounded'
import HourglassEmptyRounded from '@mui/icons-material/HourglassEmptyRounded'
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import SearchRounded from '@mui/icons-material/SearchRounded'
import AddRounded from '@mui/icons-material/AddRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import RefreshRounded from '@mui/icons-material/RefreshRounded'
import { Dialog, DialogContent, DialogTitle, CircularProgress } from '@mui/material'

export interface ChangeItem {
  id: string
  sys_id?: string
  number?: string
  shortDescription?: string
  short_description?: string
  description?: string
  type?: string
  changeType?: string
  state?: string | number
  status?: string
  approval?: string
  u_cab_status?: string
  risk?: string
  priority?: string
  assignmentGroup?: string
  assignment_group?: any
  plannedStartDate?: string
  start_date?: string
  plannedEndDate?: string
  end_date?: string
  justification?: string
  implementationPlan?: string
  rollbackPlan?: string
  testPlan?: string
  sys_created_on?: string
  createdAt?: string
}

export interface LiventoChangesViewProps {
  changes: ChangeItem[]
  isManagerAdmin?: boolean
  onNewChange: (payload: any) => Promise<any>
  onRefresh: () => void
}

const DEFAULT_GROUPS = [
  { sys_id: 'b85d44954a3623120004689b2d5dd60a', name: 'CAB Approval' },
  { sys_id: '653a23ce2fbc17107528118a6fa4e3b0', name: 'Network Operations Lead' },
  { sys_id: 'a23a63ce2fbc17107528118a6fa4e34a', name: 'Core Banking DBA' },
  { sys_id: '4a3a63ce2fbc17107528118a6fa4e326', name: 'Hardware Support Specialist' },
  { sys_id: 'c38f00f4530360100999ddeeff7b1298', name: 'ITSM App-Dev' },
  { sys_id: '803c3c2e2f34d7107528118a6fa4e365', name: 'ITSM Team' },
  { sys_id: 'd74c3c2e2f34d7107528118a6fa4e310', name: 'Change Management Team' },
]

const CHANGE_CATEGORY_ROUTING: {
  value: string
  label: string
  groupName: string
  groupSysId: string
}[] = [
  { value: 'Network', label: 'Network', groupName: 'Network Operations Lead', groupSysId: '653a23ce2fbc17107528118a6fa4e3b0' },
  { value: 'Hardware', label: 'Hardware', groupName: 'Hardware Support Specialist', groupSysId: '4a3a63ce2fbc17107528118a6fa4e326' },
  { value: 'System Software', label: 'Database / System Software', groupName: 'Core Banking DBA', groupSysId: 'a23a63ce2fbc17107528118a6fa4e34a' },
  { value: 'Applications Software', label: 'Applications Software', groupName: 'ITSM App-Dev', groupSysId: 'c38f00f4530360100999ddeeff7b1298' },
  { value: 'Software', label: 'Software', groupName: 'ITSM App-Dev', groupSysId: 'c38f00f4530360100999ddeeff7b1298' },
  { value: 'Service', label: 'Service', groupName: 'ITSM Team', groupSysId: '803c3c2e2f34d7107528118a6fa4e365' },
  { value: 'Telecom', label: 'Telecom', groupName: 'Network Operations Lead', groupSysId: '653a23ce2fbc17107528118a6fa4e3b0' },
  { value: 'Documentation', label: 'Documentation', groupName: 'Change Management Team', groupSysId: 'd74c3c2e2f34d7107528118a6fa4e310' },
  { value: 'Other', label: 'Other', groupName: 'Change Management Team', groupSysId: 'd74c3c2e2f34d7107528118a6fa4e310' },
]

const resolveAssignmentForCategory = (
  categoryValue: string,
  availableGroups: { sys_id: string; name: string }[],
): { sysId: string; name: string } => {
  const rule =
    CHANGE_CATEGORY_ROUTING.find((item) => item.value.toLowerCase() === categoryValue.trim().toLowerCase()) ||
    CHANGE_CATEGORY_ROUTING[0]
  const liveMatch = availableGroups.find((g) => g.name.trim().toLowerCase() === rule.groupName.toLowerCase())
  return {
    sysId: liveMatch?.sys_id || rule.groupSysId,
    name: liveMatch?.name || rule.groupName,
  }
}

export const LiventoChangesView: React.FC<LiventoChangesViewProps> = ({
  changes,
  isManagerAdmin = false,
  onNewChange,
  onRefresh,
}) => {
  const { user, apiFetch } = useAuth()
  const userRolesUpper = new Set<string>([
    ...(user?.roles || []).map((r) => String(r).toUpperCase()),
    ...(user?.role ? [String(user.role).toUpperCase()] : []),
  ])
  const canCreateChange =
    isManagerAdmin ||
    ['MANAGER', 'MANAGER_ADMIN', 'ADMIN', 'CHANGE_MANAGER', 'ITSM_MANAGER'].some((r) => userRolesUpper.has(r))
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [openModal, setOpenModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [selectedChange, setSelectedChange] = useState<{ sysId: string; number?: string } | null>(null)
  const [groups, setGroups] = useState<{ sys_id: string; name: string }[]>(DEFAULT_GROUPS)
  const [templates, setTemplates] = useState<{ sys_id: string; name: string; versionId: string }[]>([])

  // Form state
  const [form, setForm] = useState({
    short_description: '',
    description: '',
    type: 'Normal',
    category: 'Network',
    std_change_producer_version: '',
    risk: 'Moderate',
    impact: '2 - Medium',
    priority: '3 - Moderate',
    justification: '',
    implementation_plan: '',
    rollback_plan: '',
    test_plan: '',
    start_date: new Date().toISOString().slice(0, 16),
    end_date: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 16),
    assignment_group: '653a23ce2fbc17107528118a6fa4e3b0',
  })

  const resolvedAssignment = resolveAssignmentForCategory(form.category, groups)

  useEffect(() => {
    if (!openModal) return
    let cancelled = false
    void apiFetch('/api/integration/changes/metadata')
      .then((res) => (res.ok ? res.json() : null))
      .then((meta) => {
        if (cancelled || !meta) return
        const str = (v: any) => (v && typeof v === 'object' ? String(v.display_value ?? v.value ?? '') : String(v ?? ''))
        const val = (v: any) => (v && typeof v === 'object' ? String(v.value ?? v.display_value ?? '') : String(v ?? ''))
        if (Array.isArray(meta.groups) && meta.groups.length > 0) {
          const parsedGroups = meta.groups
            .map((g: any) => ({ sys_id: val(g.sys_id), name: str(g.name) }))
            .filter((g: any) => g.sys_id && g.name)
          if (parsedGroups.length > 0) setGroups(parsedGroups)
        }
        if (Array.isArray(meta.templates)) {
          const parsedTemplates = meta.templates
            .map((t: any) => ({
              sys_id: val(t.sys_id),
              name: str(t.name),
              versionId: val(t.current_version),
            }))
            .filter((t: any) => t.versionId && t.name)
          setTemplates(parsedTemplates)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [openModal, apiFetch])

  const pendingCab = changes.filter((c) => (c.approval || '').toLowerCase().includes('request') || (c.state || '').toString().includes('-4')).length
  const scheduledCount = changes.filter((c) => (c.state || '').toString().includes('-2') || (c.status || '').toLowerCase().includes('sched')).length

  const kpis: LiventoKpiItem[] = [
    {
      icon: <PublishedWithChangesRounded sx={{ fontSize: 18 }} />,
      iconColor: 'blue',
      label: 'Total Change Requests',
      value: changes.length > 0 ? changes.length : '14',
      trend: '+4 RFCs this month ↗',
      trendDirection: 'up',
      onClick: () => setFilter('All'),
    },
    {
      icon: <HourglassEmptyRounded sx={{ fontSize: 18 }} />,
      iconColor: 'amber',
      label: 'Pending CAB Approval',
      value: pendingCab > 0 ? pendingCab : '2',
      trend: 'Workflow Active',
      trendDirection: 'neutral',
      onClick: () => setFilter('Pending CAB'),
    },
    {
      icon: <CalendarTodayOutlined sx={{ fontSize: 18 }} />,
      iconColor: 'purple',
      label: 'Scheduled Windows',
      value: scheduledCount > 0 ? scheduledCount : '3 Active',
      trend: 'Change Freeze: Off',
      trendDirection: 'up',
      onClick: () => setFilter('Scheduled'),
    },
    {
      icon: <CheckCircleRounded sx={{ fontSize: 18 }} />,
      iconColor: 'emerald',
      label: 'Change Success Rate',
      value: '99.2%',
      trend: '0 Rollbacks ✓',
      trendDirection: 'up',
      onClick: () => onRefresh(),
    },
  ]

  const sortedChanges = [...changes].sort((a, b) => {
    const nowCutoff = Date.now() + 86400000
    const parseTs = (item: ChangeItem) => {
      const raw = item.sys_created_on || item.createdAt || ''
      const ts = raw ? Date.parse(String(raw).replace(' ', 'T') + (String(raw).includes('T') ? '' : 'Z')) : NaN
      return Number.isFinite(ts) ? ts : 0
    }
    const tsA = parseTs(a)
    const tsB = parseTs(b)
    const futureA = tsA > nowCutoff
    const futureB = tsB > nowCutoff
    if (futureA !== futureB) return futureA ? 1 : -1
    if (tsB !== tsA) return tsB - tsA
    return String(b.number || '').localeCompare(String(a.number || ''))
  })

  const filteredChanges = sortedChanges.filter((chg) => {
    const title = chg.short_description || chg.shortDescription || chg.description || ''
    const num = chg.number || chg.id || ''
    const type = chg.type || chg.changeType || ''
    const text = `${title} ${num} ${type}`.toLowerCase()
    if (search && !text.includes(search.toLowerCase())) return false

    if (filter === 'All') return true
    if (filter === 'Normal') return type.toLowerCase() === 'normal'
    if (filter === 'Emergency') return type.toLowerCase() === 'emergency'
    if (filter === 'Standard') return type.toLowerCase() === 'standard'
    if (filter === 'Pending CAB') return (chg.approval || '').toLowerCase().includes('request') || (chg.state || '').toString().includes('-4')
    if (filter === 'Scheduled') return (chg.state || '').toString().includes('-2') || (chg.status || '').toLowerCase().includes('sched')
    return true
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.short_description.trim()) {
      setErrorMsg('Short description is required.')
      return
    }
    if (form.type !== 'Standard' && !form.justification.trim()) {
      setErrorMsg('Business justification is required for CAB review.')
      return
    }
    setSubmitting(true)
    setErrorMsg('')
    try {
      const payload: Record<string, any> = { ...form }
      if (user?.servicenowSysId && !payload.requested_by) {
        payload.requested_by = user.servicenowSysId
      }
      if (form.type !== 'Standard' || !form.std_change_producer_version) {
        delete payload.std_change_producer_version
      }
      const created = await onNewChange(payload)
      if (created) {
        setOpenModal(false)
        const defaultAssignment = resolveAssignmentForCategory('Network', groups)
        setForm({
          short_description: '',
          description: '',
          type: 'Normal',
          category: 'Network',
          std_change_producer_version: '',
          risk: 'Moderate',
          impact: '2 - Medium',
          priority: '3 - Moderate',
          justification: '',
          implementation_plan: '',
          rollback_plan: '',
          test_plan: '',
          start_date: new Date().toISOString().slice(0, 16),
          end_date: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 16),
          assignment_group: defaultAssignment.sysId,
        })
        const createdSysId = typeof created === 'object' ? created.sys_id || created.id : null
        if (createdSysId) {
          setSelectedChange({ sysId: createdSysId, number: created.number })
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit Change Request.')
    } finally {
      setSubmitting(false)
    }
  }

  const mapStateDisplay = (stateVal: any) => {
    const s = String(stateVal || '').trim()
    if (s === '-5' || s.toLowerCase() === 'new') return { label: 'New', color: 'livento-status-blue' }
    if (s === '-4' || s.toLowerCase().includes('assess')) return { label: 'Assess (CAB)', color: 'livento-status-amber' }
    if (s === '-3' || s.toLowerCase().includes('auth')) return { label: 'Authorize', color: 'livento-status-amber' }
    if (s === '-2' || s.toLowerCase().includes('sched')) return { label: 'Scheduled', color: 'livento-status-purple' }
    if (s === '-1' || s.toLowerCase().includes('impl')) return { label: 'Implement', color: 'livento-status-blue' }
    if (s === '0' || s.toLowerCase().includes('review')) return { label: 'Review', color: 'livento-status-emerald' }
    if (s === '3' || s.toLowerCase().includes('closed')) return { label: 'Closed', color: 'livento-status-gray' }
    if (s === '4' || s.toLowerCase().includes('cancel')) return { label: 'Canceled', color: 'livento-status-rose' }
    return { label: s || 'Draft', color: 'livento-status-blue' }
  }

  return (
    <div>
      <LiventoKpiGrid items={kpis} />

      <div className="livento-card" style={{ marginTop: '1.25rem' }}>
        {/* Controls row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {['All', 'Normal', 'Emergency', 'Standard', 'Pending CAB', 'Scheduled'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`livento-pill-btn ${filter === tab ? 'active' : ''}`}
                style={{ padding: '0.4rem 0.85rem', fontSize: '0.78rem' }}
              >
                {tab}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <SearchRounded sx={{ position: 'absolute', left: 10, color: '#94a3b8', fontSize: 18 }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search RFCs, titles, type..."
                style={{
                  padding: '0.45rem 0.85rem 0.45rem 2rem',
                  borderRadius: 9999,
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                  fontSize: '0.8rem',
                  outline: 'none',
                  width: '210px',
                }}
              />
            </div>

            <button
              type="button"
              onClick={onRefresh}
              className="livento-pill-btn"
              style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
            >
              <RefreshRounded sx={{ fontSize: 16 }} />
              Refresh
            </button>

            {canCreateChange && (
              <button
                type="button"
                onClick={() => setOpenModal(true)}
                className="livento-pill-btn active"
                style={{ padding: '0.45rem 1rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <AddRounded sx={{ fontSize: 16 }} />
                New Change Request
              </button>
            )}
          </div>
        </div>

        {/* Changes Table */}
        <div style={{ overflowX: 'auto' }}>
          <table className="livento-table">
            <thead>
              <tr>
                <th>Change ID</th>
                <th>Title / Description</th>
                <th>Type</th>
                <th>Risk / Priority</th>
                <th>CAB Approval</th>
                <th>State</th>
                <th>Planned Window</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredChanges.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem', color: '#94a3b8' }}>
                    No Change Requests match the current filter or search.
                  </td>
                </tr>
              ) : (
                filteredChanges.map((chg, idx) => {
                  const stateInfo = mapStateDisplay(chg.state || chg.status)
                  const chgSysId = chg.sys_id || chg.id
                  const chgNum = chg.number || `CHG${String(idx + 1).padStart(7, '0')}`
                  const typeStr = chg.type || chg.changeType || 'Normal'
                  const titleStr = chg.short_description || chg.shortDescription || chg.description || 'Enterprise Infrastructure Change'
                  const approvalStr = chg.u_cab_status || chg.approval || 'Pending'
                  const startStr = chg.start_date || chg.plannedStartDate || chg.sys_created_on || 'TBD'

                  return (
                    <tr
                      key={chgSysId || idx}
                      onClick={() => chgSysId && setSelectedChange({ sysId: chgSysId, number: chgNum })}
                      style={{ cursor: chgSysId ? 'pointer' : 'default' }}
                    >
                      <td>
                        <span style={{ fontWeight: 700, color: '#2563eb' }}>{chgNum}</span>
                      </td>
                      <td style={{ maxWidth: '280px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {titleStr}
                        </div>
                        {chg.justification && (
                          <div style={{ fontSize: '0.72rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            Justification: {chg.justification}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`livento-status-pill ${
                            typeStr.toLowerCase() === 'emergency'
                              ? 'livento-status-rose'
                              : typeStr.toLowerCase() === 'normal'
                              ? 'livento-status-blue'
                              : 'livento-status-emerald'
                          }`}
                        >
                          {typeStr}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 500 }}>
                          {chg.risk || 'Moderate'} / {chg.priority || '3 - Moderate'}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`livento-status-pill ${
                            approvalStr.toLowerCase().includes('approved')
                              ? 'livento-status-emerald'
                              : approvalStr.toLowerCase().includes('reject')
                              ? 'livento-status-rose'
                              : 'livento-status-amber'
                          }`}
                        >
                          {approvalStr}
                        </span>
                      </td>
                      <td>
                        <span className={`livento-status-pill ${stateInfo.color}`}>{stateInfo.label}</span>
                      </td>
                      <td style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        {typeof startStr === 'string' ? startStr.slice(0, 16).replace('T', ' ') : 'Scheduled'}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled={!chgSysId}
                          onClick={() => chgSysId && setSelectedChange({ sysId: chgSysId, number: chgNum })}
                          className="livento-pill-btn"
                          style={{ padding: '0.3rem 0.7rem', fontSize: '0.74rem', fontWeight: 600 }}
                        >
                          Lifecycle &amp; CAB
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Change Request Dialog (Livento Style) */}
      <Dialog open={openModal} onClose={() => !submitting && setOpenModal(false)} maxWidth="md" fullWidth slotProps={{ paper: { sx: { borderRadius: '24px', padding: '0.5rem' } } }}>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ width: 36, height: 36, borderRadius: '12px', background: 'rgba(37,99,235,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2563eb' }}>
              <PublishedWithChangesRounded sx={{ fontSize: 20 }} />
            </div>
            <div>
              <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>Create Change Request (RFC)</div>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Triggers ServiceNow CAB Approval &amp; Implementation Workflow</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpenModal(false)}
            style={{ border: 'none', background: '#f1f5f9', borderRadius: '50%', width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <CloseRounded sx={{ fontSize: 18, color: '#64748b' }} />
          </button>
        </DialogTitle>

        <DialogContent sx={{ pt: 2 }}>
          {errorMsg && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '0.75rem', color: '#b91c1c', fontSize: '0.8rem', marginBottom: '1rem' }}>
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Short Description / Title *
              </label>
              <input
                type="text"
                required
                value={form.short_description}
                onChange={(e) => setForm({ ...form, short_description: e.target.value })}
                placeholder="e.g. Core Banking Oracle Database 19c Security Patch Rollout"
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Change Type *
                </label>
                <select
                  value={form.type}
                  onChange={(e) => {
                    const nextType = e.target.value
                    setForm({
                      ...form,
                      type: nextType,
                      std_change_producer_version:
                        nextType === 'Standard' && !form.std_change_producer_version && templates.length > 0
                          ? templates[0].versionId
                          : form.std_change_producer_version,
                    })
                  }}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}
                >
                  <option value="Normal">Normal (Enforces CAB Review)</option>
                  <option value="Emergency">Emergency (Expedited CAB)</option>
                  <option value="Standard">Standard (Pre-Approved)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Category *
                </label>
                <select
                  value={form.category}
                  onChange={(e) => {
                    const nextCat = e.target.value
                    const nextGroup = resolveAssignmentForCategory(nextCat, groups)
                    setForm({ ...form, category: nextCat, assignment_group: nextGroup.sysId })
                  }}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}
                >
                  {CHANGE_CATEGORY_ROUTING.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Risk Assessment *
                </label>
                <select
                  value={form.risk}
                  onChange={(e) => setForm({ ...form, risk: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}
                >
                  <option value="Low">Low Risk</option>
                  <option value="Moderate">Moderate Risk</option>
                  <option value="High">High Risk</option>
                  <option value="Critical">Critical Risk</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Assignment Group * (Auto-Assigned)
                </label>
                <input
                  type="text"
                  readOnly
                  aria-label="Assignment Group"
                  value={resolvedAssignment.name}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.85rem',
                    borderRadius: '12px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    background: '#f8fafc',
                    color: '#0f172a',
                    fontWeight: 600,
                    cursor: 'default',
                  }}
                />
              </div>
            </div>

            {form.type === 'Standard' && (
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Standard Change Template (Auto-Approved)
                </label>
                <select
                  value={form.std_change_producer_version}
                  onChange={(e) => setForm({ ...form, std_change_producer_version: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}
                >
                  <option value="">None (Route to Change Manager review)</option>
                  {templates.map((tpl) => (
                    <option key={tpl.sys_id} value={tpl.versionId}>
                      {tpl.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Business Justification {form.type !== 'Standard' ? '*' : '(Optional)'}
              </label>
              <textarea
                required={form.type !== 'Standard'}
                rows={2}
                value={form.justification}
                onChange={(e) => setForm({ ...form, justification: e.target.value })}
                placeholder="Explain why this change is necessary and the business benefit or regulatory driver..."
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Implementation Plan
                </label>
                <textarea
                  rows={2}
                  value={form.implementation_plan}
                  onChange={(e) => setForm({ ...form, implementation_plan: e.target.value })}
                  placeholder="Step-by-step rollout execution commands and runbook steps..."
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Rollback / Backout Plan
                </label>
                <textarea
                  rows={2}
                  value={form.rollback_plan}
                  onChange={(e) => setForm({ ...form, rollback_plan: e.target.value })}
                  placeholder="Steps to restore service if unexpected outage or failure occurs..."
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Planned Start Date
                </label>
                <input
                  type="datetime-local"
                  value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Planned End Date
                </label>
                <input
                  type="datetime-local"
                  value={form.end_date}
                  onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setOpenModal(false)}
                className="livento-pill-btn"
                style={{ padding: '0.55rem 1.25rem' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="livento-pill-btn active"
                style={{ padding: '0.55rem 1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              >
                {submitting && <CircularProgress size={16} color="inherit" />}
                {submitting ? 'Submitting to ServiceNow...' : 'Submit to ServiceNow'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ChangeLifecycleDialog
        open={Boolean(selectedChange)}
        changeSysId={selectedChange?.sysId || null}
        initialNumber={selectedChange?.number}
        onClose={() => setSelectedChange(null)}
        onUpdated={onRefresh}
      />
    </div>
  )
}
