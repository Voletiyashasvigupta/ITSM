import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import RefreshRounded from '@mui/icons-material/RefreshRounded'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import BoltRounded from '@mui/icons-material/BoltRounded'
import BugReportRounded from '@mui/icons-material/BugReportRounded'
import LinkRounded from '@mui/icons-material/LinkRounded'
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded'
import { useAuth } from '../auth/AuthContext'

export interface ProblemLifecycleDialogProps {
  open: boolean
  problemSysId: string | null
  isManagerAdmin: boolean
  availableIncidents?: Array<{
    id: string
    incidentNumber?: string
    shortDescription?: string
    title?: string
    status?: string
    state?: string
  }>
  onClose: () => void
  onUpdated: () => void
  onOpenIncident?: (incidentSysId: string) => void
  onOpenChange?: (changeSysId: string) => void
  setToast?: (msg: string) => void
}

const snVal = (field: unknown): string => {
  if (field === null || field === undefined) return ''
  if (typeof field === 'object') {
    const obj = field as { value?: unknown; display_value?: unknown }
    return String(obj.value ?? obj.display_value ?? '')
  }
  return String(field)
}

const snDisp = (field: unknown): string => {
  if (field === null || field === undefined) return ''
  if (typeof field === 'object') {
    const obj = field as { value?: unknown; display_value?: unknown }
    return String(obj.display_value ?? obj.value ?? '')
  }
  return String(field)
}

const stripHtml = (raw: string): string =>
  raw ? raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : ''

const PROBLEM_LIFECYCLE_STAGES = [
  { value: '101', label: 'New' },
  { value: '102', label: 'Assess' },
  { value: '103', label: 'Root Cause Analysis' },
  { value: '104', label: 'Fix in Progress' },
  { value: '106', label: 'Resolved' },
  { value: '107', label: 'Closed' },
]

const PROBLEM_RESOLUTION_CODES = [
  { value: 'fix_applied', label: 'Fix Applied (auto-resolves linked incidents)' },
  { value: 'risk_accepted', label: 'Risk Accepted' },
  { value: 'duplicate', label: 'Duplicate' },
  { value: 'canceled', label: 'Canceled' },
]

const KNOWN_PROBLEM_FLOWS: Record<string, string> = {
  'c09e453f835d975001e0b9c6feaad34b': 'Problem Investigation & RCA Workflow',
  '63ff0df3839d975001e0b9c6feaad30d': 'Auto-Resolve Incidents from Fixed Problem',
  '0cc449fb831d975001e0b9c6feaad3b1': 'Create Normal Change from Problem Fix',
  'b6a8c1f3835d975001e0b9c6feaad3bd': 'Auto-Create & Link Problem from Incidents',
}

