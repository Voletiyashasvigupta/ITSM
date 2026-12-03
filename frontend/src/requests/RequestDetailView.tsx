import React, { useState } from 'react'
import {
  Box,
  Typography,
  Paper,
  Button,
  Chip,
  Divider,
  Alert,
  CircularProgress,
} from '@mui/material'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import SyncRounded from '@mui/icons-material/SyncRounded'
import HourglassEmptyRounded from '@mui/icons-material/HourglassEmptyRounded'
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded'
import HistoryRounded from '@mui/icons-material/HistoryRounded'
import { RequestLifecycleCard } from './RequestLifecycleCard'
import { resolveRequestWorkflowMeta } from './catalogData'

export interface RequestDetailRecord {
  id: string
  requestNumber: string
  serviceId?: string
  serviceName: string
  category?: string
  status: string
  urgency?: string
  priority?: string
  justification?: string
  deliveryLocation?: string
  specialInstructions?: string
  requesterId?: string
  requesterName?: string
  requestedForId?: string
  requestedForName?: string
  approverId?: string | null
  approverName?: string
  createdAt?: string
  updatedAt?: string
  variables?: Record<string, any>
  servicenowReqNumber?: string
  servicenowRitmNumber?: string
  servicenowSyncStatus?: string
  servicenowSyncError?: string
}

export interface RequestTimelineEvent {
  id?: string
  action: string
  actorName?: string
  fromStatus?: string
  toStatus?: string
  comments?: string
  timestamp: string | number
}

export interface RequestDetailViewProps {
  request: RequestDetailRecord
  timeline?: RequestTimelineEvent[]
  canApprove?: boolean
  canReview?: boolean
  canFulfill?: boolean
  canCancel?: boolean
  onBack: () => void
  onApprove?: () => Promise<void>
  onReject?: (reason: string) => Promise<void>
  onCompleteReview?: (notes?: string) => Promise<void>
  onCompleteFulfillment?: (assetTag?: string, notes?: string) => Promise<void>
  onSyncWithServiceNow?: () => Promise<void>
  onRetryServiceNow?: () => Promise<void>
  onCancelRequest?: () => Promise<void>
}

