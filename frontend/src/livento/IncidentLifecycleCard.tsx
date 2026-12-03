import React from 'react'
import { Box, Button, Chip, LinearProgress, Typography } from '@mui/material'
import AccessTimeRounded from '@mui/icons-material/AccessTimeRounded'
import BoltRounded from '@mui/icons-material/BoltRounded'
import CancelOutlined from '@mui/icons-material/CancelOutlined'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import PauseCircleOutlineRounded from '@mui/icons-material/PauseCircleOutlineRounded'
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded'
import RadioButtonCheckedRounded from '@mui/icons-material/RadioButtonCheckedRounded'

export interface IncidentLifecycleProps {
  incident: {
    id: string
    incidentNumber?: string
    state?: string
    status: string
    priority: string
    assignmentGroup?: string | null
    assignedTo?: string
    closeCode?: string
    closeNotes?: string
    linkedProblemId?: string
    linkedProblemNumber?: string
    openedAt?: string
    resolvedAt?: string
    closedAt?: string
    createdAt: string
    updatedAt: string
  }
  comments: Array<{
    id: string
    authorId: string
    comment: string
    createdAt: string
    element?: string
  }>
  flowExecutions?: Array<{
    sys_id?: unknown
    flow?: unknown
    state?: unknown
    run_time?: unknown
    sys_created_on?: unknown
    sys_updated_on?: unknown
  }>
  canTransition?: boolean
  busy?: boolean
  onTransition?: (targetState: string) => void
  onFocusResolve?: () => void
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

const KNOWN_FLOW_NAMES: Record<string, string> = {
  eee5cb8e2fb817107528118a6fa4e3b0: 'Automated Incident Triage & Routing',
  affdf58b2fb8db107528118a6fa4e35a: 'Auto-Close Resolved Incident',
  '1edb73c32f7c1f107528118a6fa4e3e0': 'Auto-Create & Link Problem',
}

const formatTimestamp = (value?: string): string => {
  if (!value) return 'Pending'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const formatDuration = (startIso?: string, endIso?: string): string => {
  if (!startIso || !endIso) return '--'
  const start = new Date(startIso).getTime()
  const end = new Date(endIso).getTime()
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return '--'
  const totalSec = Math.floor((end - start) / 1000)
  const hrs = Math.floor(totalSec / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  if (hrs > 0) return `${hrs}h ${mins}m`
  if (mins > 0) return `${mins}m ${secs}s`
  return `${secs}s`
}

/**
 * Displays the end-to-end ITIL & ServiceNow automation lifecycle tracker for an incident.
 */
export const IncidentLifecycleCard: React.FC<IncidentLifecycleProps> = ({
  incident,
  comments,
  flowExecutions = [],
  canTransition = false,
  busy = false,
  onTransition,
  onFocusResolve,
}) => {
  const stateNorm = (incident.state || incident.status || 'New').toLowerCase()
  const isCanceled = stateNorm.includes('cancel')
  const isClosed = stateNorm === 'closed'
  const isResolved = stateNorm === 'resolved' || isClosed
  const isOnHold = stateNorm.includes('hold')
  const isInProgress = stateNorm.includes('progress') || isOnHold

  const triageNote = comments.find((c) => c.comment.includes('[AUTO-TRIAGE]'))
  const closeNote = comments.find((c) => c.comment.includes('[AUTO-CLOSE]'))
  const isTriaged = Boolean(triageNote || incident.assignmentGroup || incident.assignedTo)
  const isServiceNowTicket = /^[0-9a-f]{32}$/i.test(incident.id)

  // Current milestone index (0..4): 0 New, 1 Triaged, 2 In Progress / On Hold, 3 Resolved, 4 Closed
  let activeStage = 0
  if (isClosed) activeStage = 4
  else if (isResolved) activeStage = 3
  else if (isInProgress) activeStage = 2
  else if (isTriaged) activeStage = 1

  const progressPct = isCanceled
    ? 100
    : activeStage === 4
    ? 100
    : activeStage === 3
    ? 80
    : activeStage === 2
    ? 60
    : activeStage === 1
    ? 40
    : 20

  const openedTime = incident.openedAt || incident.createdAt
  const resolvedTime = incident.resolvedAt || (isResolved ? incident.updatedAt : undefined)
  const closedTime = incident.closedAt || closeNote?.createdAt || (isClosed ? incident.updatedAt : undefined)
  const elapsedText = isClosed || isResolved
    ? `Total lifecycle: ${formatDuration(openedTime, closedTime || resolvedTime)}`
    : `Open duration: ${formatDuration(openedTime, new Date().toISOString())}`

  const stages = [
    {
      key: 'new',
      label: 'New',
      caption: formatTimestamp(openedTime),
      detail: 'Logged & opened',
      done: activeStage > 0 || isClosed,
      active: !isCanceled && activeStage === 0,
    },
    {
      key: 'triaged',
      label: 'Auto-Triaged',
      caption: formatTimestamp(triageNote?.createdAt || (isTriaged ? openedTime : undefined)),
      detail: incident.assignmentGroup
        ? `${incident.assignmentGroup}${incident.assignedTo ? ` · ${incident.assignedTo}` : ''}`
        : 'Routing queued',
      done: isTriaged && (activeStage > 1 || isClosed),
      active: !isCanceled && activeStage === 1,
    },
    {
      key: 'investigation',
      label: isOnHold ? 'On Hold' : 'In Progress',
      caption: `${comments.length} activity ${comments.length === 1 ? 'entry' : 'entries'}`,
      detail: isOnHold ? 'Awaiting dependency' : 'Engineer troubleshooting',
      done: activeStage > 2 || isClosed,
      active: !isCanceled && activeStage === 2,
      warning: isOnHold && !isCanceled,
    },
    {
      key: 'resolved',
      label: 'Resolved',
      caption: formatTimestamp(resolvedTime),
      detail: incident.closeCode || 'Awaiting fix',
      done: activeStage > 3 || isClosed,
      active: !isCanceled && activeStage === 3,
    },
    {
      key: 'closed',
      label: closeNote ? 'Closed (Auto)' : 'Closed',
      caption: formatTimestamp(closedTime),
      detail: closeNote ? 'Workflow verified' : isClosed ? 'Completed' : 'Auto-closes on resolve',
      done: isClosed,
      active: false,
    },
  ]

  return (
    <Box
      sx={{
        my: 2.25,
        p: 2,
        borderRadius: '16px',
        bgcolor: '#f8fafc',
        border: '1px solid #e2e8f0',
      }}
    >
      {/* Card Header */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1,
          mb: 1.5,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography
            variant="subtitle2"
            sx={{ fontWeight: 800, color: '#0f172a', letterSpacing: '0.02em', textTransform: 'uppercase', fontSize: '0.75rem' }}
          >
            Incident Lifecycle &amp; Tracking
          </Typography>
          <Chip
            size="small"
            label={isCanceled ? 'Canceled' : `Stage ${activeStage + 1} of 5 · ${progressPct}%`}
            color={isCanceled ? 'error' : isClosed ? 'success' : 'primary'}
            sx={{ height: 22, fontSize: '0.72rem', fontWeight: 700 }}
          />
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: '#475569', fontSize: '0.78rem' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <AccessTimeRounded sx={{ fontSize: 15, color: '#64748b' }} />
            <span>{elapsedText}</span>
          </Box>
        </Box>
      </Box>

      {/* Progress Bar */}
      <LinearProgress
        variant="determinate"
        value={progressPct}
        color={isCanceled ? 'error' : isClosed ? 'success' : isOnHold ? 'warning' : 'primary'}
        sx={{ height: 6, borderRadius: 999, mb: 2, bgcolor: '#e2e8f0' }}
      />

      {/* Horizontal Stepper */}
      {isCanceled ? (
        <Box
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 1,
            px: 1.75,
            py: 0.9,
            borderRadius: '12px',
            bgcolor: '#fee2e2',
            color: '#991b1b',
            fontWeight: 700,
            fontSize: '0.84rem',
          }}
        >
          <CancelOutlined sx={{ fontSize: 18 }} />
          <span>Incident Canceled ({formatTimestamp(incident.updatedAt)})</span>
        </Box>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(5, minmax(0, 1fr))' },
            gap: 1.25,
          }}
        >
          {stages.map((stage, idx) => {
            const isComplete = stage.done
            const isActive = stage.active
            const isWarning = Boolean(stage.warning)
            const borderColor = isComplete
              ? '#86efac'
              : isWarning
              ? '#fcd34d'
              : isActive
              ? '#93c5fd'
              : '#e2e8f0'
            const bgColor = isComplete
              ? '#f0fdf4'
              : isWarning
              ? '#fffbeb'
              : isActive
              ? '#eff6ff'
              : '#ffffff'
            const titleColor = isComplete
              ? '#166534'
              : isWarning
              ? '#92400e'
              : isActive
              ? '#1d4ed8'
              : '#64748b'

            return (
              <Box
                key={stage.key}
                sx={{
                  p: 1.25,
                  borderRadius: '12px',
                  bgcolor: bgColor,
                  border: `1px solid ${borderColor}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 0.4,
                  position: 'relative',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                  {isComplete ? (
                    <CheckCircleRounded sx={{ fontSize: 16, color: '#16a34a' }} />
                  ) : isWarning ? (
                    <PauseCircleOutlineRounded sx={{ fontSize: 16, color: '#d97706' }} />
                  ) : isActive ? (
                    <RadioButtonCheckedRounded sx={{ fontSize: 16, color: '#2563eb' }} />
                  ) : (
                    <Box
                      sx={{
                        width: 16,
                        height: 16,
                        borderRadius: '50%',
                        border: '1.5px solid #cbd5e1',
                        color: '#94a3b8',
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {idx + 1}
                    </Box>
                  )}
                  <Typography sx={{ fontSize: '0.79rem', fontWeight: 700, color: titleColor }}>
                    {stage.label}
                  </Typography>
                </Box>
                <Typography sx={{ fontSize: '0.72rem', fontWeight: 600, color: '#334155', lineHeight: 1.3 }}>
                  {stage.detail}
                </Typography>
                <Typography sx={{ fontSize: '0.69rem', color: '#64748b' }}>
                  {stage.caption}
                </Typography>
              </Box>
            )
          })}
        </Box>
      )}

      {/* ServiceNow Automation Flows & Quick Actions */}
      <Box
        sx={{
          mt: 1.75,
          pt: 1.25,
          borderTop: '1px dashed #cbd5e1',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1.25,
        }}
      >
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
          <Typography sx={{ fontSize: '0.74rem', fontWeight: 700, color: '#475569', display: 'inline-flex', alignItems: 'center', gap: 0.4 }}>
            <BoltRounded sx={{ fontSize: 15, color: '#0284c7' }} />
            ServiceNow Workflows:
          </Typography>
          <Chip
            size="small"
            color={isTriaged ? 'success' : 'default'}
            variant={isTriaged ? 'filled' : 'outlined'}
            label={
              isTriaged
                ? `Auto-Triage: ${incident.assignmentGroup || 'Routed'}${incident.assignedTo ? ` -> ${incident.assignedTo}` : ''}`
                : 'Auto-Triage: Pending'
            }
          />
          <Chip
            size="small"
            color={closeNote || isClosed ? 'success' : 'info'}
            variant={closeNote || isClosed ? 'filled' : 'outlined'}
            label={
              closeNote || isClosed
                ? 'Auto-Close Resolved: Executed (Closed)'
                : 'Auto-Close Resolved: Armed (on Resolve)'
            }
          />
          {incident.linkedProblemNumber && (
            <Chip
              size="small"
              color="secondary"
              variant="filled"
              label={`Linked Problem: ${incident.linkedProblemNumber}`}
            />
          )}
          {flowExecutions.slice(0, 3).map((fx, i) => {
            const flowId = snVal(fx.flow)
            const flowLabel = KNOWN_FLOW_NAMES[flowId] || snDisp(fx.flow) || 'Flow Execution'
            const fxState = snDisp(fx.state) || snVal(fx.state)
            const runMs = snVal(fx.run_time)
            return (
              <Chip
                key={snVal(fx.sys_id) || `${flowId}-${i}`}
                size="small"
                variant="outlined"
                color={fxState.toLowerCase().includes('complete') ? 'success' : 'default'}
                label={`${flowLabel}: ${fxState}${runMs ? ` (${runMs}ms)` : ''}`}
                sx={{ fontSize: '0.7rem', bgcolor: '#ffffff' }}
              />
            )
          })}
        </Box>

        {!isClosed && !isCanceled && isServiceNowTicket && (
          canTransition && onTransition ? (
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {!isInProgress && !isResolved && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<PlayArrowRounded />}
                  disabled={busy}
                  onClick={() => onTransition('In Progress')}
                  sx={{ textTransform: 'none', borderRadius: '999px' }}
                >
                  Start Work
                </Button>
              )}
              {!isOnHold && !isResolved && (
                <Button
                  size="small"
                  variant="outlined"
                  color="warning"
                  startIcon={<PauseCircleOutlineRounded />}
                  disabled={busy}
                  onClick={() => onTransition('On Hold')}
                  sx={{ textTransform: 'none', borderRadius: '999px' }}
                >
                  Put On Hold
                </Button>
              )}
              {isOnHold && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<PlayArrowRounded />}
                  disabled={busy}
                  onClick={() => onTransition('In Progress')}
                  sx={{ textTransform: 'none', borderRadius: '999px' }}
                >
                  Resume Work
                </Button>
              )}
              {!isResolved && onFocusResolve && (
                <Button
                  size="small"
                  variant="contained"
                  color="success"
                  disabled={busy}
                  onClick={onFocusResolve}
                  sx={{ textTransform: 'none', borderRadius: '999px' }}
                >
                  Resolve &amp; Auto-Close
                </Button>
              )}
            </Box>
          ) : (
            <Chip
              size="small"
              variant="outlined"
              color="default"
              label={`Assigned Manager Only · ${incident.assignedTo || incident.assignmentGroup || 'Unassigned'}`}
              sx={{ fontSize: '0.72rem', bgcolor: '#ffffff', color: '#475569' }}
            />
          )
        )}
      </Box>
    </Box>
  )
}
