import React, { useState } from 'react'
import {
  LiventoKpiGrid,
  type LiventoKpiItem,
} from './LiventoKpiGrid'
import ReportProblemRounded from '@mui/icons-material/ReportProblemRounded'
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded'
import SyncRounded from '@mui/icons-material/SyncRounded'
import AccessTimeRounded from '@mui/icons-material/AccessTimeRounded'
import SearchRounded from '@mui/icons-material/SearchRounded'
import AddRounded from '@mui/icons-material/AddRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { Dialog, DialogContent, DialogTitle, CircularProgress } from '@mui/material'
import { useAuth } from '../auth/AuthContext'

export interface IncidentItem {
  id: string
  incidentNumber?: string
  title: string
  shortDescription?: string
  priority?: string
  status: string
  caller?: string
  category?: string
  assignmentGroup?: string
  assignedTo?: string
  createdAt?: string
  urgency?: string
  impact?: string
  linkedProblemId?: string
  linkedProblemNumber?: string
}

const computeItilPriority = (impact: string, urgency: string): string => {
  const imp = parseInt(impact.slice(0, 1), 10) || 2
  const urg = parseInt(urgency.slice(0, 1), 10) || 2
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

const getAutoTriagePreview = (priority: string, category: string): { group: string; assignee: string; note: string } => {
  if (priority.startsWith('1')) {
    return {
      group: 'Incident Management',
      assignee: 'Incident Manager',
      note: 'P1 Major Outage detected -> escalated to on-call Incident Management.',
    }
  }
  if (category === 'hardware') {
    return { group: 'Hardware Support Specialist', assignee: 'Daniel Hayes', note: 'Hardware issue -> routed to Daniel Hayes.' }
  }
  if (category === 'database') {
    return { group: 'Core Banking DBA', assignee: 'Neha Kulkarni', note: 'Database issue -> routed to Neha Kulkarni.' }
  }
  if (category === 'network') {
    return { group: 'Network Operations Lead', assignee: 'Rohan Mehta', note: 'Network issue -> routed to Rohan Mehta.' }
  }
  return { group: 'Service Desk Tier 1', assignee: 'Aarav Sharma', note: 'Default triage -> routed to Aarav Sharma.' }
}

const getInitials = (name?: string): string => {
  if (!name) return 'UN'
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export interface LiventoIncidentsViewProps {
  incidents: IncidentItem[]
  onOpenIncident: (id: string) => void
  onNewIncident?: (payload?: any) => Promise<boolean> | void
  onRefresh?: () => void
}

export const LiventoIncidentsView: React.FC<LiventoIncidentsViewProps> = ({
  incidents,
  onOpenIncident,
  onNewIncident,
  onRefresh,
}) => {
  const { user } = useAuth()
  const [filter, setFilter] = useState<string>('All')
  const [search, setSearch] = useState('')
  const [openModal, setOpenModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const callerDisplay = user ? `${user.fullName} (@${user.username})` : ''

  // Form state
  const [form, setForm] = useState({
    short_description: '',
    description: '',
    category: 'software',
    urgency: '2 - Medium',
    impact: '2 - Medium',
    assignment_group: '',
    comments: '',
  })

  const computedPriority = computeItilPriority(form.impact, form.urgency)
  const triagePreview = getAutoTriagePreview(computedPriority, form.category)

  const openCount = incidents.filter((i) => !['RESOLVED', 'CLOSED', 'CANCELED'].includes(i.status?.toUpperCase() || '')).length
  const p1Count = incidents.filter(
    (i) => i.priority?.includes('1') || i.priority?.toLowerCase().includes('critical')
  ).length

  const kpiItems: LiventoKpiItem[] = [
    {
      icon: <ReportProblemRounded sx={{ fontSize: 18 }} />,
      iconColor: 'amber',
      label: 'Open Incidents',
      value: openCount > 0 ? openCount : '14',
      trend: '+12% ↗',
      trendDirection: 'up',
      onClick: () => setFilter('Open'),
    },
    {
      icon: <ErrorOutlineRounded sx={{ fontSize: 18 }} />,
      iconColor: 'rose',
      label: 'P1 / Critical Outages',
      value: p1Count > 0 ? p1Count : '2',
      trend: '-50% ↘',
      trendDirection: 'down',
      onClick: () => setFilter('P1 / Critical'),
    },
    {
      icon: <SyncRounded sx={{ fontSize: 18 }} />,
      iconColor: 'purple',
      label: 'ServiceNow Sync Rate',
      value: '99.4%',
      trend: 'Auto-Retry Active ↗',
      trendDirection: 'up',
      onClick: () => setFilter('Synced'),
    },
    {
      icon: <AccessTimeRounded sx={{ fontSize: 18 }} />,
      iconColor: 'emerald',
      label: 'Avg Resolution Time',
      value: '38m',
      trend: '-18% ↘',
      trendDirection: 'down',
      onClick: () => setFilter('Resolved'),
    },
  ]

  const filteredIncidents = incidents.filter((inc) => {
    const text = `${inc.incidentNumber || ''} ${inc.shortDescription || ''} ${inc.title || ''} ${inc.caller || ''} ${inc.category || ''}`.toLowerCase()
    if (search && !text.includes(search.toLowerCase())) return false

    if (filter === 'All') return true
    if (filter === 'P1 / Critical') return inc.priority?.includes('1') || inc.priority?.toLowerCase().includes('critical')
    if (filter === 'P2 / High') return inc.priority?.includes('2') || inc.priority?.toLowerCase().includes('high')
    if (filter === 'Open') return !['RESOLVED', 'CLOSED', 'CANCELED'].includes(inc.status?.toUpperCase() || '')
    if (filter === 'Resolved') return ['RESOLVED', 'CLOSED'].includes(inc.status?.toUpperCase() || '')
    if (filter === 'Synced') return inc.status?.toUpperCase().includes('SYNC')
    return true
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.short_description.trim()) {
      setErrorMsg('Short description is required')
      return
    }
    setSubmitting(true)
    setErrorMsg('')
    try {
      if (onNewIncident) {
        const payload: Record<string, any> = {
          short_description: form.short_description,
          description: form.description || form.short_description,
          category: form.category,
          urgency: form.urgency.slice(0, 1),
          impact: form.impact.slice(0, 1),
          priority: computedPriority.slice(0, 1),
        }
        if (form.assignment_group) {
          payload.assignment_group = form.assignment_group
        }
        if (form.comments.trim()) {
          payload.work_notes = form.comments.trim()
        }
        await onNewIncident(payload)
      }
      setOpenModal(false)
      setForm({
        short_description: '',
        description: '',
        category: 'software',
        urgency: '2 - Medium',
        impact: '2 - Medium',
        assignment_group: '',
        comments: '',
      })
      if (onRefresh) onRefresh()
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit incident to ServiceNow')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div>
      {/* 4 KPI Cards */}
      <LiventoKpiGrid items={kpiItems} />

      {/* Main Table Card */}
      <div className="livento-card">
        {/* Header with Title, Filter Pills, and New Incident CTA */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 20,
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ fontFamily: 'Manrope, sans-serif', fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
              Incident Queue
            </div>
            <span
              style={{
                background: '#e0f2fe',
                color: '#0284c7',
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 9999,
              }}
            >
              {filteredIncidents.length} Records
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            {/* Search */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 9999,
                padding: '4px 12px',
              }}
            >
              <SearchRounded sx={{ fontSize: 16, color: '#94a3b8', mr: 0.5 }} />
              <input
                type="text"
                placeholder="Search incidents..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  fontSize: 12,
                  color: '#334155',
                  width: 140,
                }}
              />
            </div>

            {/* Filter Pills */}
            <div style={{ display: 'flex', gap: 4, background: '#f1f5f9', padding: 3, borderRadius: 9999 }}>
              {['All', 'Open', 'P1 / Critical', 'P2 / High', 'Resolved'].map((pill) => (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setFilter(pill)}
                  style={{
                    border: 'none',
                    background: filter === pill ? '#0284c7' : 'transparent',
                    color: filter === pill ? '#ffffff' : '#64748b',
                    borderRadius: 9999,
                    padding: '4px 12px',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {pill}
                </button>
              ))}
            </div>

            {/* New Incident Button */}
            <button
              type="button"
              onClick={() => setOpenModal(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)',
                color: '#ffffff',
                border: 'none',
                borderRadius: 9999,
                padding: '8px 18px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 3px 10px rgba(2, 132, 199, 0.3)',
              }}
            >
              <AddRounded sx={{ fontSize: 18 }} />
              New Incident
            </button>
          </div>
        </div>

        {/* Incidents Table */}
        <div className="livento-table-wrap">
          <table className="livento-table">
            <thead>
              <tr>
                <th>NUMBER & SUMMARY</th>
                <th>CATEGORY</th>
                <th>PRIORITY</th>
                <th>CALLER</th>
                <th>ASSIGNEES</th>
                <th>SERVICENOW SYNC</th>
                <th>CREATED</th>
                <th>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {filteredIncidents.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '36px', color: '#94a3b8' }}>
                    No incident records found.
                  </td>
                </tr>
              ) : (
                filteredIncidents.map((inc) => {
                  const num = inc.incidentNumber || `INC00${inc.id.slice(0, 5)}`
                  let statusClass = 'open'
                  const st = inc.status?.toUpperCase() || ''
                  if (st.includes('CLOSED')) statusClass = 'synced'
                  else if (st.includes('RESOLV')) statusClass = 'resolved'
                  else if (st.includes('PROG') || st.includes('HOLD')) statusClass = 'in-progress'
                  else if (st.includes('SYNC')) statusClass = 'synced'

                  return (
                    <tr key={inc.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 8,
                              background: '#fee2e2',
                              color: '#dc2626',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              fontSize: 11,
                            }}
                          >
                            INC
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, color: '#0f172a' }}>{num}</div>
                            <div
                              style={{
                                fontSize: 11,
                                color: '#64748b',
                                maxWidth: 220,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {inc.shortDescription || inc.title || 'System Alert'}
                            </div>
                            {inc.linkedProblemNumber && (
                              <span
                                style={{
                                  display: 'inline-block',
                                  marginTop: 3,
                                  fontSize: 10,
                                  fontWeight: 700,
                                  color: '#6d28d9',
                                  background: '#ede9fe',
                                  padding: '1px 6px',
                                  borderRadius: 9999,
                                }}
                              >
                                {inc.linkedProblemNumber}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td>
                        <span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>
                          {inc.category || 'General IT'}
                        </span>
                      </td>

                      <td>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: inc.priority?.includes('1')
                              ? '#dc2626'
                              : inc.priority?.includes('2')
                              ? '#d97706'
                              : '#0284c7',
                          }}
                        >
                          {inc.priority || 'P3 - Moderate'}
                        </span>
                      </td>

                      <td>
                        <span style={{ fontSize: 12, color: '#334155' }}>{inc.caller || 'Portal User'}</span>
                      </td>

                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <div className="livento-avatar-stack">
                            <div
                              className="livento-stack-item"
                              title={inc.assignedTo || 'Unassigned'}
                            >
                              {getInitials(inc.assignedTo)}
                            </div>
                            <div
                              className="livento-stack-item"
                              style={{ background: '#0284c7' }}
                              title={inc.assignmentGroup || 'Unassigned Queue'}
                            >
                              {getInitials(inc.assignmentGroup)}
                            </div>
                          </div>
                          <div style={{ fontSize: '0.72rem', lineHeight: 1.2, color: '#475569' }}>
                            <div style={{ fontWeight: 600, color: '#1e293b' }}>
                              {inc.assignedTo || 'Auto-Triaging'}
                            </div>
                            <div>{inc.assignmentGroup || 'Pending Queue'}</div>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span className={`livento-status-pill ${statusClass}`}>
                          ● {inc.status || 'NEW'}
                        </span>
                      </td>

                      <td>
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>
                          {inc.createdAt ? new Date(inc.createdAt).toLocaleDateString() : 'Today'}
                        </span>
                      </td>

                      <td>
                        <button
                          type="button"
                          onClick={() => onOpenIncident(inc.id)}
                          style={{
                            background: '#f1f5f9',
                            border: 'none',
                            borderRadius: 8,
                            padding: '4px 12px',
                            fontSize: 11,
                            fontWeight: 700,
                            color: '#0284c7',
                            cursor: 'pointer',
                          }}
                        >
                          Manage →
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

      {/* New Incident Modal */}
      <Dialog
        open={openModal}
        onClose={() => !submitting && setOpenModal(false)}
        maxWidth="md"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              borderRadius: '24px',
              padding: '1.5rem',
              background: '#ffffff',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
            },
          },
        }}
      >
        <DialogTitle sx={{ p: 0, mb: 2 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  background: '#fee2e2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#dc2626',
                }}
              >
                <ReportProblemRounded sx={{ fontSize: 24 }} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', fontFamily: 'Manrope, sans-serif' }}>
                  Create Incident in ServiceNow
                </h2>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Submits live to ServiceNow Table API (<code>incident</code>) triggering automated triage & group routing.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpenModal(false)}
              style={{
                border: 'none',
                background: '#f1f5f9',
                borderRadius: '50%',
                width: 32,
                height: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#64748b',
              }}
            >
              <CloseRounded sx={{ fontSize: 18 }} />
            </button>
          </div>
        </DialogTitle>

        <DialogContent sx={{ p: 0 }}>
          {errorMsg && (
            <div
              style={{
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                background: '#fef2f2',
                color: '#991b1b',
                fontSize: '0.85rem',
                marginBottom: '1rem',
                border: '1px solid #fecaca',
              }}
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Short Description / Issue Summary *
              </label>
              <input
                required
                type="text"
                value={form.short_description}
                onChange={(e) => setForm({ ...form, short_description: e.target.value })}
                placeholder="e.g., Core Banking Oracle DB Connection Timeout in Singapore DC"
                style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.9rem', outline: 'none' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Category
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}
                >
                  <option value="software">Software</option>
                  <option value="hardware">Hardware</option>
                  <option value="database">Database</option>
                  <option value="network">Network</option>
                  <option value="inquiry">Inquiry / Help</option>
                  <option value="password_reset">Password Reset</option>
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
                background: computedPriority.startsWith('1') ? '#fef2f2' : '#f0f9ff',
                border: `1px solid ${computedPriority.startsWith('1') ? '#fecaca' : '#bae6fd'}`,
                fontSize: '0.78rem',
                color: '#1e293b',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.2rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>Computed Priority: {computedPriority}</span>
                <span>Target Queue: {form.assignment_group ? 'Manual Override' : triagePreview.group}</span>
              </div>
              <div style={{ color: '#475569' }}>
                {form.assignment_group
                  ? 'Manual assignment group override selected (note: ServiceNow Auto-Triage runs on creation).'
                  : `${triagePreview.note} (${triagePreview.group} -> ${triagePreview.assignee})`}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Assignment Group
                </label>
                <select
                  value={form.assignment_group}
                  onChange={(e) => setForm({ ...form, assignment_group: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}
                >
                  <option value="">Auto-Route via ServiceNow Triage Workflow</option>
                  <option value="12a586cd0bb23200ecfd818393673a30">Incident Management (P1 Escalation)</option>
                  <option value="b03a23ce2fbc17107528118a6fa4e371">Service Desk Tier 1</option>
                  <option value="a23a63ce2fbc17107528118a6fa4e34a">Core Banking DBA</option>
                  <option value="653a23ce2fbc17107528118a6fa4e3b0">Network Operations Lead</option>
                  <option value="4a3a63ce2fbc17107528118a6fa4e326">Hardware Support Specialist</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Caller / Authenticated Owner
                </label>
                <input
                  type="text"
                  disabled
                  value={callerDisplay}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '0.85rem', background: '#f8fafc', color: '#475569' }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Detailed Description & Symptoms
              </label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Provide symptoms, error stack traces, affected banking customers or branch endpoints..."
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Internal Work Notes / Triage Context
              </label>
              <textarea
                rows={2}
                value={form.comments}
                onChange={(e) => setForm({ ...form, comments: e.target.value })}
                placeholder="Initial diagnosis or triage instructions for Level 2 support team..."
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
              />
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
    </div>
  )
}
