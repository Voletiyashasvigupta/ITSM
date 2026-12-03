import React, { useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  LinearProgress,
  TextField,
  Typography,
} from '@mui/material'
import AccessTimeRounded from '@mui/icons-material/AccessTimeRounded'
import BoltRounded from '@mui/icons-material/BoltRounded'
import CancelOutlined from '@mui/icons-material/CancelOutlined'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import Inventory2Rounded from '@mui/icons-material/Inventory2Rounded'
import PauseCircleOutlineRounded from '@mui/icons-material/PauseCircleOutlineRounded'
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded'
import RadioButtonCheckedRounded from '@mui/icons-material/RadioButtonCheckedRounded'
import ReplayRounded from '@mui/icons-material/ReplayRounded'
import SyncRounded from '@mui/icons-material/SyncRounded'
import ThumbDownAltOutlined from '@mui/icons-material/ThumbDownAltOutlined'
import ThumbUpAltOutlined from '@mui/icons-material/ThumbUpAltOutlined'
import { resolveRequestWorkflowMeta } from './catalogData'

export interface RequestLifecycleCardProps {
  request: {
    id: string
    requestNumber: string
    serviceName: string
    status: string
    requesterName?: string
    requestedForName?: string
    approverName?: string
    createdAt?: string
    updatedAt?: string
    servicenowReqNumber?: string
    servicenowRitmNumber?: string
    servicenowSyncStatus?: string
    servicenowSyncError?: string
    variables?: Record<string, any>
  }
  canApprove?: boolean
  canReview?: boolean
  canFulfill?: boolean
  canCancel?: boolean
  busy?: boolean
  onApprove?: () => Promise<void>
  onReject?: (reason: string) => Promise<void>
  onCompleteReview?: (notes?: string) => Promise<void>
  onCompleteFulfillment?: (assetTag?: string, notes?: string) => Promise<void>
  onSyncWithServiceNow?: () => Promise<void>
  onRetryServiceNow?: () => Promise<void>
  onCancelRequest?: () => Promise<void>
}

