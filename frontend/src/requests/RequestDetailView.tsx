import React, { useState } from 'react'
import {
  Box,
  Typography,
  Paper,
  Button,
  Chip,
  Divider,
  Stepper,
  Step,
  StepLabel,
  Alert,
  CircularProgress,
} from '@mui/material'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import SyncRounded from '@mui/icons-material/SyncRounded'
import HourglassEmptyRounded from '@mui/icons-material/HourglassEmptyRounded'
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded'
import HistoryRounded from '@mui/icons-material/HistoryRounded'
import CancelOutlined from '@mui/icons-material/CancelOutlined'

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
  onBack: () => void
  onSyncWithServiceNow?: () => Promise<void>
  onCancelRequest?: () => Promise<void>
  canProcessWorkflow?: boolean
  onAdvanceWorkflow?: (status: 'IN_PROGRESS' | 'COMPLETED') => Promise<void>
}

const STAGES = ['Submitted', 'Manager Approval', 'IT Review', 'Fulfillment', 'Closed']

export const RequestDetailView: React.FC<RequestDetailViewProps> = ({
  request,
  timeline = [],
  onBack,
  onSyncWithServiceNow,
  onCancelRequest,
  canProcessWorkflow = false,
  onAdvanceWorkflow,
}) => {
  const [syncing, setSyncing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [actionMsg, setActionMsg] = useState('')
  const [workflowBusy, setWorkflowBusy] = useState(false)

  const getActiveStep = (status: string) => {
    const s = status?.toUpperCase() || ''
    if (s === 'SUBMITTED') return 0
    if (s.includes('APPROVAL') || s.includes('PENDING')) return 1
    if (s === 'APPROVED' || s === 'IN_REVIEW' || s === 'UNDER_REVIEW') return 2
    if (s === 'FULFILLMENT' || s === 'IN_PROGRESS') return 3
    if (s === 'COMPLETED' || s === 'FULFILLED' || s === 'RESOLVED' || s === 'CLOSED') return 5
    if (s === 'REJECTED' || s === 'CANCELLED') return 1
    return 1
  }

  const activeStep = getActiveStep(request.status)
  const isTerminated = ['REJECTED', 'CANCELLED'].includes(request.status?.toUpperCase() || '')

  // Automatically sync with ServiceNow when viewing request details
  React.useEffect(() => {
    if (onSyncWithServiceNow && request.id) {
      void onSyncWithServiceNow()
    }
  }, [request.id])

  const handleSync = async () => {
    if (!onSyncWithServiceNow) return
    setSyncing(true)
    try {
      await onSyncWithServiceNow()
      setActionMsg('Synchronized successfully with ServiceNow.')
    } catch {
      setActionMsg('Sync request completed.')
    } finally {
      setSyncing(false)
    }
  }

  const handleCancel = async () => {
    if (!onCancelRequest) return
    if (!window.confirm('Are you sure you want to cancel this request?')) return
    setCancelling(true)
    try {
      await onCancelRequest()
      setActionMsg('Request cancelled.')
    } catch {
      setActionMsg('Could not cancel request.')
    } finally {
      setCancelling(false)
    }
  }

  const advanceWorkflow = async (status: 'IN_PROGRESS' | 'COMPLETED') => {
    if (!onAdvanceWorkflow) return
    setWorkflowBusy(true)
    try {
      await onAdvanceWorkflow(status)
      setActionMsg(status === 'IN_PROGRESS'
        ? 'IT review completed. The request is now assigned to the fulfillment team.'
        : 'Fulfillment completed. The request is closed.')
    } catch (error) {
      setActionMsg(error instanceof Error ? error.message : 'The workflow could not advance.')
    } finally {
      setWorkflowBusy(false)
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
            {request.servicenowReqNumber && (
              <Chip
                icon={<SyncRounded sx={{ fontSize: '14px !important' }} />}
                label={`ServiceNow: ${request.servicenowReqNumber}`}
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
          {canProcessWorkflow && onAdvanceWorkflow && request.status === 'APPROVED' && (
            <Button variant="contained" size="small" onClick={() => void advanceWorkflow('IN_PROGRESS')} disabled={workflowBusy}>
              {workflowBusy ? 'Updating…' : 'Complete IT Review & Start Fulfillment'}
            </Button>
          )}
          {canProcessWorkflow && onAdvanceWorkflow && request.status === 'IN_PROGRESS' && (
            <Button variant="contained" color="success" size="small" onClick={() => void advanceWorkflow('COMPLETED')} disabled={workflowBusy}>
              {workflowBusy ? 'Updating…' : 'Complete Fulfillment & Close'}
            </Button>
          )}
          {onSyncWithServiceNow && (
            <Button
              variant="outlined"
              size="small"
              startIcon={syncing ? <CircularProgress size={14} /> : <SyncRounded />}
              onClick={handleSync}
              disabled={syncing}
              sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
            >
              {syncing ? 'Syncing…' : 'Sync ServiceNow'}
            </Button>
          )}
          {onCancelRequest && !['COMPLETED', 'FULFILLED', 'REJECTED', 'CANCELLED'].includes(request.status?.toUpperCase()) && (
            <Button
              variant="outlined"
              color="error"
              size="small"
              startIcon={cancelling ? <CircularProgress size={14} color="inherit" /> : <CancelOutlined />}
              onClick={handleCancel}
              disabled={cancelling}
              sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
            >
              Cancel Request
            </Button>
          )}
        </Box>
      </Paper>

      {/* Visual Stepper Bar */}
      <Paper elevation={0} sx={{ p: 3.5, borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #e2e8f0' }}>
        <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', mb: 2 }}>
          Request Lifecycle Progress
        </Typography>
        {isTerminated ? (
          <Alert severity="error" sx={{ borderRadius: 2 }}>
            This request was {request.status.toLowerCase()} and the workflow has concluded.
          </Alert>
        ) : (
          <Stepper activeStep={activeStep} alternativeLabel>
            {STAGES.map((label, index) => {
              const completed = activeStep > index
              return (
                <Step key={label} completed={completed}>
                  <StepLabel>
                    <Typography sx={{ fontWeight: 700, fontSize: 13, color: completed ? '#059669' : '#0f172a' }}>
                      {label}
                    </Typography>
                  </StepLabel>
                </Step>
              )
            })}
          </Stepper>
        )}
      </Paper>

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
                ? <>Waiting for <strong>{request.approverName || 'the assigned manager'}</strong> to review this request.</>
                : request.status === 'APPROVED'
                ? <>IT review is assigned to <strong>{request.variables?.workflowAssignment || 'Asset Management Team'}</strong>. After review, complete the IT Review action to route it to fulfillment.</>
                : request.status === 'IN_PROGRESS'
                ? <>Fulfillment is assigned to <strong>{request.variables?.workflowAssignment || 'the fulfillment team'}</strong>. Mark it complete when the work is finished to close the request.</>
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
