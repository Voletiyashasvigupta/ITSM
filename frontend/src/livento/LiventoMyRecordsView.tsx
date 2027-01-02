import React, { useMemo, useState } from 'react'
import { LiventoKpiGrid, type LiventoKpiItem } from './LiventoKpiGrid'
import SearchRounded from '@mui/icons-material/SearchRounded'
import AssignmentIndRounded from '@mui/icons-material/AssignmentIndRounded'
import ReportProblemRounded from '@mui/icons-material/ReportProblemRounded'
import ShoppingCartRounded from '@mui/icons-material/ShoppingCartRounded'
import BugReportRounded from '@mui/icons-material/BugReportRounded'
import ChangeCircleRounded from '@mui/icons-material/ChangeCircleRounded'
import type { PortalUser } from '../auth/AuthContext'

export interface LiventoMyRecordsViewProps {
  user: PortalUser
  requestsList: any[]
  incidentsList: any[]
  problemsList: any[]
  changesList: any[]
  onOpenRequest: (req: any) => void
  onOpenIncident: (id: string) => void
  onNavigate?: (page: string) => void
}

type UnifiedRecord = {
  key: string
  module: 'Request' | 'Incident' | 'Problem' | 'Change'
  number: string
  title: string
  status: string
  createdAt: string
  createdBy: string
  raw: any
}

function norm(val: unknown): string {
  if (val === null || val === undefined) return ''
  if (typeof val === 'object') {
    const o = val as { display_value?: unknown; value?: unknown }
    return String(o.display_value ?? o.value ?? '')
  }
  return String(val)
}

function matchesUser(user: PortalUser, ...candidates: unknown[]): boolean {
  const tokens = [user.id, user.username, user.email, user.fullName]
    .filter(Boolean)
    .map((s) => String(s).trim().toLowerCase())
  if (tokens.length === 0) return false
  return candidates.some((c) => {
    const v = norm(c).trim().toLowerCase()
    return v !== '' && tokens.some((t) => v === t || v.includes(t))
  })
}