const formatTimestamp = (value?: string): string => {
  if (!value) return 'Pending'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const formatElapsed = (startIso?: string, endIso?: string): string => {
  if (!startIso) return '--'
  const s = new Date(startIso).getTime()
  const e = endIso ? new Date(endIso).getTime() : Date.now()
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return '--'
  const sec = Math.floor((e - s) / 1000)
  const hrs = Math.floor(sec / 3600)
  const mins = Math.floor((sec % 3600) / 60)
  if (hrs > 0) return `${hrs}h ${mins}m`
  if (mins > 0) return `${mins}m ${sec % 60}s`
  return `${sec}s`
}

export const getRequestLifecycleSummary = (
  status: string,
  serviceName: string,
  variables?: Record<string, any>,
): { label: string; color: 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'; stepIndex: number; totalSteps: number } => {
  const s = (status || '').toUpperCase().replace(/\s+/g, '_')
  const wfStage = (variables?.workflowStage || '').toUpperCase()
  const subStage = (variables?.workflowSubStage || '').toUpperCase()
  const snState = String(variables?.serviceNowState || '')
  const snStage = String(variables?.serviceNowStage || '').toLowerCase()
  const meta = resolveRequestWorkflowMeta(serviceName, variables)

  if (s === 'REJECTED') {
    const isValidationFail = wfStage === 'VALIDATION_FAILED' || snStage === 'new_stage_2'
    return {
      label: isValidationFail ? 'Validation Failed' : 'Rejected',
      color: 'error',
      stepIndex: isValidationFail ? 1 : 2,
      totalSteps: 5,
    }
  }
  if (s === 'CANCELLED' || s === 'CANCELED') {
    return { label: 'Cancelled', color: 'error', stepIndex: 5, totalSteps: 5 }
  }
  if (s === 'COMPLETED' || s === 'FULFILLED' || s === 'CLOSED' || s === 'RESOLVED') {
    return { label: 'Closed Complete', color: 'success', stepIndex: 5, totalSteps: 5 }
  }
  if (s === 'IN_PROGRESS' || s === 'FULFILLMENT') {
    if (snState === '-5' || wfStage === 'AWAITING_STOCK' || subStage === 'AWAITING_STOCK') {
      return { label: 'Awaiting Stock (Asset Mgmt)', color: 'warning', stepIndex: 4, totalSteps: 5 }
    }
    return { label: `Fulfillment (${meta.fulfillmentGroup})`, color: 'info', stepIndex: 4, totalSteps: 5 }
  }
  if (s === 'APPROVED' || s === 'IN_REVIEW' || s === 'UNDER_REVIEW') {
    return {
      label: meta.requiresManagerReviewGate ? 'Manager Review Gate' : 'IT Review',
      color: 'info',
      stepIndex: 3,
      totalSteps: 5,
    }
  }
  if (s === 'PENDING_APPROVAL' || s === 'PENDING') {
    return { label: `Pending Approval (${meta.approverGroup})`, color: 'warning', stepIndex: 2, totalSteps: 5 }
  }
  return { label: 'Submitted', color: 'default', stepIndex: 1, totalSteps: 5 }
}

export const RequestLifecycleCard: React.FC<RequestLifecycleCardProps> = ({
  request,
  canApprove = false,
  canReview = false,
  canFulfill = false,
  canCancel = false,
  busy = false,
  onApprove,
  onReject,
  onCompleteReview,
  onCompleteFulfillment,
  onSyncWithServiceNow,
  onRetryServiceNow,
  onCancelRequest,
}) => {
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [fulfillOpen, setFulfillOpen] = useState(false)
  const [assetTag, setAssetTag] = useState('')
  const [fulfillNotes, setFulfillNotes] = useState('')

  const vars = request.variables || {}
  const meta = resolveRequestWorkflowMeta(request.serviceName, vars)
  const summary = getRequestLifecycleSummary(request.status, request.serviceName, vars)
  const statusNorm = (request.status || '').toUpperCase().replace(/\s+/g, '_')

  const isClosed = ['COMPLETED', 'FULFILLED', 'CLOSED', 'RESOLVED'].includes(statusNorm)
  const isRejected = statusNorm === 'REJECTED'
  const isCancelled = statusNorm === 'CANCELLED' || statusNorm === 'CANCELED'
  const isTerminated = isRejected || isCancelled
  const isValidationFailed = isRejected && (vars.workflowStage === 'VALIDATION_FAILED' || vars.serviceNowStage === 'new_stage_2')
  const isOutOfStock = String(vars.serviceNowState || '') === '-5' || vars.workflowStage === 'AWAITING_STOCK' || vars.workflowSubStage === 'AWAITING_STOCK'
  const isPendingApproval = statusNorm === 'PENDING_APPROVAL' || statusNorm === 'SUBMITTED'
  const isReviewGate = statusNorm === 'APPROVED' || statusNorm === 'IN_REVIEW' || statusNorm === 'UNDER_REVIEW'
  const isFulfillment = statusNorm === 'IN_PROGRESS' || statusNorm === 'FULFILLMENT'
  const needsRetry =
    vars.syncStatus === 'PENDING_RETRY' ||
    vars.syncStatus === 'FAILED' ||
    request.servicenowSyncStatus === 'PENDING_RETRY' ||
    request.servicenowSyncStatus === 'FAILED' ||
    (!request.servicenowReqNumber && !request.servicenowRitmNumber)

  // 0-indexed stage pointer across 5 milestones
  let activeIndex = 0
  if (isClosed || isCancelled) activeIndex = 4
  else if (isFulfillment) activeIndex = 3
  else if (isReviewGate) activeIndex = 2
  else if (isRejected) activeIndex = isValidationFailed ? 0 : 1
  else if (isPendingApproval) activeIndex = 1

  const progressPct = isTerminated ? 100 : isClosed ? 100 : activeIndex === 3 ? 80 : activeIndex === 2 ? 60 : activeIndex === 1 ? 40 : 20

  const stages = [
    {
      key: 'submitted',
      title: 'Submitted & Validated',
      subtitle: isValidationFailed
        ? 'Validation failed (missing / invalid variables)'
        : formatTimestamp(request.createdAt),
    },
    {
      key: 'approval',
      title: meta.autoApproved ? 'Auto-Approved' : 'Approval',
      subtitle: isRejected && !isValidationFailed
        ? 'Rejected by approver'
        : meta.autoApproved
        ? 'Policy auto-approval'
        : activeIndex >= 2 || isClosed
        ? `Approved (${meta.approverGroup})`
        : `${request.approverName || 'Manager'} + ${meta.approverGroup}`,
    },
    {
      key: 'review',
      title: meta.requiresManagerReviewGate ? 'Manager Review Gate' : 'IT Review Gate',
      subtitle: meta.requiresManagerReviewGate
        ? activeIndex >= 3 || isClosed
          ? 'Manager reviewed (u_manager_reviewed)'
          : activeIndex === 2
          ? 'Awaiting Manager Review Gate'
          : 'Awaiting approval'
        : activeIndex >= 3 || isClosed
        ? 'Details verified'
        : activeIndex === 2
        ? 'Pending IT review'
        : 'Pending approval',
    },
    {
      key: 'fulfillment',
      title: isOutOfStock ? 'Stock Hold (Out of Stock)' : 'Fulfillment & Stock Check',
      subtitle: isOutOfStock
        ? 'Assigned: Asset Management Team (Liam Carter)'
        : vars.allocatedAssetTag
        ? `Allocated: ${vars.allocatedAssetTag}`
        : `${meta.fulfillmentGroup}`,
    },
    {
      key: 'closed',
      title: isCancelled ? 'Closed Cancelled' : isRejected ? 'Closed Incomplete' : 'Closed Complete',
      subtitle: isClosed || isTerminated ? formatTimestamp(request.updatedAt) : 'Pending completion',
    },
  ]

  const isAssetItem =
    meta.fulfillmentGroup === 'Asset Support Team' ||
    request.serviceName.toLowerCase().includes('asset') ||
    request.serviceName.toLowerCase().includes('laptop')

  return (
    <Box
      sx={{
        p: 2.75,
        borderRadius: 2.5,
        bgcolor: '#ffffff',
        border: '1px solid #e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
      }}
    >
      {/* Top Status & Flow Attribution Strip */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography sx={{ fontSize: 12, fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.4 }}>
            Request Lifecycle & Automation State
          </Typography>
          <Chip
            size="small"
            icon={<BoltRounded sx={{ fontSize: '14px !important' }} />}
            label={meta.flowShortLabel}
            sx={{ bgcolor: '#eff6ff', color: '#0369a1', fontWeight: 700, fontSize: 11, border: '1px solid #bfdbfe' }}
          />
          <Chip
            size="small"
            label={summary.label}
            color={summary.color}
            sx={{ fontWeight: 700, fontSize: 11 }}
          />
          {meta.autoApproved && (
            <Chip
              size="small"
              label="Auto-Approved"
              sx={{ bgcolor: '#ecfdf5', color: '#059669', fontWeight: 700, fontSize: 11, border: '1px solid #a7f3d0' }}
            />
          )}
          {isOutOfStock && (
            <Chip
              size="small"
              icon={<PauseCircleOutlineRounded sx={{ fontSize: '14px !important' }} />}
              label="Out of Stock · Asset Management Hold"
              sx={{ bgcolor: '#fffbeb', color: '#b45309', fontWeight: 700, fontSize: 11, border: '1px solid #fde68a' }}
            />
          )}
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: '#64748b' }}>
          <AccessTimeRounded sx={{ fontSize: 15 }} />
          <Typography sx={{ fontSize: 12, fontWeight: 600 }}>
            {isClosed || isTerminated ? 'Total duration: ' : 'Elapsed: '}
            {formatElapsed(request.createdAt, isClosed || isTerminated ? request.updatedAt : undefined)}
          </Typography>
        </Box>
      </Box>

      {/* Progress Bar */}
      <LinearProgress
        variant="determinate"
        value={progressPct}
        color={isTerminated ? 'error' : isClosed ? 'success' : isOutOfStock ? 'warning' : 'primary'}
        sx={{ height: 7, borderRadius: 99, bgcolor: '#f1f5f9' }}
      />

      {/* 5-Stage Visual Milestone Grid */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' },
          gap: 1.25,
        }}
      >
        {stages.map((stage, idx) => {
          const isCompleted = !isTerminated && (isClosed ? idx <= 4 : idx < activeIndex)
          const isCurrent = !isTerminated && !isClosed && idx === activeIndex
          const isFailedNode = isTerminated && ((idx === 0 && isValidationFailed) || (idx === 1 && isRejected && !isValidationFailed) || idx === 4)

          const borderColor = isFailedNode
            ? '#fca5a5'
            : isCompleted
            ? '#86efac'
            : isCurrent
            ? '#38bdf8'
            : '#e2e8f0'
          const bgColor = isFailedNode
            ? '#fef2f2'
            : isCompleted
            ? '#f0fdf4'
            : isCurrent
            ? '#f0f9ff'
            : '#f8fafc'

          return (
            <Box
              key={stage.key}
              sx={{
                p: 1.5,
                borderRadius: 2,
                border: `1.5px solid ${borderColor}`,
                bgcolor: bgColor,
                display: 'flex',
                flexDirection: 'column',
                gap: 0.5,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                {isFailedNode ? (
                  <CancelOutlined sx={{ fontSize: 16, color: '#dc2626' }} />
                ) : isCompleted ? (
                  <CheckCircleRounded sx={{ fontSize: 16, color: '#16a34a' }} />
                ) : isCurrent ? (
                  <RadioButtonCheckedRounded sx={{ fontSize: 16, color: '#0284c7' }} />
                ) : (
                  <AccessTimeRounded sx={{ fontSize: 16, color: '#94a3b8' }} />
                )}
                <Typography sx={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>
                  {idx + 1}. {stage.title}
                </Typography>
              </Box>
              <Typography sx={{ fontSize: 11, color: '#475569', lineHeight: 1.35 }}>
                {stage.subtitle}
              </Typography>
            </Box>
          )
        })}
      </Box>

      {/* Out-of-Stock / Validation / Outage Context Alerts */}
      {isOutOfStock && (
        <Alert severity="warning" icon={<Inventory2Rounded />} sx={{ borderRadius: 2 }}>
          <strong>Asset Out of Stock (state=-5):</strong> Zero available units matched in ServiceNow <code>alm_asset</code>. Task reassigned to <strong>Asset Management Team (Liam Carter)</strong> for procurement and will auto-resume upon replenishment.
        </Alert>
      )}
      {isValidationFailed && (
        <Alert severity="error" sx={{ borderRadius: 2 }}>
          <strong>Validation Failed:</strong> ServiceNow reported missing or invalid mandatory fields (<code>stage=new_stage_2</code>, <code>state=4</code>). Review specifications and submit a corrected request.
        </Alert>
      )}

      {/* Interactive Workflow Action Buttons */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, pt: 0.5, borderTop: '1px solid #f1f5f9', alignItems: 'center' }}>
        {isPendingApproval && canApprove && onApprove && (
          <Button
            variant="contained"
            color="success"
            size="small"
            disabled={busy}
            startIcon={busy ? <CircularProgress size={14} color="inherit" /> : <ThumbUpAltOutlined />}
            onClick={() => void onApprove()}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
          >
            Approve Request
          </Button>
        )}

        {isPendingApproval && canApprove && onReject && (
          <Button
            variant="outlined"
            color="error"
            size="small"
            disabled={busy}
            startIcon={<ThumbDownAltOutlined />}
            onClick={() => setRejectOpen((v) => !v)}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
          >
            Reject Request
          </Button>
        )}

        {isReviewGate && canReview && onCompleteReview && (
          <Button
            variant="contained"
            size="small"
            disabled={busy}
            startIcon={busy ? <CircularProgress size={14} color="inherit" /> : <PlayArrowRounded />}
            onClick={() => void onCompleteReview()}
            sx={{ bgcolor: '#0284c7', '&:hover': { bgcolor: '#0369a1' }, textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
          >
            {meta.requiresManagerReviewGate ? 'Complete Manager Review (Start Fulfillment)' : 'Complete IT Review & Start Fulfillment'}
          </Button>
        )}

        {isFulfillment && canFulfill && onCompleteFulfillment && (
          <Button
            variant="contained"
            color="success"
            size="small"
            disabled={busy}
            startIcon={busy ? <CircularProgress size={14} color="inherit" /> : <CheckCircleRounded />}
            onClick={() => setFulfillOpen((v) => !v)}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
          >
            Mark Fulfillment Complete
          </Button>
        )}

        {onSyncWithServiceNow && (
          <Button
            variant="outlined"
            size="small"
            disabled={busy}
            startIcon={<SyncRounded />}
            onClick={() => void onSyncWithServiceNow()}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
          >
            Sync ServiceNow
          </Button>
        )}

        {needsRetry && onRetryServiceNow && (
          <Button
            variant="outlined"
            color="warning"
            size="small"
            disabled={busy}
            startIcon={<ReplayRounded />}
            onClick={() => void onRetryServiceNow()}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
          >
            Retry ServiceNow Sync
          </Button>
        )}

        {!isClosed && !isTerminated && canCancel && onCancelRequest && (
          <Button
            variant="outlined"
            color="error"
            size="small"
            disabled={busy}
            startIcon={<CancelOutlined />}
            onClick={() => void onCancelRequest()}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2, ml: 'auto' }}
          >
            Cancel Request
          </Button>
        )}
      </Box>

      {/* Inline Rejection Reason Panel */}
      {rejectOpen && isPendingApproval && canApprove && onReject && (
        <Box sx={{ p: 2, borderRadius: 2, bgcolor: '#fef2f2', border: '1px solid #fecaca', display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <TextField
            size="small"
            fullWidth
            label="Rejection Reason (Required)"
            placeholder="Explain why this request is rejected..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            sx={{ flex: 1, minWidth: 240, bgcolor: '#fff' }}
          />
          <Button
            variant="contained"
            color="error"
            size="small"
            disabled={busy || !rejectReason.trim()}
            onClick={async () => {
              await onReject(rejectReason.trim())
              setRejectReason('')
              setRejectOpen(false)
            }}
            sx={{ textTransform: 'none', fontWeight: 700 }}
          >
            Confirm Rejection
          </Button>
          <Button size="small" onClick={() => setRejectOpen(false)} sx={{ textTransform: 'none' }}>
            Dismiss
          </Button>
        </Box>
      )}

      {/* Inline Fulfillment Completion & Asset Allocation Panel */}
      {fulfillOpen && isFulfillment && canFulfill && onCompleteFulfillment && (
        <Box sx={{ p: 2, borderRadius: 2, bgcolor: '#f0fdf4', border: '1px solid #bbf7d0', display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          {isAssetItem && (
            <TextField
              size="small"
              label="Allocated Asset Tag (Optional)"
              placeholder="e.g. P1000421"
              value={assetTag}
              onChange={(e) => setAssetTag(e.target.value)}
              sx={{ minWidth: 200, bgcolor: '#fff' }}
            />
          )}
          <TextField
            size="small"
            label="Fulfillment / Delivery Notes"
            placeholder="Delivered, software installed, or access provisioned..."
            value={fulfillNotes}
            onChange={(e) => setFulfillNotes(e.target.value)}
            sx={{ flex: 1, minWidth: 240, bgcolor: '#fff' }}
          />
          <Button
            variant="contained"
            color="success"
            size="small"
            disabled={busy}
            onClick={async () => {
              await onCompleteFulfillment(assetTag.trim() || undefined, fulfillNotes.trim() || undefined)
              setAssetTag('')
              setFulfillNotes('')
              setFulfillOpen(false)
            }}
            sx={{ textTransform: 'none', fontWeight: 700 }}
          >
            Confirm Close Complete
          </Button>
          <Button size="small" onClick={() => setFulfillOpen(false)} sx={{ textTransform: 'none' }}>
            Dismiss
          </Button>
        </Box>
      )}
    </Box>
  )
}
