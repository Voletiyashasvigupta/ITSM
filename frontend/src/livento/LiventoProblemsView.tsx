import React, { useState } from 'react'
import { LiventoKpiGrid, type LiventoKpiItem } from './LiventoKpiGrid'
import { ProblemLifecycleDialog } from './ProblemLifecycleDialog'
import { ChangeLifecycleDialog } from './ChangeLifecycleDialog'
import ReportProblemRounded from '@mui/icons-material/ReportProblemRounded'
import SearchRounded from '@mui/icons-material/SearchRounded'
import HourglassEmptyRounded from '@mui/icons-material/HourglassEmptyRounded'
import TaskAltRounded from '@mui/icons-material/TaskAltRounded'
import AddRounded from '@mui/icons-material/AddRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import { Dialog, DialogContent, DialogTitle, CircularProgress } from '@mui/material'

export interface ProblemItem {
  id: string | number
  sysId?: string
  number?: string
  problemNumber?: string
  shortDescription?: string
  short_description?: string
  title?: string
  description?: string
  category?: string
  subcategory?: string
  priority?: string
  state?: string | number
  stateCode?: string
  status?: string
  assignmentGroup?: string
  assignment_group?: any
  assignedTo?: string
  openedBy?: string
  opened_by?: string
  workaround?: string
  cause_notes?: string
  rootCause?: string
  fixNotes?: string
  fix_notes?: string
  resolutionCode?: string
  rfc?: string
  rfcSysId?: string
  knownError?: string
  sys_created_on?: string
  createdAt?: string
}

export interface LiventoProblemsViewProps {
  problems: ProblemItem[]
  isManagerAdmin?: boolean
  incidents?: Array<{
    id: string
    incidentNumber?: string
    shortDescription?: string
    title?: string
    status?: string
    state?: string
  }>
  onNewProblem: (payload: any) => Promise<boolean>
  onOpenIncident?: (incidentSysId: string) => void
  onRefresh: () => void
  setToast?: (msg: string) => void
}

const PROBLEM_SUBCATEGORIES = [
  { value: '', label: '-- Optional --' },
  { value: 'oracle', label: 'Oracle' },
  { value: 'db2', label: 'DB2' },
  { value: 'sql server', label: 'MS SQL Server' },
  { value: 'dns', label: 'DNS' },
  { value: 'dhcp', label: 'DHCP' },
  { value: 'wireless', label: 'Wireless' },
  { value: 'vpn', label: 'VPN' },
  { value: 'ip address', label: 'IP Address' },
  { value: 'os', label: 'Operating System' },
  { value: 'cpu', label: 'CPU' },
  { value: 'memory', label: 'Memory' },
  { value: 'disk', label: 'Disk' },
  { value: 'email', label: 'Email' },
  { value: 'monitor', label: 'Monitor' },
  { value: 'keyboard', label: 'Keyboard' },
  { value: 'mouse', label: 'Mouse' },
]

const computeProblemPriority = (impact: string, urgency: string): string => {
  const imp = impact.trim().charAt(0) || '2'
  const urg = urgency.trim().charAt(0) || '2'
  const matrix: Record<string, string> = {
    '1-1': '1 - Critical',
    '1-2': '2 - High',
    '2-1': '2 - High',
    '1-3': '3 - Moderate',
    '2-2': '3 - Moderate',
    '3-1': '3 - Moderate',
    '2-3': '4 - Low',
    '3-2': '4 - Low',
    '3-3': '5 - Planning',
  }
  return matrix[`${imp}-${urg}`] || '3 - Moderate'
}

const getProblemTriagePreview = (category: string): { group: string; assignee: string; nextState: string } => {
  const c = category.toLowerCase()
  if (c === 'database') return { group: 'Core Banking DBA', assignee: 'Neha Kulkarni', nextState: 'Assess (102)' }
  if (c === 'network') return { group: 'Network Operations Lead', assignee: 'Rohan Mehta', nextState: 'Assess (102)' }
  if (c === 'hardware') return { group: 'Hardware Support Specialist', assignee: 'Daniel Hayes', nextState: 'Assess (102)' }
  return { group: 'Problem Analyzers', assignee: 'Queue Triage', nextState: 'Assess (102)' }
}

