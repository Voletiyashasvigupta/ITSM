import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
} from '@mui/material'
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded'
import CancelOutlined from '@mui/icons-material/CancelOutlined'
import CloseRounded from '@mui/icons-material/CloseRounded'
import RefreshRounded from '@mui/icons-material/RefreshRounded'
import PublishedWithChangesRounded from '@mui/icons-material/PublishedWithChangesRounded'
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded'
import RateReviewRounded from '@mui/icons-material/RateReviewRounded'
import TaskAltRounded from '@mui/icons-material/TaskAltRounded'
import { useAuth } from '../auth/AuthContext'

export interface ChangeLifecycleDialogProps {
  open: boolean
  changeSysId: string | null
  initialNumber?: string
  onClose: () => void
  onUpdated: () => void
}

interface SnField {
  value?: string
  display_value?: string
}

const snVal = (field: unknown): string => {
  if (field && typeof field === 'object') {
    const f = field as SnField
    return String(f.value ?? f.display_value ?? '')
  }
  return field == null ? '' : String(field)
}

const snDisp = (field: unknown): string => {
  if (field && typeof field === 'object') {
    const f = field as SnField
    return String(f.display_value ?? f.value ?? '')
  }
  return field == null ? '' : String(field)
}

const LIFECYCLE_STAGES = [
  { value: '-5', label: 'New' },
  { value: '-4', label: 'Assess' },
  { value: '-3', label: 'Authorize' },
  { value: '-2', label: 'Scheduled' },
  { value: '-1', label: 'Implement' },
  { value: '0', label: 'Review' },
  { value: '3', label: 'Closed' },
]