export const ProblemLifecycleDialog: React.FC<ProblemLifecycleDialogProps> = ({
  open,
  problemSysId,
  isManagerAdmin,
  availableIncidents = [],
  onClose,
  onUpdated,
  onOpenIncident,
  onOpenChange,
  setToast,
}) => {
  const { apiFetch, user } = useAuth()
  const [lifecycle, setLifecycle] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [noticeMsg, setNoticeMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const [targetState, setTargetState] = useState('103')
  const [causeNotes, setCauseNotes] = useState('')
  const [fixNotes, setFixNotes] = useState('')
  const [workaround, setWorkaround] = useState('')
  const [knownError, setKnownError] = useState(false)
  const [resolutionCode, setResolutionCode] = useState('fix_applied')
  const [workNoteText, setWorkNoteText] = useState('')
  const [selectedIncidentToLink, setSelectedIncidentToLink] = useState('')

  const syncFormFromBundle = (data: any) => {
    const p = data?.problem
    if (!p) return
    const curState = snVal(p.state) || '102'
    setTargetState(curState)
    setCauseNotes(stripHtml(snDisp(p.cause_notes) || snVal(p.cause_notes) || ''))
    setFixNotes(stripHtml(snDisp(p.fix_notes) || snVal(p.fix_notes) || ''))
    setWorkaround(stripHtml(snDisp(p.workaround) || snVal(p.workaround) || ''))
    setKnownError(String(snVal(p.known_error)).toLowerCase() === 'true')
    setResolutionCode(snVal(p.resolution_code) || 'fix_applied')
  }

  const fetchLifecycle = useCallback(
    async (silent = false) => {
      if (!problemSysId) return
      if (!silent) setLoading(true)
      setErrorMsg('')
      try {
        const res = await apiFetch(`/api/integration/problems/${problemSysId}/lifecycle`)
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.message || `Failed to load Problem lifecycle (${res.status})`)
        }
        const data = await res.json()
        setLifecycle(data)
        if (!silent) syncFormFromBundle(data)
        return data
      } catch (err: any) {
        if (!silent) setErrorMsg(err.message || 'Could not load ServiceNow Problem lifecycle.')
      } finally {
        if (!silent) setLoading(false)
      }
      return null
    },
    [apiFetch, problemSysId]
  )

  useEffect(() => {
    if (!open || !problemSysId) {
      setLifecycle(null)
      setErrorMsg('')
      setNoticeMsg('')
      setSuccessMsg('')
      return
    }
    setNoticeMsg('')
    setSuccessMsg('')
    void fetchLifecycle(false)
  }, [open, problemSysId, fetchLifecycle])

  const problem = lifecycle?.problem
  const relatedIncidents: any[] = Array.isArray(lifecycle?.relatedIncidents) ? lifecycle.relatedIncidents : []
  const linkedChange = lifecycle?.linkedChange || null
  const journal: any[] = Array.isArray(lifecycle?.journal) ? lifecycle.journal : []
  const flows: any[] = Array.isArray(lifecycle?.flowExecutions) ? lifecycle.flowExecutions : []

  const stateVal = snVal(problem?.state) || '101'
  const stateLabel = snDisp(problem?.state) || PROBLEM_LIFECYCLE_STAGES.find((s) => s.value === stateVal)?.label || 'New'
  const prbNumber = snDisp(problem?.number) || snVal(problem?.number) || 'PRB'
  const rfcVal = snVal(problem?.rfc)
  const rfcDisp = snDisp(linkedChange?.number) || snDisp(problem?.rfc)
  const currentStageIndex = PROBLEM_LIFECYCLE_STAGES.findIndex((s) => s.value === stateVal)

  const handleSaveFieldsOnly = async () => {
    if (!problemSysId) return
    setBusy(true)
    setErrorMsg('')
    setNoticeMsg('')
    setSuccessMsg('')
    try {
      const res = await apiFetch(`/api/integration/problems/${problemSysId}/transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          causeNotes,
          fixNotes,
          workaround,
          knownError,
        }),
      })
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Your login session expired (401 Unauthorized). Please sign in again.')
        }
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || err.error || `Save failed (${res.status})`)
      }
      const updated = await res.json()
      setLifecycle(updated)
      syncFormFromBundle(updated)
      onUpdated()
      const msg = `${prbNumber} investigation notes (RCA / Fix / Workaround) synced to ServiceNow.`
      setSuccessMsg(msg)
      setToast?.(msg)
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not save Problem investigation notes.')
    } finally {
      setBusy(false)
    }
  }

  const handleTransition = async (overrideState?: string, overrideResCode?: string) => {
    if (!problemSysId) return
    const nextState = overrideState || targetState
    const nextResCode = overrideResCode || resolutionCode

    if (!overrideState && targetState === stateVal) {
      setErrorMsg('')
      setSuccessMsg('')
      setNoticeMsg(
        `Problem is already in ${stateLabel} (${stateVal}). Choose a new Problem State from the dropdown or click one of the stage transition buttons below.`
      )
      return
    }

    if (nextState === '104' && (!causeNotes.trim() || !fixNotes.trim())) {
      setNoticeMsg('')
      setSuccessMsg('')
      setErrorMsg('Root Cause Analysis (cause_notes) and Fix Notes (fix_notes) are required before moving to Fix in Progress (104).')
      return
    }
    if (nextState === '106' && nextResCode === 'fix_applied' && (!causeNotes.trim() || !fixNotes.trim())) {
      setNoticeMsg('')
      setSuccessMsg('')
      setErrorMsg('Cause Notes and Fix Notes are required when Resolving a Problem as Fix Applied.')
      return
    }

    setBusy(true)
    setErrorMsg('')
    setNoticeMsg('')
    setSuccessMsg('')
    try {
      const payload: Record<string, any> = {
        state: nextState,
        causeNotes,
        fixNotes,
        workaround,
        knownError,
      }
      if (nextState === '106' || nextState === '107') {
        payload.resolutionCode = nextResCode
      }
      const res = await apiFetch(`/api/integration/problems/${problemSysId}/transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Your login session expired (401 Unauthorized). Please sign in again.')
        }
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || err.error || `Transition failed (${res.status})`)
      }
      const updated = await res.json()
      setLifecycle(updated)
      syncFormFromBundle(updated)
      onUpdated()

      if (updated.stateTransitionApplied === false && updated.stateTransitionMessage) {
        setNoticeMsg(updated.stateTransitionMessage)
        setToast?.(`${prbNumber} notes saved. Advance state in ServiceNow UI then click Refresh.`)
        return
      }

      const updatedRfc = snDisp(updated?.linkedChange?.number) || snDisp(updated?.problem?.rfc)
      const updatedJournal: any[] = Array.isArray(updated?.journal) ? updated.journal : []
      const autoChanged = updatedJournal.some((j) => snDisp(j.value).includes('[AUTO-CHANGE]'))
      let msg = `${prbNumber} updated to ${snDisp(updated?.problem?.state) || nextState}.`
      if (nextState === '106' && nextResCode === 'fix_applied') {
        msg = `${prbNumber} resolved (Fix Applied). ServiceNow Auto-Resolve triggered for linked incidents!`
      } else if ((nextState === '103' || nextState === '104') && updatedRfc && autoChanged) {
        msg = `${prbNumber} moved to ${snDisp(updated?.problem?.state)}. ServiceNow auto-created Normal Change ${updatedRfc}!`
      }
      setSuccessMsg(msg)
      setToast?.(msg)
    } catch (err: any) {
      setErrorMsg(err.message || 'Problem lifecycle update failed.')
    } finally {
      setBusy(false)
    }
  }

  const handleAddNote = async () => {
    if (!problemSysId || !workNoteText.trim()) return
    setBusy(true)
    setErrorMsg('')
    try {
      const res = await apiFetch(`/api/integration/problems/${problemSysId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workNotes: workNoteText.trim() }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || 'Failed to add work note')
      }
      const updated = await res.json()
      setLifecycle(updated)
      setWorkNoteText('')
      setToast?.(`Work note posted to ${prbNumber}.`)
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not post work note.')
    } finally {
      setBusy(false)
    }
  }

  const handleLinkIncident = async () => {
    if (!problemSysId || !selectedIncidentToLink) return
    setBusy(true)
    setErrorMsg('')
    try {
      const res = await apiFetch(`/api/integration/problems/${problemSysId}/link-incident`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ incidentSysId: selectedIncidentToLink }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || 'Failed to link incident')
      }
      const updated = await res.json()
      setLifecycle(updated)
      setSelectedIncidentToLink('')
      onUpdated()
      setToast?.(`Incident linked to ${prbNumber} in ServiceNow.`)
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not link incident.')
    } finally {
      setBusy(false)
    }
  }

  const autoTriaged = journal.some((j) => snDisp(j.value).includes('[AUTO-TRIAGE]')) || Boolean(snDisp(problem?.assignment_group))
  const autoChangeCreated = Boolean(rfcVal) || journal.some((j) => snDisp(j.value).includes('[AUTO-CHANGE]'))
  const autoResolvedIncs = stateVal === '106' && snVal(problem?.resolution_code) === 'fix_applied'
  const assignedToVal = snVal(problem?.assigned_to).trim().toLowerCase()
  const assignedToDisp = snDisp(problem?.assigned_to).trim()
  const hasExplicitAssignee = Boolean(assignedToVal || (assignedToDisp && assignedToDisp.toLowerCase() !== 'unassigned'))
  const currentUsername = String(user?.username || '').trim().toLowerCase()
  const currentFullName = String(user?.fullName || '').trim().toLowerCase()
  const currentSnSysId = String((user as any)?.serviceNowSysId || '').trim().toLowerCase()
  const isAssignedManager = hasExplicitAssignee && Boolean(
    (assignedToVal && currentSnSysId && assignedToVal === currentSnSysId) ||
    (assignedToDisp && currentFullName && assignedToDisp.toLowerCase() === currentFullName) ||
    (assignedToDisp && currentUsername && assignedToDisp.toLowerCase() === currentUsername)
  )
  // Allow only the assigned manager when assigned_to is set; keep MANAGER_ADMIN fallback only for Unassigned problems.
  const canEditProblem = hasExplicitAssignee ? isAssignedManager : Boolean(isManagerAdmin)

  const unlinkedCandidateIncidents = availableIncidents.filter(
    (inc) => /^[0-9a-f]{32}$/i.test(String(inc.id)) && !relatedIncidents.some((r) => snVal(r.sys_id) === String(inc.id))
  )

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      maxWidth="lg"
      fullWidth
      slotProps={{ paper: { sx: { borderRadius: '24px', padding: '0.5rem' } } }}
    >
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: '12px',
              background: 'rgba(244,63,94,0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#e11d48',
            }}
          >
            <BugReportRounded />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>{prbNumber}</span>
              <span className="livento-status-pill livento-status-blue">{stateLabel}</span>
              {rfcDisp && (
                <Chip
                  size="small"
                  color="secondary"
                  variant="outlined"
                  icon={<LinkRounded />}
                  label={`RFC: ${rfcDisp}`}
                  onClick={onOpenChange && rfcVal ? () => onOpenChange(rfcVal) : undefined}
                />
              )}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
              {snDisp(problem?.short_description) || 'Problem Investigation, RCA & Auto-Change Lifecycle'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {lifecycle?.serviceNowRecordUrl && (
            <a
              href={lifecycle.serviceNowRecordUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="livento-pill-btn"
              style={{ padding: '0.4rem 0.75rem', fontSize: '0.76rem', textDecoration: 'none', color: '#0369a1' }}
            >
              Open in ServiceNow ↗
            </a>
          )}
          <button
            type="button"
            disabled={loading || busy}
            onClick={() => void fetchLifecycle(false)}
            className="livento-pill-btn"
            style={{ padding: '0.4rem 0.75rem', fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
          >
            <RefreshRounded sx={{ fontSize: 16 }} />
            Refresh
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            style={{
              border: 'none',
              background: '#f1f5f9',
              borderRadius: '50%',
              width: 34,
              height: 34,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CloseRounded sx={{ fontSize: 18, color: '#64748b' }} />
          </button>
        </div>
      </DialogTitle>

      <DialogContent sx={{ pt: 1.5 }}>
        {errorMsg && (
          <Alert severity="error" sx={{ mb: 2, borderRadius: '12px' }}>
            {errorMsg}
          </Alert>
        )}
        {noticeMsg && (
          <Alert
            severity="warning"
            sx={{ mb: 2, borderRadius: '12px' }}
            action={
              lifecycle?.serviceNowRecordUrl ? (
                <Button
                  color="inherit"
                  size="small"
                  href={lifecycle.serviceNowRecordUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open ServiceNow ↗
                </Button>
              ) : undefined
            }
          >
            {noticeMsg}
          </Alert>
        )}

        {loading && !lifecycle ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', p: 4, gap: 1.5, color: '#64748b' }}>
            <CircularProgress size={22} />
            <span>Loading ServiceNow Problem lifecycle, linked incidents &amp; Normal Change RFC...</span>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {/* 6-Stage Problem Lifecycle Stepper */}
            <Box sx={{ bgcolor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '16px', p: 1.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1, flexWrap: 'wrap', gap: 1 }}>
                <Typography sx={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#64748b' }}>
                  Problem Lifecycle Stage (ServiceNow Live)
                </Typography>
                <Typography sx={{ fontSize: '0.74rem', color: '#475569', fontWeight: 600 }}>
                  {snDisp(problem?.assignment_group) || 'Unassigned Queue'}
                  {snDisp(problem?.assigned_to) ? ` -> ${snDisp(problem?.assigned_to)}` : ''}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                {PROBLEM_LIFECYCLE_STAGES.map((stage, idx) => {
                  const isActive = stage.value === stateVal
                  const isDone = currentStageIndex > idx || (stateVal === '107' && stage.value === '107')
                  return (
                    <Box
                      key={stage.value}
                      sx={{
                        px: 1.4,
                        py: 0.6,
                        borderRadius: '999px',
                        fontSize: '0.76rem',
                        fontWeight: isActive || isDone ? 700 : 500,
                        bgcolor: isActive ? '#2563eb' : isDone ? '#dcfce7' : '#ffffff',
                        color: isActive ? '#ffffff' : isDone ? '#166534' : '#64748b',
                        border: isActive ? '1px solid #2563eb' : isDone ? '1px solid #86efac' : '1px solid #e2e8f0',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 0.5,
                      }}
                    >
                      {isDone && !isActive && <CheckCircleRounded sx={{ fontSize: 14 }} />}
                      <span>{stage.label}</span>
                    </Box>
                  )
                })}
              </Box>

              {/* ServiceNow Workflow Status Strip */}
              <Box sx={{ mt: 1.25, pt: 1.25, borderTop: '1px dashed #cbd5e1', display: 'flex', flexWrap: 'wrap', gap: 0.85, alignItems: 'center' }}>
                <Typography sx={{ fontSize: '0.73rem', fontWeight: 700, color: '#475569', display: 'inline-flex', alignItems: 'center', gap: 0.4 }}>
                  <BoltRounded sx={{ fontSize: 15, color: '#0284c7' }} />
                  ServiceNow Workflows:
                </Typography>
                <Chip
                  size="small"
                  color={autoTriaged ? 'success' : 'default'}
                  variant={autoTriaged ? 'filled' : 'outlined'}
                  label={`RCA Triage: ${snDisp(problem?.assignment_group) || 'Pending'}${snDisp(problem?.assigned_to) ? ` -> ${snDisp(problem?.assigned_to)}` : ''}`}
                />
                <Chip
                  size="small"
                  color={relatedIncidents.length > 0 ? 'success' : 'info'}
                  variant={relatedIncidents.length > 0 ? 'filled' : 'outlined'}
                  label={`Linked Incidents: ${relatedIncidents.length}`}
                />
                <Chip
                  size="small"
                  color={autoChangeCreated ? 'success' : 'info'}
                  variant={autoChangeCreated ? 'filled' : 'outlined'}
                  label={
                    autoChangeCreated
                      ? `Normal Change RFC: ${rfcDisp || 'Created & Linked'}`
                      : 'Normal Change RFC: Triggers on RCA/Fix + Cause Notes'
                  }
                />
                <Chip
                  size="small"
                  color={autoResolvedIncs ? 'success' : 'info'}
                  variant={autoResolvedIncs ? 'filled' : 'outlined'}
                  label={
                    autoResolvedIncs
                      ? 'Auto-Resolve Incidents: Triggered (Fix Applied)'
                      : 'Auto-Resolve Incidents: Armed (Resolved + Fix Applied)'
                  }
                />
                {flows.slice(0, 3).map((fx, i) => {
                  const fid = snVal(fx.flow)
                  const name = KNOWN_PROBLEM_FLOWS[fid] || snDisp(fx.flow) || 'Flow Run'
                  const fxState = snDisp(fx.state) || snVal(fx.state)
                  const ms = snVal(fx.run_time)
                  return (
                    <Chip
                      key={snVal(fx.sys_id) || `${fid}-${i}`}
                      size="small"
                      variant="outlined"
                      color={fxState.toLowerCase().includes('complete') ? 'success' : 'default'}
                      label={`${name}: ${fxState}${ms ? ` (${ms}ms)` : ''}`}
                      sx={{ fontSize: '0.69rem', bgcolor: '#fff' }}
                    />
                  )
                })}
              </Box>
            </Box>

            {/* Details + Linked Normal Change Grid */}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
              <Box sx={{ border: '1px solid #e2e8f0', borderRadius: '16px', p: 1.75, bgcolor: '#fff' }}>
                <Typography sx={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', mb: 1 }}>
                  Problem Metadata &amp; Resolution
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', rowGap: 0.6, fontSize: '0.8rem' }}>
                  <span style={{ color: '#64748b', fontWeight: 600 }}>Category</span>
                  <span style={{ color: '#0f172a', fontWeight: 600 }}>{snDisp(problem?.category) || '--'}</span>

                  <span style={{ color: '#64748b', fontWeight: 600 }}>Subcategory</span>
                  <span style={{ color: '#0f172a' }}>{snDisp(problem?.subcategory) || '-- None --'}</span>

                  <span style={{ color: '#64748b', fontWeight: 600 }}>Priority</span>
                  <span style={{ color: '#0f172a', fontWeight: 600 }}>{snDisp(problem?.priority) || '--'}</span>

                  <span style={{ color: '#64748b', fontWeight: 600 }}>Assignment Group</span>
                  <span style={{ color: '#0f172a', fontWeight: 600 }}>{snDisp(problem?.assignment_group) || 'Unassigned'}</span>

                  <span style={{ color: '#64748b', fontWeight: 600 }}>Assigned To</span>
                  <span style={{ color: '#0f172a', fontWeight: 600 }}>{snDisp(problem?.assigned_to) || 'Unassigned'}</span>

                  <span style={{ color: '#64748b', fontWeight: 600 }}>Resolution Code</span>
                  <span style={{ color: '#0f172a' }}>{snDisp(problem?.resolution_code) || '--'}</span>

                  <span style={{ color: '#64748b', fontWeight: 600 }}>Known Error</span>
                  <span style={{ color: '#0f172a' }}>{String(snVal(problem?.known_error)) === 'true' ? 'Yes (KEDB)' : 'No'}</span>
                </Box>
              </Box>

              <Box sx={{ border: '1px solid #e2e8f0', borderRadius: '16px', p: 1.75, bgcolor: '#fff' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                  <Typography sx={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                    Linked Normal Change Request (RFC)
                  </Typography>
                  {linkedChange && onOpenChange && rfcVal && (
                    <Button size="small" variant="outlined" onClick={() => onOpenChange(rfcVal)} sx={{ textTransform: 'none', borderRadius: '999px' }}>
                      Manage Normal Change -&gt;
                    </Button>
                  )}
                </Box>
                {linkedChange ? (
                  <Box sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', rowGap: 0.6, fontSize: '0.8rem' }}>
                    <span style={{ color: '#64748b', fontWeight: 600 }}>Change Number</span>
                    <span style={{ color: '#1d4ed8', fontWeight: 700 }}>{snDisp(linkedChange.number)}</span>

                    <span style={{ color: '#64748b', fontWeight: 600 }}>Type / State</span>
                    <span style={{ color: '#0f172a', fontWeight: 600 }}>
                      {snDisp(linkedChange.type)} · {snDisp(linkedChange.state)}
                    </span>

                    <span style={{ color: '#64748b', fontWeight: 600 }}>Approval</span>
                    <span style={{ color: '#0f172a' }}>{snDisp(linkedChange.approval) || '--'}</span>

                    <span style={{ color: '#64748b', fontWeight: 600 }}>Justification</span>
                    <span style={{ color: '#0f172a' }}>{stripHtml(snDisp(linkedChange.justification)) || '--'}</span>

                    <span style={{ color: '#64748b', fontWeight: 600 }}>Impl. Plan</span>
                    <span style={{ color: '#0f172a' }}>{stripHtml(snDisp(linkedChange.implementation_plan)) || '--'}</span>
                  </Box>
                ) : (
                  <Typography sx={{ fontSize: '0.8rem', color: '#64748b', lineHeight: 1.5 }}>
                    No Change Request linked yet. Enter <strong>Cause Notes</strong> below and transition to{' '}
                    <strong>Root Cause Analysis (103)</strong> or <strong>Fix in Progress (104)</strong> — ServiceNow
                    will automatically create and link a <strong>Normal Change Request</strong>.
                  </Typography>
                )}
              </Box>
            </Box>

            {/* RCA, Fix Plan & Workflow Actions */}
            <Box sx={{ border: '1px solid #cbd5e1', borderRadius: '16px', p: 2, bgcolor: '#fff' }}>
              <Typography sx={{ fontSize: '0.86rem', fontWeight: 700, color: '#0f172a', mb: 1.25 }}>
                Root Cause Analysis, Fix Implementation &amp; Lifecycle Actions
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr 1fr' }, gap: 1.5, mb: 1.5 }}>
                <TextField
                  label="Root Cause Analysis (cause_notes)"
                  multiline
                  minRows={2}
                  size="small"
                  disabled={!canEditProblem || busy}
                  value={causeNotes}
                  onChange={(e) => setCauseNotes(e.target.value)}
                  placeholder="Root cause findings (required to auto-create Change)..."
                />
                <TextField
                  label="Fix Notes / Implementation Plan (fix_notes)"
                  multiline
                  minRows={2}
                  size="small"
                  disabled={!canEditProblem || busy}
                  value={fixNotes}
                  onChange={(e) => setFixNotes(e.target.value)}
                  placeholder="Permanent remediation steps (copied to RFC & Incident close_notes)..."
                />
                <TextField
                  label="Workaround (KEDB)"
                  multiline
                  minRows={2}
                  size="small"
                  disabled={!canEditProblem || busy}
                  value={workaround}
                  onChange={(e) => setWorkaround(e.target.value)}
                  placeholder="Temporary mitigation steps..."
                />
              </Box>

              {!canEditProblem && (
                <Alert severity="info" sx={{ borderRadius: '12px' }}>
                  {hasExplicitAssignee
                    ? `Read-only: only the assigned manager (${assignedToDisp || assignedToVal}) can edit investigation fields or change this Problem's state.`
                    : 'Read-only: this Problem is unassigned; only a Manager Admin can transition it until assigned.'}
                </Alert>
              )}

              {canEditProblem && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                  {errorMsg && (
                    <Alert severity="error" sx={{ borderRadius: '12px' }}>
                      {errorMsg}
                    </Alert>
                  )}
                  {noticeMsg && (
                    <Alert severity="warning" sx={{ borderRadius: '12px' }}>
                      {noticeMsg}
                    </Alert>
                  )}
                  {successMsg && (
                    <Alert severity="success" sx={{ borderRadius: '12px' }}>
                      {successMsg}
                    </Alert>
                  )}
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
                    <FormControl size="small" sx={{ minWidth: 200 }} disabled={busy}>
                      <InputLabel>Problem State</InputLabel>
                      <Select label="Problem State" value={targetState} onChange={(e) => setTargetState(e.target.value)}>
                        {PROBLEM_LIFECYCLE_STAGES.map((s) => (
                          <MenuItem key={s.value} value={s.value}>
                            {s.label} ({s.value})
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>

                    <FormControl size="small" sx={{ minWidth: 260 }} disabled={busy}>
                      <InputLabel>Resolution Code</InputLabel>
                      <Select
                        label="Resolution Code"
                        value={resolutionCode}
                        onChange={(e) => setResolutionCode(e.target.value)}
                      >
                        {PROBLEM_RESOLUTION_CODES.map((rc) => (
                          <MenuItem key={rc.value} value={rc.value}>
                            {rc.label}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>

                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={knownError}
                          disabled={busy}
                          onChange={(e) => setKnownError(e.target.checked)}
                        />
                      }
                      label={<span style={{ fontSize: '0.82rem' }}>Mark Known Error (KEDB)</span>}
                    />

                    <Button
                      variant="contained"
                      disabled={busy}
                      onClick={() => void handleSaveFieldsOnly()}
                      startIcon={busy ? <CircularProgress size={14} color="inherit" /> : undefined}
                      sx={{ textTransform: 'none', borderRadius: '999px' }}
                    >
                      Save Investigation Fields
                    </Button>
                    <Button
                      variant="outlined"
                      disabled={busy}
                      onClick={() => void handleTransition()}
                      startIcon={<SwapHorizRounded />}
                      sx={{ textTransform: 'none', borderRadius: '999px' }}
                    >
                      Update State &amp; Sync
                    </Button>
                  </Box>

                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                    {stateVal === '101' && (
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={busy}
                        onClick={() => void handleTransition('102')}
                        sx={{ textTransform: 'none', borderRadius: '999px' }}
                      >
                        Start Assess (102)
                      </Button>
                    )}
                    {(stateVal === '101' || stateVal === '102') && (
                      <Button
                        size="small"
                        variant="contained"
                        disabled={busy}
                        onClick={() => void handleTransition('103')}
                        sx={{ textTransform: 'none', borderRadius: '999px' }}
                      >
                        {causeNotes.trim()
                          ? 'Confirm -> Root Cause Analysis (Auto-Create Change)'
                          : 'Confirm -> Root Cause Analysis (103)'}
                      </Button>
                    )}
                    {stateVal === '103' && (
                      <Button
                        size="small"
                        variant="contained"
                        disabled={busy}
                        onClick={() => void handleTransition('104')}
                        sx={{ textTransform: 'none', borderRadius: '999px' }}
                      >
                        Start Fix -&gt; Fix in Progress (104)
                      </Button>
                    )}
                    {(stateVal === '103' || stateVal === '104') && (
                      <Button
                        size="small"
                        variant="contained"
                        color="success"
                        disabled={busy}
                        onClick={() => void handleTransition('106', 'fix_applied')}
                        sx={{ textTransform: 'none', borderRadius: '999px' }}
                      >
                        Resolve (Fix Applied) -&gt; Auto-Resolve Incidents
                      </Button>
                    )}
                    {stateVal === '106' && (
                      <Button
                        size="small"
                        variant="contained"
                        color="success"
                        disabled={busy}
                        onClick={() => void handleTransition('107', resolutionCode)}
                        sx={{ textTransform: 'none', borderRadius: '999px' }}
                      >
                        Close Problem (107)
                      </Button>
                    )}
                    {(stateVal === '104' || stateVal === '106' || stateVal === '107') && (
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={busy}
                        onClick={() => void handleTransition('103')}
                        sx={{ textTransform: 'none', borderRadius: '999px' }}
                      >
                        Re-Analyze -&gt; Root Cause Analysis (103)
                      </Button>
                    )}
                  </Box>
                </Box>
              )}
            </Box>

            {/* Related / Linked Incidents (Workflows 2 & 3) */}
            <Box sx={{ border: '1px solid #e2e8f0', borderRadius: '16px', p: 1.75, bgcolor: '#fff' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1 }}>
                <Typography sx={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                  Linked Incidents ({relatedIncidents.length})
                </Typography>

                {canEditProblem && unlinkedCandidateIncidents.length > 0 && (
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    <FormControl size="small" sx={{ minWidth: 240 }} disabled={busy}>
                      <InputLabel>Link existing Incident</InputLabel>
                      <Select
                        label="Link existing Incident"
                        value={selectedIncidentToLink}
                        onChange={(e) => setSelectedIncidentToLink(e.target.value)}
                      >
                        {unlinkedCandidateIncidents.slice(0, 25).map((inc) => (
                          <MenuItem key={inc.id} value={inc.id}>
                            {(inc.incidentNumber || inc.id) + ' - ' + (inc.shortDescription || inc.title || '')}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={busy || !selectedIncidentToLink}
                      onClick={() => void handleLinkIncident()}
                      sx={{ textTransform: 'none', borderRadius: '999px' }}
                    >
                      Link Incident
                    </Button>
                  </Box>
                )}
              </Box>

              {relatedIncidents.length === 0 ? (
                <Typography sx={{ fontSize: '0.78rem', color: '#64748b' }}>
                  No incidents currently linked to this Problem. P1 or recurring matching incidents are auto-linked on creation.
                </Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                  {relatedIncidents.map((inc) => {
                    const incId = snVal(inc.sys_id)
                    const incNum = snDisp(inc.number) || incId
                    const incState = snDisp(inc.state) || snVal(inc.state)
                    const incShort = snDisp(inc.short_description)
                    return (
                      <Box
                        key={incId}
                        sx={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          p: 1,
                          borderRadius: '10px',
                          bgcolor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          gap: 1,
                        }}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}>
                            {incNum} · {incShort}
                          </Typography>
                          <Typography sx={{ fontSize: '0.72rem', color: '#64748b' }}>
                            State: {incState} · Priority: {snDisp(inc.priority)} · Close code: {snDisp(inc.close_code) || '--'}
                          </Typography>
                        </Box>
                        {onOpenIncident && incId && (
                          <Button
                            size="small"
                            variant="text"
                            onClick={() => {
                              onClose()
                              onOpenIncident(incId)
                            }}
                            sx={{ textTransform: 'none', flexShrink: 0 }}
                          >
                            Open Incident
                          </Button>
                        )}
                      </Box>
                    )
                  })}
                </Box>
              )}
            </Box>

            {/* Journal / Work Notes */}
            <Box sx={{ border: '1px solid #e2e8f0', borderRadius: '16px', p: 1.75, bgcolor: '#fff' }}>
              <Typography sx={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', mb: 1 }}>
                ServiceNow Work Notes &amp; Automation Audit ({journal.length})
              </Typography>
              {journal.length === 0 ? (
                <Typography sx={{ fontSize: '0.78rem', color: '#64748b', mb: 1 }}>No work notes recorded yet.</Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, maxHeight: 200, overflowY: 'auto', mb: 1.5 }}>
                  {journal.map((entry, idx) => (
                    <Box key={snVal(entry.sys_id) || idx} sx={{ p: 1, borderRadius: '10px', bgcolor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <Typography sx={{ fontSize: '0.8rem', color: '#0f172a' }}>{snDisp(entry.value)}</Typography>
                      <Typography sx={{ fontSize: '0.7rem', color: '#64748b', mt: 0.25 }}>
                        {snDisp(entry.sys_created_by) || 'system'} · {snVal(entry.element) || 'work_notes'} · {snVal(entry.sys_created_on)}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              )}
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                <TextField
                  fullWidth
                  size="small"
                  placeholder="Post an engineering work note to ServiceNow..."
                  value={workNoteText}
                  disabled={busy}
                  onChange={(e) => setWorkNoteText(e.target.value)}
                />
                <Button
                  variant="outlined"
                  disabled={busy || !workNoteText.trim()}
                  onClick={() => void handleAddNote()}
                  sx={{ textTransform: 'none', flexShrink: 0, borderRadius: '999px' }}
                >
                  Add Work Note
                </Button>
              </Box>
            </Box>
          </Box>
        )}
      </DialogContent>
    </Dialog>
  )
}