export const LiventoProblemsView: React.FC<LiventoProblemsViewProps> = ({
  problems,
  isManagerAdmin = false,
  incidents = [],
  onNewProblem,
  onOpenIncident,
  onRefresh,
  setToast,
}) => {
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [openModal, setOpenModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [selectedProblemSysId, setSelectedProblemSysId] = useState<string | null>(null)
  const [selectedChangeSysId, setSelectedChangeSysId] = useState<string | null>(null)

  const [form, setForm] = useState({
    short_description: '',
    description: '',
    category: 'database',
    subcategory: '',
    impact: '2 - Medium',
    urgency: '2 - Medium',
    assignment_group: '',
    workaround: '',
    cause_notes: '',
    fix_notes: '',
  })

  const computedPriority = computeProblemPriority(form.impact, form.urgency)
  const triagePreview = getProblemTriagePreview(form.category)

  const isRcaOrAssess = (prb: ProblemItem) => {
    const s = String(prb.stateCode || prb.state || prb.status || '').toLowerCase()
    return s === '102' || s === '103' || s === '104' || s.includes('assess') || s.includes('root') || s.includes('fix')
  }

  const isResolvedOrClosed = (prb: ProblemItem) => {
    const s = String(prb.stateCode || prb.state || prb.status || '').toLowerCase()
    return s === '106' || s === '107' || s.includes('resolved') || s.includes('closed')
  }

  const rcaCount = problems.filter(isRcaOrAssess).length
  const knownErrors = problems.filter((p) => !!p.workaround || !!p.knownError).length
  const resolvedCount = problems.filter(isResolvedOrClosed).length
  const activeCount = problems.filter((p) => !isResolvedOrClosed(p)).length

  const kpis: LiventoKpiItem[] = [
    {
      icon: <ReportProblemRounded sx={{ fontSize: 18 }} />,
      iconColor: 'rose',
      label: 'Active Problems',
      value: activeCount,
      trend: `${problems.length} Total in ServiceNow`,
      trendDirection: 'neutral',
      onClick: () => setFilter('All'),
    },
    {
      icon: <SearchRounded sx={{ fontSize: 18 }} />,
      iconColor: 'amber',
      label: 'Known Errors (KEDB)',
      value: knownErrors,
      trend: 'Workarounds Active',
      trendDirection: 'neutral',
      onClick: () => setFilter('Known Error'),
    },
    {
      icon: <HourglassEmptyRounded sx={{ fontSize: 18 }} />,
      iconColor: 'blue',
      label: 'RCA / Fix Active',
      value: rcaCount,
      trend: 'Assess, RCA & Fix',
      trendDirection: 'neutral',
      onClick: () => setFilter('RCA Underway'),
    },
    {
      icon: <TaskAltRounded sx={{ fontSize: 18 }} />,
      iconColor: 'emerald',
      label: 'Resolved & Closed',
      value: resolvedCount,
      trend: 'Click to Sync',
      trendDirection: 'up',
      onClick: () => setFilter('Resolved'),
    },
  ]

  const filteredProblems = problems.filter((prb) => {
    const title = prb.short_description || prb.shortDescription || prb.title || prb.description || ''
    const num = prb.number || prb.problemNumber || String(prb.id) || ''
    const cat = prb.category || ''
    const rfc = prb.rfc || ''
    const assignee = prb.assignedTo || prb.assignmentGroup || ''
    const text = `${title} ${num} ${cat} ${rfc} ${assignee}`.toLowerCase()
    if (search && !text.includes(search.toLowerCase())) return false

    if (filter === 'All') return true
    if (filter === 'Critical') return String(prb.priority || '').includes('1') || String(prb.priority || '').toLowerCase().includes('critical')
    if (filter === 'RCA Underway') return isRcaOrAssess(prb)
    if (filter === 'Known Error') return !!prb.workaround || !!pTruthy(prb.knownError)
    if (filter === 'Resolved') return isResolvedOrClosed(prb)
    return true
  })

  function pTruthy(v: any) {
    return Boolean(v && String(v).toLowerCase() !== 'false')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.short_description.trim()) {
      setErrorMsg('Short description is required.')
      return
    }
    if (!form.description.trim()) {
      setErrorMsg('Detailed problem description is required.')
      return
    }
    setSubmitting(true)
    setErrorMsg('')
    try {
      const payload: Record<string, any> = {
        short_description: form.short_description.trim(),
        description: form.description.trim(),
        category: form.category,
        impact: form.impact,
        urgency: form.urgency,
        priority: computedPriority,
      }
      if (form.subcategory) payload.subcategory = form.subcategory
      if (form.assignment_group) payload.assignment_group = form.assignment_group
      if (form.workaround.trim()) payload.workaround = form.workaround.trim()
      if (form.cause_notes.trim()) payload.cause_notes = form.cause_notes.trim()
      if (form.fix_notes.trim()) payload.fix_notes = form.fix_notes.trim()

      const ok = await onNewProblem(payload)
      if (ok) {
        setOpenModal(false)
        setForm({
          short_description: '',
          description: '',
          category: 'database',
          subcategory: '',
          impact: '2 - Medium',
          urgency: '2 - Medium',
          assignment_group: '',
          workaround: '',
          cause_notes: '',
          fix_notes: '',
        })
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit Problem record.')
    } finally {
      setSubmitting(false)
    }
  }

  const mapProblemState = (stateCodeOrLabel: any) => {
    const raw = String(stateCodeOrLabel || '').trim()
    const s = raw.toLowerCase()
    if (raw === '101' || raw === '1' || s === 'new') return { label: 'New', color: 'livento-status-blue' }
    if (raw === '102' || raw === '2' || s.includes('assess')) return { label: 'Assess', color: 'livento-status-amber' }
    if (raw === '103' || s.includes('root') || s.includes('rca')) return { label: 'Root Cause Analysis', color: 'livento-status-purple' }
    if (raw === '104' || s.includes('fix')) return { label: 'Fix in Progress', color: 'livento-status-blue' }
    if (raw === '106' || raw === '5' || s.includes('resolved')) return { label: 'Resolved', color: 'livento-status-emerald' }
    if (raw === '107' || raw === '6' || s.includes('closed')) return { label: 'Closed', color: 'livento-status-gray' }
    return { label: raw || 'Assess', color: 'livento-status-blue' }
  }

  return (
    <div>
      <LiventoKpiGrid items={kpis} />

      <div className="livento-card" style={{ marginTop: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {['All', 'Critical', 'RCA Underway', 'Known Error', 'Resolved'].map((tab) => (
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
                placeholder="Search PRB, RCA, RFC, assignee..."
                style={{
                  padding: '0.45rem 0.85rem 0.45rem 2rem',
                  borderRadius: 9999,
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                  fontSize: '0.8rem',
                  outline: 'none',
                  width: '230px',
                }}
              />
            </div>

            {isManagerAdmin && (
            <button
              type="button"
              onClick={() => setOpenModal(true)}
              className="livento-pill-btn active"
              style={{ padding: '0.45rem 1rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <AddRounded sx={{ fontSize: 16 }} />
              New Problem Ticket
            </button>
            )}
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="livento-table">
            <thead>
              <tr>
                <th>Problem ID</th>
                <th>Title &amp; Root Cause</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Assignee / Queue</th>
                <th>State</th>
                <th>Raised By</th>
                <th>RFC / Workaround</th>
                <th>Created</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredProblems.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '2.5rem', color: '#94a3b8' }}>
                    No Problem investigations match the current filter or search.
                  </td>
                </tr>
              ) : (
                filteredProblems.map((prb, idx) => {
                  const stateInfo = mapProblemState(prb.stateCode || prb.state || prb.status)
                  const prbNum = prb.number || prb.problemNumber || `PRB${String(idx + 1).padStart(7, '0')}`
                  const titleStr = prb.short_description || prb.shortDescription || prb.title || prb.description || 'Problem Investigation'
                  const catStr = prb.category || 'software'
                  const priorityStr = prb.priority || '3 - Moderate'
                  const workaroundStr = prb.workaround || prb.knownError
                  const createdStr = prb.sys_created_on || prb.createdAt || 'Recent'
                  const realSysId = prb.sysId && /^[0-9a-f]{32}$/i.test(prb.sysId)
                    ? prb.sysId
                    : typeof prb.id === 'string' && /^[0-9a-f]{32}$/i.test(prb.id)
                    ? prb.id
                    : null

                  return (
                    <tr key={realSysId || prb.id || idx}>
                      <td>
                        <span style={{ fontWeight: 700, color: '#1e293b' }}>{prbNum}</span>
                      </td>
                      <td style={{ maxWidth: '280px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {titleStr}
                        </div>
                        {(prb.cause_notes || prb.rootCause) && (
                          <div style={{ fontSize: '0.72rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            RCA: {prb.cause_notes || prb.rootCause}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="livento-status-pill livento-status-blue">{catStr}</span>
                      </td>
                      <td>
                        <span
                          className={`livento-status-pill ${
                            String(priorityStr).includes('1')
                              ? 'livento-status-rose'
                              : String(priorityStr).includes('2')
                              ? 'livento-status-amber'
                              : 'livento-status-gray'
                          }`}
                        >
                          {priorityStr}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.76rem', color: '#334155' }}>
                        <div style={{ fontWeight: 600 }}>{prb.assignedTo || 'Unassigned'}</div>
                        <div style={{ color: '#64748b', fontSize: '0.71rem' }}>{prb.assignmentGroup || 'Pending Queue'}</div>
                      </td>
                      <td>
                        <span className={`livento-status-pill ${stateInfo.color}`}>{stateInfo.label}</span>
                      </td>
                      <td style={{ fontSize: '0.78rem', color: '#334155', fontWeight: 600 }}>
                        {prb.openedBy || prb.opened_by || '—'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'flex-start' }}>
                          {prb.rfc && (
                            <button
                              type="button"
                              onClick={() => prb.rfcSysId && setSelectedChangeSysId(prb.rfcSysId)}
                              className="livento-status-pill livento-status-purple"
                              style={{ border: 'none', cursor: prb.rfcSysId ? 'pointer' : 'default' }}
                            >
                              RFC: {prb.rfc}
                            </button>
                          )}
                          {workaroundStr ? (
                            <span className="livento-status-pill livento-status-emerald" title={String(workaroundStr)}>
                              Workaround Active
                            </span>
                          ) : !prb.rfc ? (
                            <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>Investigating</span>
                          ) : null}
                        </div>
                      </td>
                      <td style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        {typeof createdStr === 'string' ? createdStr.slice(0, 16).replace('T', ' ') : 'Recent'}
                      </td>
                      <td>
                        <button
                          type="button"
                          disabled={!realSysId}
                          onClick={() => realSysId && setSelectedProblemSysId(realSysId)}
                          className="livento-pill-btn"
                          style={{
                            padding: '0.35rem 0.75rem',
                            fontSize: '0.75rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            opacity: realSysId ? 1 : 0.45,
                          }}
                        >
                          Manage
                          <ArrowForwardRounded sx={{ fontSize: 14 }} />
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

      {/* New Problem Investigation Dialog */}
      <Dialog open={openModal} onClose={() => !submitting && setOpenModal(false)} maxWidth="md" fullWidth slotProps={{ paper: { sx: { borderRadius: '24px', padding: '0.5rem' } } }}>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ width: 36, height: 36, borderRadius: '12px', background: 'rgba(244,63,94,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f43f5e' }}>
              <ReportProblemRounded sx={{ fontSize: 20 }} />
            </div>
            <div>
              <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>Log Problem Investigation (ServiceNow ITIL)</div>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Triggers Automated Problem Triage, RCA Routing &amp; Normal Change Creation</div>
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

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Problem Title / Issue Summary *
              </label>
              <input
                type="text"
                required
                value={form.short_description}
                onChange={(e) => setForm({ ...form, short_description: e.target.value })}
                placeholder="e.g. Recurring Oracle DB Connection Exhaustion in Core Banking Cluster"
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Category *
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}
                >
                  <option value="database">Database</option>
                  <option value="network">Network</option>
                  <option value="hardware">Hardware</option>
                  <option value="software">Software</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Subcategory
                </label>
                <select
                  value={form.subcategory}
                  onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}
                >
                  {PROBLEM_SUBCATEGORIES.map((sc) => (
                    <option key={sc.value} value={sc.value}>{sc.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Impact
                </label>
                <select
                  value={form.impact}
                  onChange={(e) => setForm({ ...form, impact: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}
                >
                  <option value="1 - High">1 - High</option>
                  <option value="2 - Medium">2 - Medium</option>
                  <option value="3 - Low">3 - Low</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Urgency
                </label>
                <select
                  value={form.urgency}
                  onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}
                >
                  <option value="1 - High">1 - High</option>
                  <option value="2 - Medium">2 - Medium</option>
                  <option value="3 - Low">3 - Low</option>
                </select>
              </div>
            </div>

            <div
              style={{
                padding: '0.65rem 0.85rem',
                borderRadius: '12px',
                background: '#f0f9ff',
                border: '1px solid #bae6fd',
                fontSize: '0.78rem',
                color: '#1e293b',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.2rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>Computed Priority: {computedPriority}</span>
                <span>Target State: {triagePreview.nextState}</span>
              </div>
              <div style={{ color: '#475569' }}>
                {form.assignment_group
                  ? 'Manual Assignment Group selected (ServiceNow Problem Investigation workflow also executes on creation).'
                  : `Auto-Triage Preview: ${triagePreview.group} -> ${triagePreview.assignee}. Move to RCA (103) / Fix in Progress (104) with Cause Notes to auto-create Normal Change.`}
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Investigation Assignment Group
              </label>
              <select
                value={form.assignment_group}
                onChange={(e) => setForm({ ...form, assignment_group: e.target.value })}
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}
              >
                <option value="">Auto-Route via ServiceNow RCA Triage Workflow</option>
                <option value="a23a63ce2fbc17107528118a6fa4e34a">Core Banking DBA</option>
                <option value="653a23ce2fbc17107528118a6fa4e3b0">Network Operations Lead</option>
                <option value="4a3a63ce2fbc17107528118a6fa4e326">Hardware Support Specialist</option>
                <option value="0c4e7b573b331300ad3cc9bb34efc461">Problem Analyzers</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Detailed Problem Symptoms &amp; Recurrence History *
              </label>
              <textarea
                required
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe underlying symptoms, frequency, associated incident numbers, and business impact..."
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Root Cause Notes (cause_notes)
                </label>
                <textarea
                  rows={2}
                  value={form.cause_notes}
                  onChange={(e) => setForm({ ...form, cause_notes: e.target.value })}
                  placeholder="Initial RCA findings (enables Auto-Change on RCA/Fix stage)..."
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.83rem', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Fix Notes / Impl. Plan (fix_notes)
                </label>
                <textarea
                  rows={2}
                  value={form.fix_notes}
                  onChange={(e) => setForm({ ...form, fix_notes: e.target.value })}
                  placeholder="Proposed fix steps (feeds Normal Change & Incident resolution)..."
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.83rem', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Known Workaround (KEDB)
                </label>
                <textarea
                  rows={2}
                  value={form.workaround}
                  onChange={(e) => setForm({ ...form, workaround: e.target.value })}
                  placeholder="Immediate mitigation for support..."
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.83rem', outline: 'none' }}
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
                {submitting ? 'Submitting to ServiceNow...' : 'Submit Problem to ServiceNow'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ProblemLifecycleDialog
        open={Boolean(selectedProblemSysId)}
        problemSysId={selectedProblemSysId}
        isManagerAdmin={isManagerAdmin}
        availableIncidents={incidents}
        onClose={() => setSelectedProblemSysId(null)}
        onUpdated={onRefresh}
        onOpenIncident={onOpenIncident}
        onOpenChange={(changeId) => setSelectedChangeSysId(changeId)}
        setToast={setToast}
      />

      <ChangeLifecycleDialog
        open={Boolean(selectedChangeSysId)}
        changeSysId={selectedChangeSysId}
        onClose={() => setSelectedChangeSysId(null)}
        onUpdated={onRefresh}
      />
    </div>
  )
}
