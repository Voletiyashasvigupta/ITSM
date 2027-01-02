import React, { useState } from 'react'
import { LiventoKpiGrid, type LiventoKpiItem } from './LiventoKpiGrid'
import TaskAltRounded from '@mui/icons-material/TaskAltRounded'
import HourglassEmptyRounded from '@mui/icons-material/HourglassEmptyRounded'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import CancelRounded from '@mui/icons-material/CancelRounded'
import SearchRounded from '@mui/icons-material/SearchRounded'
import DoneRounded from '@mui/icons-material/DoneRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import CircularProgress from '@mui/material/CircularProgress'

export interface ApprovalItem {
  id: string
  requestId: string
  requestNumber: string
  title: string
  employee: string
  initials?: string
  requested: string
  decision?: string
  department?: string
  amount?: string
  approvalSource?: 'SYSTEM_AUTO' | 'MANUAL' | string
  approverId?: string
  comment?: string
  decidedAt?: string
}

export interface LiventoApprovalsViewProps {
  approvals: ApprovalItem[]
  currentUserId?: string
  onApprove: (id: string) => Promise<void> | void
  onReject: (id: string) => Promise<void> | void
  onRefresh?: () => void
}

export const LiventoApprovalsView: React.FC<LiventoApprovalsViewProps> = ({
  approvals,
  currentUserId,
  onApprove,
  onReject,
}) => {
  const [filter, setFilter] = useState<'My Approvals' | 'Approved by Me' | 'Rejected by Me' | 'Auto-Approved' | 'All'>('My Approvals')
  const [search, setSearch] = useState('')
  const [actingId, setActingId] = useState<string | null>(null)

  const isAuto = (a: ApprovalItem) =>
    a.approvalSource === 'SYSTEM_AUTO' || /auto[- ]?approv|pre[- ]?approved|system[- ]?generated/i.test(a.comment || '')
  const isMine = (a: ApprovalItem) =>
    !currentUserId || !a.approverId || a.approverId === currentUserId

  const pendingList = approvals.filter((a) => (!a.decision || a.decision === 'PENDING') && isMine(a))
  const approvedByMeList = approvals.filter((a) => a.decision === 'APPROVED' && !isAuto(a) && isMine(a))
  const rejectedByMeList = approvals.filter((a) => a.decision === 'REJECTED' && isMine(a))
  const autoApprovedList = approvals.filter((a) => a.decision === 'APPROVED' && isAuto(a))

  const kpis: LiventoKpiItem[] = [
    {
      icon: <HourglassEmptyRounded sx={{ fontSize: 18 }} />,
      iconColor: 'amber',
      label: 'My Pending Approvals',
      value: pendingList.length,
      trend: pendingList.length > 0 ? 'Requires Decision' : 'All Clear ✓',
      trendDirection: pendingList.length > 0 ? 'neutral' : 'up',
      onClick: () => setFilter('My Approvals'),
    },
    {
      icon: <CheckCircleRounded sx={{ fontSize: 18 }} />,
      iconColor: 'emerald',
      label: 'Approved by Me',
      value: approvedByMeList.length,
      trend: 'Manual decisions',
      trendDirection: 'up',
      onClick: () => setFilter('Approved by Me'),
    },
    {
      icon: <CancelRounded sx={{ fontSize: 18 }} />,
      iconColor: 'blue',
      label: 'Rejected by Me',
      value: rejectedByMeList.length,
      trend: 'Manual decisions',
      trendDirection: 'neutral',
      onClick: () => setFilter('Rejected by Me'),
    },
    {
      icon: <TaskAltRounded sx={{ fontSize: 18 }} />,
      iconColor: 'purple',
      label: 'Auto-Approved',
      value: autoApprovedList.length,
      trend: 'System-generated',
      trendDirection: 'up',
      onClick: () => setFilter('Auto-Approved'),
    },
  ]

  const filteredApprovals = approvals.filter((app) => {
    const text = `${app.requestNumber} ${app.title} ${app.employee} ${app.department || ''} ${app.comment || ''}`.toLowerCase()
    if (search && !text.includes(search.toLowerCase())) return false

    const isPending = !app.decision || app.decision === 'PENDING'
    if (filter === 'My Approvals') return isPending && isMine(app)
    if (filter === 'Approved by Me') return app.decision === 'APPROVED' && !isAuto(app) && isMine(app)
    if (filter === 'Rejected by Me') return app.decision === 'REJECTED' && isMine(app)
    if (filter === 'Auto-Approved') return app.decision === 'APPROVED' && isAuto(app)
    return true
  })

  const handleDirectApprove = async (id: string) => {
    try {
      setActingId(id)
      await onApprove(id)
    } finally {
      setActingId(null)
    }
  }

  const handleDirectReject = async (id: string) => {
    try {
      setActingId(id)
      await onReject(id)
    } finally {
      setActingId(null)
    }
  }

  return (
    <div>
      {/* 4 KPI Summary Cards */}
      <LiventoKpiGrid items={kpis} />

      {/* Main Approval Queue Card */}
      <div className="livento-card">
        {/* Header with Title, Count Badge, Search, and Filters */}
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
              Approval Queue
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
              {filteredApprovals.length} Records
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            {/* Search Input */}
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
                placeholder="Search approvals..."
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
            <div style={{ display: 'flex', gap: 4, background: '#f1f5f9', padding: 3, borderRadius: 9999, flexWrap: 'wrap' }}>
              {(['My Approvals', 'Approved by Me', 'Rejected by Me', 'Auto-Approved', 'All'] as const).map((pill) => (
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
                  {pill}{' '}
                  {pill === 'My Approvals'
                    ? `(${pendingList.length})`
                    : pill === 'Approved by Me'
                      ? `(${approvedByMeList.length})`
                      : pill === 'Rejected by Me'
                        ? `(${rejectedByMeList.length})`
                        : pill === 'Auto-Approved'
                          ? `(${autoApprovedList.length})`
                          : ''}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Approvals Table */}
        <div className="livento-table-wrap">
          <table className="livento-table">
            <thead>
              <tr>
                <th>REQUEST NUMBER & SUMMARY</th>
                <th>REQUESTER</th>
                <th>DECISION SCOPE</th>
                <th>STATUS</th>
                <th>SUBMITTED</th>
                <th style={{ textAlign: 'right' }}>DIRECT APPROVAL ACTION</th>
              </tr>
            </thead>
            <tbody>
              {filteredApprovals.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                      <CheckCircleRounded sx={{ fontSize: 36, color: '#10b981', opacity: 0.8 }} />
                      <div style={{ fontWeight: 700, fontSize: 14, color: '#1e293b' }}>
                        No pending approvals in this view
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        All requests within your reporting hierarchy have been reviewed.
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredApprovals.map((app) => {
                  const isPending = !app.decision || app.decision === 'PENDING'
                  const isApproved = app.decision === 'APPROVED'
                  const isRejected = app.decision === 'REJECTED'
                  const isBusy = actingId === app.id
                  const initials = app.initials || (app.employee ? app.employee.slice(0, 2).toUpperCase() : 'REQ')

                  return (
                    <tr key={app.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 10,
                              background: isApproved ? '#dcfce7' : isRejected ? '#fee2e2' : '#fef3c7',
                              color: isApproved ? '#16a34a' : isRejected ? '#dc2626' : '#d97706',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              fontSize: 11,
                            }}
                          >
                            {initials}
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, color: '#0f172a' }}>{app.requestNumber}</div>
                            <div
                              style={{
                                fontSize: 11,
                                color: '#64748b',
                                maxWidth: 260,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {app.title}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>{app.employee}</div>
                        <div style={{ fontSize: 10, color: '#94a3b8' }}>{app.department || 'Direct Report'}</div>
                      </td>

                      <td>
                        <span
                          style={{
                            background: isAuto(app) ? '#f3e8ff' : '#e0f2fe',
                            color: isAuto(app) ? '#7e22ce' : '#0369a1',
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: 6,
                            textTransform: 'uppercase',
                            letterSpacing: 0.4,
                          }}
                        >
                          {isAuto(app) ? 'System Auto' : 'Manual'}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`livento-status-pill ${
                            isApproved
                              ? 'livento-status-emerald'
                              : isRejected
                              ? 'livento-status-rose'
                              : 'livento-status-amber'
                          }`}
                        >
                          ● {isApproved ? 'APPROVED' : isRejected ? 'REJECTED' : 'PENDING DECISION'}
                        </span>
                      </td>

                      <td>
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>
                          {app.requested || 'Today'}
                        </span>
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        {isPending ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDirectApprove(app.id)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: 9999,
                                padding: '6px 14px',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: isBusy ? 'not-allowed' : 'pointer',
                                boxShadow: '0 2px 6px rgba(16, 185, 129, 0.3)',
                                transition: 'all 0.15s ease',
                              }}
                              title="Approve this service request"
                            >
                              {isBusy ? (
                                <CircularProgress size={12} color="inherit" />
                              ) : (
                                <DoneRounded sx={{ fontSize: 14 }} />
                              )}
                              Approve
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDirectReject(app.id)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: '#fff1f2',
                                color: '#e11d48',
                                border: '1px solid #fecdd3',
                                borderRadius: 9999,
                                padding: '5px 12px',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: isBusy ? 'not-allowed' : 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                              title="Reject this service request"
                            >
                              <CloseRounded sx={{ fontSize: 14 }} />
                              Reject
                            </button>
                          </div>
                        ) : isApproved ? (
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#16a34a', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <CheckCircleRounded sx={{ fontSize: 14 }} /> Approved
                          </span>
                        ) : (
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#dc2626', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <CancelRounded sx={{ fontSize: 14 }} /> Rejected
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