export const RequestDetailView: React.FC<RequestDetailViewProps> = ({
  request,
  timeline = [],
  canApprove = false,
  canReview = false,
  canFulfill = false,
  canCancel = true,
  onBack,
  onApprove,
  onReject,
  onCompleteReview,
  onCompleteFulfillment,
  onSyncWithServiceNow,
  onRetryServiceNow,
  onCancelRequest,
}) => {
  const [syncing, setSyncing] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)
  const [actionMsg, setActionMsg] = useState('')
  const workflowMeta = resolveRequestWorkflowMeta(request.serviceName, request.variables)

  // Sync on open and periodically so completed ServiceNow fulfillment tasks
  // automatically move the request to Closed in this UI.
  React.useEffect(() => {
    // A missing ServiceNow ID requires an explicit idempotent retry; opening
    // the detail page must not create a remote record behind the user's back.
    if (!onSyncWithServiceNow || !request.id || !request.servicenowReqNumber && !request.servicenowRitmNumber) return
    void onSyncWithServiceNow().catch(() => {})
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void onSyncWithServiceNow().catch(() => {})
    }, 30000)
    return () => window.clearInterval(interval)
  }, [request.id, request.servicenowReqNumber, request.servicenowRitmNumber])

  const handleSync = async () => {
    if (!onSyncWithServiceNow) return
    setSyncing(true)
    try {
      await onSyncWithServiceNow()
      setActionMsg('Synchronized successfully with ServiceNow.')
    } catch (error) {
      setActionMsg(error instanceof Error ? error.message : 'ServiceNow synchronization is still pending.')
    } finally {
      setSyncing(false)
    }
  }

  const handleCancel = async () => {
    if (!onCancelRequest) return
    if (!window.confirm('Are you sure you want to cancel this request?')) return
    setActionBusy(true)
    try {
      await onCancelRequest()
      setActionMsg('Request cancelled.')
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Could not cancel request.')
    } finally {
      setActionBusy(false)
    }
  }

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setActionBusy(true)
    try {
      await fn()
      setActionMsg(successMessage)
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Action failed.')
    } finally {
      setActionBusy(false)
    }
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* Top Navigation */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Button
          size="small"
          startIcon={<ArrowBackRounded />}
          onClick={onBack}
          sx={{ textTransform: 'none', fontWeight: 600, color: '#64748b' }}
        >
          Back to My Requests
        </Button>
        <Typography sx={{ color: '#cbd5e1' }}>/</Typography>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
          {request.requestNumber || request.id.slice(0, 8)}
        </Typography>
      </Box>

      {actionMsg && (
        <Alert severity="info" onClose={() => setActionMsg('')} sx={{ borderRadius: 2 }}>
          {actionMsg}
        </Alert>
      )}

      {/* Main Header Card */}
      <Paper
        elevation={0}
        sx={{
          p: 3.5,
          borderRadius: 3,
          bgcolor: '#ffffff',
          border: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', md: 'center' },
          flexDirection: { xs: 'column', md: 'row' },
          gap: 2,
        }}
      >
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mb: 1 }}>
            <Typography variant="h5" sx={{ fontWeight: 800, color: '#0f172a' }}>
              {request.requestNumber || request.id}
            </Typography>
            <Chip
              label={request.status.replace(/_/g, ' ')}
              color={
                  ['COMPLETED', 'FULFILLED', 'RESOLVED', 'CLOSED'].includes(request.status?.toUpperCase())
                  ? 'success'
                  : ['REJECTED', 'CANCELLED'].includes(request.status?.toUpperCase())
                  ? 'error'
                  : 'warning'
              }
              sx={{ fontWeight: 700, fontSize: 12 }}
            />
            {(request.servicenowReqNumber || request.servicenowRitmNumber) && (
              <Chip
                icon={<SyncRounded sx={{ fontSize: '14px !important' }} />}
                label={`ServiceNow: ${request.servicenowReqNumber || request.servicenowRitmNumber}`}
                sx={{ bgcolor: '#ecfdf5', color: '#059669', fontWeight: 700, fontSize: 11 }}
              />
            )}
          </Box>
          <Typography sx={{ color: '#475569', fontSize: 15, fontWeight: 600 }}>
            {request.serviceName}
          </Typography>
          <Typography sx={{ color: '#94a3b8', fontSize: 13, mt: 0.5 }}>
            Submitted by {request.requesterName || 'Employee'} · {request.createdAt || 'Recent'}
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', gap: 1.5 }}>
          {onSyncWithServiceNow && (
            <Button
              variant="outlined"
              size="small"
              startIcon={syncing ? <CircularProgress size={14} /> : <SyncRounded />}
              onClick={handleSync}
              disabled={syncing || actionBusy}
              sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
            >
              {syncing ? 'Syncing…' : 'Sync ServiceNow'}
            </Button>
          )}
        </Box>
      </Paper>

      {/* End-to-End Request Lifecycle Tracker & Workflow Buttons */}
      <RequestLifecycleCard
        request={request}
        canApprove={canApprove}
        canReview={canReview}
        canFulfill={canFulfill}
        canCancel={canCancel}
        busy={syncing || actionBusy}
        onApprove={onApprove ? () => runAction(onApprove, 'Request approved.') : undefined}
        onReject={onReject ? (reason) => runAction(() => onReject(reason), 'Request rejected.') : undefined}
        onCompleteReview={
          onCompleteReview
            ? (notes) => runAction(() => onCompleteReview(notes), 'Manager/IT Review completed; fulfillment started.')
            : undefined
        }
        onCompleteFulfillment={
          onCompleteFulfillment
            ? (tag, notes) => runAction(() => onCompleteFulfillment(tag, notes), 'Fulfillment completed and request closed.')
            : undefined
        }
        onSyncWithServiceNow={onSyncWithServiceNow ? handleSync : undefined}
        onRetryServiceNow={
          onRetryServiceNow
            ? () => runAction(onRetryServiceNow, 'ServiceNow retry executed.')
            : undefined
        }
        onCancelRequest={onCancelRequest ? handleCancel : undefined}
      />

      {/* Two Column Layout: Details & Sidecar */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' }, gap: 3 }}>
        {/* Left Column: Form Details & Variables */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Paper elevation={0} sx={{ p: 3, borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #e2e8f0' }}>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 2 }}>
              Request Specifications
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>SERVICE NAME</Typography>
                <Typography sx={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>{request.serviceName}</Typography>
              </Box>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>CATEGORY</Typography>
                <Typography sx={{ fontSize: 14, color: '#334155' }}>{request.category || 'Standard Catalog'}</Typography>
              </Box>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>REQUESTED BY (SUBMITTER)</Typography>
                <Typography sx={{ fontSize: 14, fontWeight: 600, color: '#0f172a' }}>{request.requesterName || 'Employee Submitter'}</Typography>
              </Box>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>REQUESTED FOR (RECIPIENT)</Typography>
                <Typography sx={{ fontSize: 14, fontWeight: 600, color: '#0f172a' }}>{request.requestedForName || request.requesterName || 'Employee'}</Typography>
              </Box>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>SUBMISSION DATE</Typography>
                <Typography sx={{ fontSize: 14, color: '#334155' }}>{request.createdAt || 'Recent'}</Typography>
              </Box>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>DESIGNATED APPROVER</Typography>
                <Typography sx={{ fontSize: 14, color: '#334155' }}>{request.approverName || 'Department Manager'}</Typography>
              </Box>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>URGENCY / PRIORITY</Typography>
                <Typography sx={{ fontSize: 14, color: '#334155' }}>{request.urgency || request.priority || '3 - Moderate'}</Typography>
              </Box>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>DELIVERY LOCATION</Typography>
                <Typography sx={{ fontSize: 14, color: '#334155' }}>{request.deliveryLocation || 'Corporate HQ'}</Typography>
              </Box>
              <Box sx={{ gridColumn: { xs: '1', sm: '1 / span 2' } }}>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>BUSINESS JUSTIFICATION</Typography>
                <Typography sx={{ fontSize: 13, color: '#334155', mt: 0.5, bgcolor: '#f8fafc', p: 1.5, borderRadius: 1.5, border: '1px solid #f1f5f9' }}>
                  {request.justification || 'Standard business provisioning requested.'}
                </Typography>
              </Box>
            </Box>

            {request.variables && Object.keys(request.variables).length > 0 && (
              <>
                <Divider sx={{ my: 2.5 }} />
                <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 1.5 }}>
                  Form Answers & Variables
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {Object.entries(request.variables).map(([k, v]) => (
                    <Box
                      key={k}
                      sx={{
                        p: 1.5,
                        borderRadius: 1.5,
                        bgcolor: '#f8fafc',
                        border: '1px solid #f1f5f9',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>
                        {k}
                      </Typography>
                      <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                        {String(v)}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </>
            )}
          </Paper>

          {/* Activity Timeline / Audit Stream */}
          <Paper elevation={0} sx={{ p: 3, borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #e2e8f0' }}>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
              <HistoryRounded sx={{ color: '#0284c7' }} /> Activity Stream & Audit History
            </Typography>
            {timeline.length === 0 ? (
              <Box sx={{ py: 2 }}>
                <Typography sx={{ fontSize: 13, color: '#64748b', fontStyle: 'italic' }}>
                  No activity history recorded yet. Timeline events will populate as approval and fulfillment state changes occur via backend workflow transitions.
                </Typography>
              </Box>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {timeline.map((evt, idx) => (
                  <Box
                    key={idx}
                    sx={{
                      p: 1.5,
                      borderRadius: 2,
                      bgcolor: '#f8fafc',
                      borderLeft: '4px solid #0284c7',
                    }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                      <Typography sx={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>
                        {evt.action || 'Stage Transition'}
                      </Typography>
                      <Typography sx={{ fontSize: 11, color: '#94a3b8' }}>
                        {typeof evt.timestamp === 'number' ? new Date(evt.timestamp).toLocaleString() : evt.timestamp}
                      </Typography>
                    </Box>
                    <Typography sx={{ fontSize: 12, color: '#475569' }}>
                      {evt.comments || `Action performed by ${evt.actorName || 'System Process'}`}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Paper>
        </Box>

        {/* Right Column: ServiceNow Sync Card */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Paper elevation={0} sx={{ p: 3, borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #e2e8f0' }}>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
              <SyncRounded sx={{ color: '#059669' }} /> ServiceNow Sync
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>SERVICENOW REQ</Typography>
                <Typography sx={{ fontSize: 14, fontWeight: 800, color: '#059669' }}>
                  {request.servicenowReqNumber || 'Sync in progress…'}
                </Typography>
              </Box>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>REQUESTED ITEM (RITM)</Typography>
                <Typography sx={{ fontSize: 14, fontWeight: 800, color: '#059669' }}>
                  {request.servicenowRitmNumber || 'RITM pending'}
                </Typography>
              </Box>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>SYNC STATE</Typography>
                <Chip
                  label={request.servicenowSyncStatus || 'SYNCHRONIZED'}
                  size="small"
                  sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#ecfdf5', color: '#059669' }}
                />
              </Box>
              <Divider />
              <Button
                size="small"
                endIcon={<OpenInNewRounded sx={{ fontSize: 14 }} />}
                href="https://dev426011.service-now.com"
                target="_blank"
                rel="noreferrer"
                sx={{ textTransform: 'none', fontWeight: 700, color: '#0284c7', p: 0, justifyContent: 'flex-start' }}
              >
                Open in ServiceNow Instance
              </Button>
            </Box>
          </Paper>

          <Paper elevation={0} sx={{ p: 3, borderRadius: 2.5, bgcolor: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <Typography sx={{ fontWeight: 800, fontSize: 14, color: '#0f172a', mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
              <HourglassEmptyRounded sx={{ fontSize: 18, color: '#d97706' }} /> Workflow Assignment
            </Typography>
            <Typography sx={{ fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
              {request.status === 'PENDING_APPROVAL'
                ? <>Waiting for <strong>{request.approverName || 'the assigned manager'}</strong> + <strong>{workflowMeta.approverGroup}</strong> to review this request.</>
                : request.status === 'APPROVED'
                ? <>Approval complete. {workflowMeta.requiresManagerReviewGate ? 'Paused at Manager Review Gate until u_manager_reviewed is confirmed before Asset Support allocation.' : 'Ready for IT Review & fulfillment handoff.'}</>
                : request.status === 'IN_PROGRESS'
                ? <>Fulfillment is assigned to <strong>{request.variables?.workflowAssignment || workflowMeta.fulfillmentGroup}</strong>. The request closes automatically when ServiceNow fulfillment tasks complete.</>
                : request.status === 'COMPLETED' || request.status === 'FULFILLED'
                ? <>All workflow stages are complete. This request is closed.</>
                : <>Assigned approver: <strong>{request.approverName || 'Manager'}</strong>.</>}
            </Typography>
          </Paper>
        </Box>
      </Box>
    </Box>
  )
}