export const ChangeLifecycleDialog: React.FC<ChangeLifecycleDialogProps> = ({
  open,
  changeSysId,
  initialNumber,
  onClose,
  onUpdated,
}) => {
  const { user, apiFetch } = useAuth()
  const [lifecycle, setLifecycle] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [busyAction, setBusyAction] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [decisionComments, setDecisionComments] = useState('')
  const [workNoteText, setWorkNoteText] = useState('')
  const [closeCode, setCloseCode] = useState('successful')
  const [closeNotes, setCloseNotes] = useState('')
  const onUpdatedRef = useRef(onUpdated)
  onUpdatedRef.current = onUpdated

  const fetchLifecycle = useCallback(
    async (silent = false) => {
      if (!changeSysId) return
      if (!silent) setLoading(true)
      try {
        const res = await apiFetch(`/api/integration/changes/${changeSysId}/lifecycle`)
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.message || `Failed to load Change Lifecycle (${res.status})`)
        }
        const data = await res.json()
        setLifecycle(data)
        setErrorMsg('')
        return data
      } catch (err: any) {
        if (!silent) setErrorMsg(err.message || 'Could not load Change Lifecycle details.')
        return null
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [apiFetch, changeSysId],
  )

  useEffect(() => {
    if (!open || !changeSysId) {
      setLifecycle(null)
      setErrorMsg('')
      setDecisionComments('')
      setWorkNoteText('')
      setCloseNotes('')
      return
    }
    let cancelled = false
    let pollTimer: number | undefined

    const loadAndMaybePoll = async () => {
      const data = await fetchLifecycle(false)
      if (cancelled || !data) return

      const typeVal = snVal(data.change?.type).toLowerCase()
      const stateVal = snVal(data.change?.state)
      const approversList = Array.isArray(data.approvals)
        ? data.approvals
        : Array.isArray(data.approvers)
          ? data.approvers
          : []
      const approversCount = approversList.length
      const needsWait = (typeVal === 'normal' || typeVal === 'emergency') && stateVal === '-5' && approversCount === 0

      if (needsWait) {
        let tries = 0
        const stepPoll = async () => {
          if (cancelled || tries >= 6) return
          tries += 1
          const next = await fetchLifecycle(true)
          if (cancelled) return
          const nextApproversList = Array.isArray(next?.approvals)
            ? next.approvals
            : Array.isArray(next?.approvers)
              ? next.approvers
              : []
          const nextApprovers = nextApproversList.length
          const nextState = snVal(next?.change?.state)
          if (nextApprovers > 0 || nextState !== '-5') {
            onUpdatedRef.current()
            return
          }
          pollTimer = window.setTimeout(() => { void stepPoll() }, 1500)
        }
        pollTimer = window.setTimeout(() => { void stepPoll() }, 1500)
      }
    }

    void loadAndMaybePoll()
    return () => {
      cancelled = true
      if (pollTimer !== undefined) window.clearTimeout(pollTimer)
    }
  }, [open, changeSysId, fetchLifecycle])

  const change = lifecycle?.change
  const approvers: any[] = Array.isArray(lifecycle?.approvals)
    ? lifecycle.approvals
    : Array.isArray(lifecycle?.approvers)
      ? lifecycle.approvers
      : []
  const workNotes: any[] = Array.isArray(lifecycle?.journal)
    ? lifecycle.journal
    : Array.isArray(lifecycle?.workNotes)
      ? lifecycle.workNotes
      : []
  const flows: any[] = Array.isArray(lifecycle?.flowExecutions) ? lifecycle.flowExecutions : []

  const chgNumber = snDisp(change?.number) || initialNumber || 'Change Request'
  const stateVal = snVal(change?.state)
  const stateLabel = snDisp(change?.state) || stateVal || 'New'
  const typeVal = snVal(change?.type).toLowerCase()
  const typeLabel = snDisp(change?.type) || typeVal || 'Normal'
  const approvalLabel = snDisp(change?.approval) || 'Requested'
  const cabStatus = snDisp(change?.u_cab_status) || (snVal(change?.approval) === 'approved' ? 'Approved' : snVal(change?.approval) === 'rejected' ? 'Rejected' : 'Pending')
  const cabDecidedBy = snDisp(change?.u_cab_decided_by) || '—'
  const cabDecisionDate = snDisp(change?.u_cab_decision_date) || '—'
  const cabComments = snDisp(change?.u_cab_comments) || '—'
  const primaryFlow = flows[0]
  const flowStatus = primaryFlow ? snDisp(primaryFlow.state) : ''
  const requestedApprovals = approvers.filter((a) => snVal(a.state).toLowerCase() === 'requested')
  const currentUsername = (user?.username || '').trim().toLowerCase()
  const userRolesUpper = new Set<string>([
    ...(user?.roles || []).map((r) => String(r).toUpperCase()),
    ...(user?.role ? [String(user.role).toUpperCase()] : []),
  ])
  const isAdminUser =
    currentUsername === 'admin' || userRolesUpper.has('ADMIN') || userRolesUpper.has('MANAGER_ADMIN')
  const isDesignatedCabApprover = currentUsername === 'sanchit' || currentUsername === 'sravanthi'
  const requesterSnId = snVal(change?.requested_by)
  const requesterDisp = snDisp(change?.requested_by).toLowerCase()
  const isRequester = Boolean(
    (user?.servicenowSysId && requesterSnId && user.servicenowSysId === requesterSnId) ||
      (currentUsername && requesterDisp && requesterDisp.includes(currentUsername)),
  )
  const approvalValLower = snVal(change?.approval).toLowerCase()
  const cabStatusLower = cabStatus.toLowerCase()
  const isCabApproved = cabStatusLower === 'approved' || approvalValLower === 'approved'
  const isCabRejected = approvalValLower === 'rejected' || cabStatusLower === 'rejected'
  const myRequestedApproval = isDesignatedCabApprover
    ? requestedApprovals.find((a) => {
        const aid = snVal(a.approver)
        const aname = snDisp(a.approver).toLowerCase()
        return Boolean((user?.servicenowSysId && aid === user.servicenowSysId) || aname.includes(currentUsername))
      })
    : undefined

  const cabBadgeStyle = () => {
    const s = cabStatus.toLowerCase()
    if (s.includes('approv')) return { bg: '#dcfce7', color: '#166534', border: '#86efac' }
    if (s.includes('reject')) return { bg: '#fee2e2', color: '#991b1b', border: '#fca5a5' }
    return { bg: '#fef3c7', color: '#92400e', border: '#fcd34d' }
  }

  const handleApprovalDecision = async (approvalSysId: string, decision: 'approved' | 'rejected') => {
    if (!changeSysId) return
    const trimmed = decisionComments.trim()
    if (decision === 'rejected' && !trimmed) {
      setErrorMsg('Please enter rejection comments/reason before rejecting.')
      return
    }
    setBusyAction(decision)
    setErrorMsg('')
    try {
      const res = await apiFetch(`/api/integration/changes/${changeSysId}/approvals/${approvalSysId}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          comments: trimmed || (decision === 'approved' ? 'Approved in Northstar Portal' : ''),
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || `Failed to submit CAB ${decision}`)
      }
      const updated = await res.json()
      setLifecycle(updated)
      setDecisionComments('')
      onUpdated()
    } catch (err: any) {
      setErrorMsg(err.message || `Could not ${decision} change.`)
    } finally {
      setBusyAction('')
    }
  }

  const handleTransition = async (targetState: string, extraBody: Record<string, string> = {}) => {
    if (!changeSysId) return
    setBusyAction(`transition:${targetState}`)
    setErrorMsg('')
    try {
      const res = await apiFetch(`/api/integration/changes/${changeSysId}/transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetState, ...extraBody }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || 'Lifecycle update failed')
      }
      const updated = await res.json()
      setLifecycle(updated)
      if (targetState === 'note') setWorkNoteText('')
      if (targetState === '3') setCloseNotes('')
      onUpdated()
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update Change Request.')
    } finally {
      setBusyAction('')
    }
  }

  const currentStageIndex = LIFECYCLE_STAGES.findIndex((s) => s.value === stateVal)
  const badge = cabBadgeStyle()

  return (
    <Dialog
      open={open}
      onClose={() => !busyAction && onClose()}
      maxWidth="lg"
      fullWidth
      slotProps={{ paper: { sx: { borderRadius: '24px', p: 0.5 } } }}
    >
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1.5, borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ width: 40, height: 40, borderRadius: '14px', background: 'rgba(37,99,235,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2563eb' }}>
            <PublishedWithChangesRounded sx={{ fontSize: 22 }} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '1.08rem', fontWeight: 800, color: '#0f172a' }}>{chgNumber}</span>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '0.2rem 0.6rem',
                  borderRadius: 9999,
                  background: badge.bg,
                  color: badge.color,
                  border: `1px solid ${badge.border}`,
                }}
              >
                CAB: {cabStatus}
              </span>
              <span className="livento-status-pill livento-status-blue" style={{ fontSize: '0.72rem' }}>
                State: {stateLabel}
              </span>
              {flowStatus && (
                <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b', background: '#f1f5f9', padding: '0.2rem 0.6rem', borderRadius: 9999 }}>
                  Flow: {flowStatus}
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: 2 }}>
              {snDisp(change?.short_description) || 'Change Request Lifecycle & CAB Control'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button
            type="button"
            disabled={loading || !!busyAction}
            onClick={() => void fetchLifecycle(false)}
            className="livento-pill-btn"
            style={{ padding: '0.4rem 0.85rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
          >
            <RefreshRounded sx={{ fontSize: 16 }} />
            Refresh
          </button>
          <button
            type="button"
            disabled={!!busyAction}
            onClick={onClose}
            style={{ border: 'none', background: '#f1f5f9', borderRadius: '50%', width: 34, height: 34, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <CloseRounded sx={{ fontSize: 18, color: '#64748b' }} />
          </button>
        </div>
      </DialogTitle>

      <DialogContent sx={{ pt: 2.5 }}>
        {errorMsg && (
          <Alert severity="error" sx={{ mb: 2, borderRadius: '12px' }}>
            {errorMsg}
          </Alert>
        )}

        {loading && !lifecycle ? (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '3rem', gap: '0.75rem', color: '#64748b' }}>
            <CircularProgress size={24} />
            <span>Loading ServiceNow Change Lifecycle &amp; CAB Approvers...</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Lifecycle Stepper */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '0.9rem 1rem' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#64748b', marginBottom: '0.6rem' }}>
                Change Lifecycle Stage
              </div>
              {stateVal === '4' ? (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.35rem 0.85rem', borderRadius: 9999, background: '#fee2e2', color: '#991b1b', fontWeight: 700, fontSize: '0.82rem' }}>
                  <CancelOutlined sx={{ fontSize: 18 }} />
                  Canceled
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {LIFECYCLE_STAGES.map((stage, i) => {
                    const isActive = stage.value === stateVal
                    const isDone = currentStageIndex > i
                    return (
                      <div
                        key={stage.value}
                        style={{
                          padding: '0.35rem 0.75rem',
                          borderRadius: 9999,
                          fontSize: '0.76rem',
                          fontWeight: isActive || isDone ? 700 : 500,
                          background: isActive ? '#2563eb' : isDone ? '#dcfce7' : '#ffffff',
                          color: isActive ? '#ffffff' : isDone ? '#166534' : '#64748b',
                          border: isActive ? '1px solid #2563eb' : isDone ? '1px solid #86efac' : '1px solid #e2e8f0',
                        }}
                      >
                        {isDone ? `✓ ${stage.label}` : stage.label}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Lifecycle Tab Fields (Mirrors ServiceNow Lifecycle Tab) */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div style={{ border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1rem', background: '#fff' }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem' }}>
                  Lifecycle &amp; CAB Decision Summary
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', rowGap: '0.5rem', fontSize: '0.82rem' }}>
                  <span style={{ color: '#64748b', fontWeight: 600 }}>Type</span>
                  <span style={{ color: '#0f172a', fontWeight: 600, textTransform: 'capitalize' }}>{typeLabel}</span>

                  <span style={{ color: '#64748b', fontWeight: 600 }}>State</span>
                  <span style={{ color: '#0f172a', fontWeight: 600 }}>{stateLabel}</span>

                  <span style={{ color: '#64748b', fontWeight: 600 }}>Approval</span>
                  <span style={{ color: '#0f172a', fontWeight: 600, textTransform: 'capitalize' }}>{approvalLabel}</span>

                  <span style={{ color: '#64748b', fontWeight: 600 }}>CAB Status</span>
                  <span>
                    <span style={{ padding: '0.15rem 0.55rem', borderRadius: 9999, background: badge.bg, color: badge.color, border: `1px solid ${badge.border}`, fontWeight: 700, fontSize: '0.75rem' }}>
                      {cabStatus}
                    </span>
                  </span>

                  <span style={{ color: '#64748b', fontWeight: 600 }}>CAB Decided By</span>
                  <span style={{ color: '#0f172a' }}>{cabDecidedBy}</span>

                  <span style={{ color: '#64748b', fontWeight: 600 }}>CAB Decision Date</span>
                  <span style={{ color: '#0f172a' }}>{cabDecisionDate}</span>

                  <span style={{ color: '#64748b', fontWeight: 600 }}>CAB Comments</span>
                  <span style={{ color: '#0f172a', whiteSpace: 'pre-wrap' }}>{cabComments}</span>
                </div>
              </div>

              {/* Post-CAB Lifecycle Progression & Work Note Box */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1rem', background: '#fff', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                  Lifecycle Actions (Inside Northstar)
                </div>

                {!isCabApproved && stateVal !== '4' && (
                  <Alert severity={isCabRejected ? 'error' : 'warning'} sx={{ borderRadius: '12px', fontSize: '0.78rem' }}>
                    {isCabRejected
                      ? 'CAB Rejected: Schedule, Implementation, Review, and Closure are blocked because CAB rejected this Change Request.'
                      : 'Awaiting CAB approval'}
                  </Alert>
                )}

                {isCabApproved && !isAdminUser && stateVal !== '3' && stateVal !== '4' && (
                  <Alert severity="info" sx={{ borderRadius: '12px', fontSize: '0.78rem' }}>
                    {isDesignatedCabApprover
                      ? 'CAB Approved. Schedule, Implementation, Review, and Closure are handled by admin.'
                      : 'CAB Approved — awaiting admin to schedule, implement, review, and close this Change Request.'}
                  </Alert>
                )}

                {isAdminUser && (
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {isCabApproved && stateVal === '-5' && (
                      <button
                        type="button"
                        disabled={!!busyAction}
                        onClick={() => void handleTransition('-4', { workNotes: workNoteText.trim() || '[NORTHSTAR] Moved to Assess from Northstar portal.' })}
                        className="livento-pill-btn active"
                        style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <PublishedWithChangesRounded sx={{ fontSize: 16 }} />
                        Move to Assess
                      </button>
                    )}

                    {isCabApproved && stateVal === '-4' && (
                      <button
                        type="button"
                        disabled={!!busyAction}
                        onClick={() => void handleTransition('-3', { workNotes: workNoteText.trim() || '[NORTHSTAR] Moved to Authorize from Northstar portal.' })}
                        className="livento-pill-btn active"
                        style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <PublishedWithChangesRounded sx={{ fontSize: 16 }} />
                        Move to Authorize
                      </button>
                    )}

                    {isCabApproved && stateVal === '-3' && (
                      <button
                        type="button"
                        disabled={!!busyAction}
                        onClick={() => void handleTransition('-2', { workNotes: workNoteText.trim() || '[NORTHSTAR] Change scheduled by admin after CAB approval.' })}
                        className="livento-pill-btn active"
                        style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <PublishedWithChangesRounded sx={{ fontSize: 16 }} />
                        Schedule
                      </button>
                    )}

                    {isCabApproved && stateVal === '-2' && (
                      <button
                        type="button"
                        disabled={!!busyAction}
                        onClick={() => void handleTransition('-1', { workNotes: workNoteText.trim() || '[NORTHSTAR] Implementation started from Northstar portal.' })}
                        className="livento-pill-btn active"
                        style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <PlayArrowRounded sx={{ fontSize: 16 }} />
                        Start Implementation
                      </button>
                    )}

                    {isCabApproved && stateVal === '-1' && (
                      <button
                        type="button"
                        disabled={!!busyAction}
                        onClick={() => void handleTransition('0', { workNotes: workNoteText.trim() || '[NORTHSTAR] Moved to Post-Implementation Review from Northstar portal.' })}
                        className="livento-pill-btn active"
                        style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <RateReviewRounded sx={{ fontSize: 16 }} />
                        Move to Review
                      </button>
                    )}

                    {stateVal !== '3' && stateVal !== '4' && (
                      <button
                        type="button"
                        disabled={!!busyAction}
                        onClick={() => void handleTransition('4', { workNotes: workNoteText.trim() || '[NORTHSTAR] Change canceled from Northstar portal.' })}
                        className="livento-pill-btn"
                        style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem', color: '#b91c1c', borderColor: '#fca5a5' }}
                      >
                        Cancel Change
                      </button>
                    )}
                  </div>
                )}

                {isAdminUser && isCabApproved && stateVal === '0' && (
                  <div style={{ background: '#f8fafc', borderRadius: '12px', padding: '0.75rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a' }}>Close Change Request</div>
                    <select
                      value={closeCode}
                      onChange={(e) => setCloseCode(e.target.value)}
                      style={{ padding: '0.4rem 0.65rem', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.8rem', background: '#fff' }}
                    >
                      <option value="successful">Successful</option>
                      <option value="successful_issues">Successful with issues</option>
                      <option value="unsuccessful">Unsuccessful</option>
                    </select>
                    <input
                      type="text"
                      value={closeNotes}
                      onChange={(e) => setCloseNotes(e.target.value)}
                      placeholder="Closure notes (required to close)..."
                      style={{ padding: '0.45rem 0.65rem', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                    />
                    <button
                      type="button"
                      disabled={!!busyAction || !closeNotes.trim()}
                      onClick={() => void handleTransition('3', { closeCode, closeNotes: closeNotes.trim(), workNotes: workNoteText.trim() })}
                      className="livento-pill-btn active"
                      style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem', alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                    >
                      <TaskAltRounded sx={{ fontSize: 16 }} />
                      Close Change
                    </button>
                  </div>
                )}

                {/* Add Work Note */}
                {isAdminUser && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <label style={{ fontSize: '0.76rem', fontWeight: 600, color: '#334155' }}>Add Work Note</label>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <input
                        type="text"
                        value={workNoteText}
                        onChange={(e) => setWorkNoteText(e.target.value)}
                        placeholder="Post progress update or implementation note..."
                        style={{ flex: 1, padding: '0.45rem 0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                      />
                      <button
                        type="button"
                        disabled={!!busyAction || !workNoteText.trim()}
                        onClick={() => void handleTransition('note', { workNotes: workNoteText.trim() })}
                        className="livento-pill-btn"
                        style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}
                      >
                        Post Note
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* CAB Approvers & Decision Section */}
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1rem', background: '#fff' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0f172a' }}>
                    CAB Approvers ({approvers.length})
                  </div>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#1d4ed8', background: '#eff6ff', border: '1px solid #bfdbfe', padding: '0.18rem 0.6rem', borderRadius: 9999 }}>
                    Any 1 of 2 required (Sanchit CAB or Sravanthi CAB)
                  </span>
                </div>
                {requestedApprovals.length > 0 && (
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#b45309', background: '#fef3c7', padding: '0.2rem 0.65rem', borderRadius: 9999 }}>
                    {requestedApprovals.length} pending CAB decision
                  </span>
                )}
              </div>

              {requestedApprovals.length > 0 && isDesignatedCabApprover && !isRequester && myRequestedApproval && (
                <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '0.85rem', marginBottom: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a' }}>
                    Act on Pending CAB Approval ({snDisp(myRequestedApproval.approver)})
                  </div>
                  <input
                    type="text"
                    value={decisionComments}
                    onChange={(e) => setDecisionComments(e.target.value)}
                    placeholder="Enter approval comments or rejection reason (required for rejection)..."
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.82rem', background: '#fff' }}
                  />
                  <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={!!busyAction}
                      onClick={() => void handleApprovalDecision(snVal(myRequestedApproval.sys_id), 'approved')}
                      style={{
                        border: 'none',
                        borderRadius: 9999,
                        padding: '0.45rem 1rem',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        background: '#16a34a',
                        color: '#fff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      {busyAction === 'approved' ? <CircularProgress size={14} color="inherit" /> : <CheckCircleOutlineRounded sx={{ fontSize: 16 }} />}
                      Approve CAB
                    </button>
                    <button
                      type="button"
                      disabled={!!busyAction}
                      onClick={() => void handleApprovalDecision(snVal(myRequestedApproval.sys_id), 'rejected')}
                      style={{
                        border: 'none',
                        borderRadius: 9999,
                        padding: '0.45rem 1rem',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        background: '#dc2626',
                        color: '#fff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      {busyAction === 'rejected' ? <CircularProgress size={14} color="inherit" /> : <CancelOutlined sx={{ fontSize: 16 }} />}
                      Reject CAB
                    </button>
                  </div>
                </div>
              )}

              {requestedApprovals.length > 0 && (!isDesignatedCabApprover || isRequester) && (
                <Alert severity="info" sx={{ mb: 1.5, borderRadius: '12px', fontSize: '0.78rem' }}>
                  {isRequester
                    ? 'Separation of Duties: You raised this Change Request, so you cannot approve or reject CAB for it.'
                    : 'CAB Governance Rule: Only Sanchit CAB (sanchit) or Sravanthi CAB (sravanthi) can approve or reject CAB requests. Switch user via Test as user or sign in as sanchit / sravanthi.'}
                </Alert>
              )}

              {approvers.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: '#64748b', padding: '0.5rem 0' }}>
                  {(typeVal === 'normal' || typeVal === 'emergency') && stateVal === '-5'
                    ? 'Waiting for ServiceNow CAB Automation workflow to generate approvers...'
                    : 'No ServiceNow CAB approver records for this Change Request.'}
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="livento-table">
                    <thead>
                      <tr>
                        <th>Approver</th>
                        <th>State</th>
                        <th>Comments</th>
                        <th>Updated</th>
                        <th>Decision</th>
                      </tr>
                    </thead>
                    <tbody>
                      {approvers.map((row) => {
                        const rowId = snVal(row.sys_id)
                        const rowStateVal = snVal(row.state).toLowerCase()
                        const rowStateDisp = snDisp(row.state) || rowStateVal
                        const isMyPendingRow =
                          isDesignatedCabApprover &&
                          !isRequester &&
                          rowStateVal === 'requested' &&
                          snVal(myRequestedApproval?.sys_id) === rowId
                        const pillCls =
                          rowStateVal === 'approved'
                            ? 'livento-status-emerald'
                            : rowStateVal === 'rejected'
                            ? 'livento-status-rose'
                            : rowStateVal === 'requested'
                            ? 'livento-status-amber'
                            : 'livento-status-gray'
                        return (
                          <tr key={rowId}>
                            <td style={{ fontWeight: 600, color: '#0f172a' }}>{snDisp(row.approver) || 'Approver'}</td>
                            <td>
                              <span className={`livento-status-pill ${pillCls}`}>{rowStateDisp}</span>
                            </td>
                            <td style={{ fontSize: '0.78rem', color: '#475569', whiteSpace: 'pre-wrap' }}>{snDisp(row.comments) || '—'}</td>
                            <td style={{ fontSize: '0.75rem', color: '#64748b' }}>{snDisp(row.sys_updated_on) || '—'}</td>
                            <td>
                              {isMyPendingRow ? (
                                <div style={{ display: 'flex', gap: '0.35rem' }}>
                                  <button
                                    type="button"
                                    disabled={!!busyAction}
                                    onClick={() => void handleApprovalDecision(rowId, 'approved')}
                                    className="livento-pill-btn"
                                    style={{ padding: '0.2rem 0.55rem', fontSize: '0.72rem', color: '#15803d', borderColor: '#86efac' }}
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!!busyAction}
                                    onClick={() => void handleApprovalDecision(rowId, 'rejected')}
                                    className="livento-pill-btn"
                                    style={{ padding: '0.2rem 0.55rem', fontSize: '0.72rem', color: '#b91c1c', borderColor: '#fca5a5' }}
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : rowStateVal === 'requested' ? (
                                <span style={{ fontSize: '0.74rem', color: '#64748b' }}>CAB Only</span>
                              ) : (
                                <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>Closed</span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Work Notes Timeline */}
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1rem', background: '#fff' }}>
              <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.65rem' }}>
                Work Notes &amp; Flow Activity ({workNotes.length})
              </div>
              {workNotes.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>No work notes recorded yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {workNotes.map((note, idx) => (
                    <div key={snVal(note.sys_id) || idx} style={{ padding: '0.6rem 0.85rem', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', marginBottom: 2 }}>
                        {snDisp(note.sys_created_on)} · {snDisp(note.sys_created_by) || 'system'}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#0f172a', whiteSpace: 'pre-wrap' }}>
                        {snDisp(note.value)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