export const LiventoMyRecordsView: React.FC<LiventoMyRecordsViewProps> = ({
  user,
  requestsList,
  incidentsList,
  problemsList,
  changesList,
  onOpenRequest,
  onOpenIncident,
  onNavigate,
}) => {
  const [moduleFilter, setModuleFilter] = useState<'All' | 'Request' | 'Incident' | 'Problem' | 'Change'>('All')
  const [search, setSearch] = useState('')

  const myRecords = useMemo<UnifiedRecord[]>(() => {
    const out: UnifiedRecord[] = []

    for (const r of requestsList) {
      if (matchesUser(user, r.requesterId, r.requestedForId, r.openedBy, r.createdBy)) {
        out.push({
          key: `req-${r.id || r.requestNumber}`,
          module: 'Request',
          number: r.serviceNowRitmNumber || r.serviceNowNumber || r.id || 'REQ',
          title: r.title || r.serviceName || 'Service Request',
          status: r.status || 'OPEN',
          createdAt: r.createdAt || r.date || '',
          createdBy: r.requesterName || user.fullName || user.username || '',
          raw: r,
        })
      }
    }

    for (const i of incidentsList) {
      if (matchesUser(user, i.callerId, i.callerName, i.reporter, i.openedBy, i.createdBy)) {
        out.push({
          key: `inc-${i.id || i.incidentNumber}`,
          module: 'Incident',
          number: i.incidentNumber || i.number || i.id || 'INC',
          title: i.shortDescription || i.title || 'Incident',
          status: i.state || i.status || 'Open',
          createdAt: i.openedAt || i.createdAt || '',
          createdBy: i.callerName || i.reporter || user.fullName || user.username || '',
          raw: i,
        })
      }
    }

    for (const p of problemsList) {
      if (matchesUser(user, p.openedBy, p.createdBy, p.assignedTo)) {
        out.push({
          key: `prb-${p.sysId || p.id || p.number}`,
          module: 'Problem',
          number: norm(p.number) || p.id || 'PRB',
          title: norm(p.shortDescription || p.short_description || p.title) || 'Problem',
          status: norm(p.state || p.status) || 'New',
          createdAt: norm(p.createdAt || p.sys_created_on) || '',
          createdBy: norm(p.openedBy || p.opened_by || p.createdBy) || user.fullName || '',
          raw: p,
        })
      }
    }

    for (const c of changesList) {
      if (matchesUser(user, c.requestedBy, c.openedBy, c.createdBy, c.assignedTo)) {
        out.push({
          key: `chg-${c.sysId || c.id || c.number}`,
          module: 'Change',
          number: norm(c.number) || c.id || 'CHG',
          title: norm(c.shortDescription || c.short_description || c.title) || 'Change Request',
          status: norm(c.state || c.status) || 'New',
          createdAt: norm(c.createdAt || c.sys_created_on) || '',
          createdBy: norm(c.requestedBy || c.openedBy || c.createdBy) || user.fullName || '',
          raw: c,
        })
      }
    }

    return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  }, [user, requestsList, incidentsList, problemsList, changesList])

  const counts = {
    Request: myRecords.filter((r) => r.module === 'Request').length,
    Incident: myRecords.filter((r) => r.module === 'Incident').length,
    Problem: myRecords.filter((r) => r.module === 'Problem').length,
    Change: myRecords.filter((r) => r.module === 'Change').length,
  }

  const filtered = myRecords.filter((rec) => {
    if (moduleFilter !== 'All' && rec.module !== moduleFilter) return false
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      return `${rec.number} ${rec.title} ${rec.status} ${rec.module}`.toLowerCase().includes(q)
    }
    return true
  })

  const kpis: LiventoKpiItem[] = [
    {
      icon: <ShoppingCartRounded sx={{ fontSize: 18 }} />,
      iconColor: 'blue',
      label: 'My Requests',
      value: counts.Request,
      trend: 'Includes completed',
      trendDirection: 'neutral',
      onClick: () => setModuleFilter('Request'),
    },
    {
      icon: <ReportProblemRounded sx={{ fontSize: 18 }} />,
      iconColor: 'amber',
      label: 'My Incidents',
      value: counts.Incident,
      trend: 'Includes closed',
      trendDirection: 'neutral',
      onClick: () => setModuleFilter('Incident'),
    },
    {
      icon: <BugReportRounded sx={{ fontSize: 18 }} />,
      iconColor: 'purple',
      label: 'My Problems',
      value: counts.Problem,
      trend: 'Owned / opened',
      trendDirection: 'neutral',
      onClick: () => setModuleFilter('Problem'),
    },
    {
      icon: <ChangeCircleRounded sx={{ fontSize: 18 }} />,
      iconColor: 'emerald',
      label: 'My Changes',
      value: counts.Change,
      trend: 'Requested / owned',
      trendDirection: 'neutral',
      onClick: () => setModuleFilter('Change'),
    },
  ]

  const openRecord = (rec: UnifiedRecord) => {
    if (rec.module === 'Request') return onOpenRequest(rec.raw)
    if (rec.module === 'Incident') return onOpenIncident(rec.raw.id || rec.raw.sysId || rec.number)
    if (rec.module === 'Problem') return onNavigate?.('Problems')
    if (rec.module === 'Change') return onNavigate?.('Changes')
  }

  return (
    <div>
      <LiventoKpiGrid items={kpis} />
      <div className="livento-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AssignmentIndRounded sx={{ color: '#0284c7' }} />
            <div style={{ fontFamily: 'Manrope, sans-serif', fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
              My Records ({user.fullName || user.username})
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
              {filtered.length} Total
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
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
                placeholder="Search my records..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 12, color: '#334155', width: 150 }}
              />
            </div>

            <div style={{ display: 'flex', gap: 4, background: '#f1f5f9', padding: 3, borderRadius: 9999 }}>
              {(['All', 'Request', 'Incident', 'Problem', 'Change'] as const).map((pill) => (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setModuleFilter(pill)}
                  style={{
                    border: 'none',
                    background: moduleFilter === pill ? '#0284c7' : 'transparent',
                    color: moduleFilter === pill ? '#ffffff' : '#64748b',
                    borderRadius: 9999,
                    padding: '4px 11px',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {pill === 'All' ? 'All' : `${pill}s`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="livento-table-wrap">
          <table className="livento-table">
            <thead>
              <tr>
                <th>MODULE</th>
                <th>NUMBER</th>
                <th>SUMMARY</th>
                <th>STATUS</th>
                <th>CREATED</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 32, color: '#64748b' }}>
                    No personal records found in this view.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => (
                  <tr
                    key={rec.key}
                    onClick={() => openRecord(rec)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td><strong>{rec.module}</strong></td>
                    <td><code>{rec.number}</code></td>
                    <td>{rec.title}</td>
                    <td>{rec.status}</td>
                    <td>{rec.createdAt ? new Date(rec.createdAt).toLocaleString() : '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
