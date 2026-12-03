import React, { useState } from 'react'
import {
  Box,
  Typography,
  Paper,
  Button,
  Chip,
  TextField,
  InputAdornment,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  IconButton,
  Tooltip,
  Skeleton,
  Alert,
} from '@mui/material'
import SearchRounded from '@mui/icons-material/SearchRounded'
import RefreshRounded from '@mui/icons-material/RefreshRounded'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded'
import SyncRounded from '@mui/icons-material/SyncRounded'
import AddRounded from '@mui/icons-material/AddRounded'
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded'
import { getRequestLifecycleSummary } from './RequestLifecycleCard'

export interface RequestItem {
  id: string
  requestNumber: string
  serviceName: string
  status: string
  createdAt: string
  requesterName?: string
  requestedForName?: string
  priority?: string
  department?: string
  servicenowReqNumber?: string
  servicenowRitmNumber?: string
  serviceNowSysId?: string
  fields?: Record<string, any>
}

export interface MyRequestsViewProps {
  requests: RequestItem[]
  loading?: boolean
  error?: string | null
  onOpenRequest: (request: RequestItem) => void
  onNewRequest: () => void
  onRefresh?: () => void
}

export const MyRequestsView: React.FC<MyRequestsViewProps> = ({
  requests,
  loading = false,
  error = null,
  onOpenRequest,
  onNewRequest,
  onRefresh,
}) => {
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  const formatStatus = (status: string) => {
    if (!status) return 'SUBMITTED'
    return status.replace(/_/g, ' ')
  }

  const filteredRequests = requests.filter((req) => {
    const text = `${req.requestNumber || ''} ${req.serviceName || ''} ${req.requesterName || ''} ${req.requestedForName || ''} ${req.servicenowReqNumber || ''}`.toLowerCase()
    if (search && !text.includes(search.toLowerCase())) return false

    const s = req.status?.toUpperCase() || ''
    if (filter === 'All') return true
    if (filter === 'Pending Approval') return s.includes('PENDING') || s.includes('APPROVAL')
    if (filter === 'Active') return !['COMPLETED', 'RESOLVED', 'REJECTED', 'CANCELLED'].includes(s)
    if (filter === 'Completed') return ['COMPLETED', 'RESOLVED', 'CLOSED'].includes(s)
    if (filter === 'Cancelled / Rejected') return ['REJECTED', 'CANCELLED'].includes(s)
    return true
  })

  const handleChangePage = (_: unknown, newPage: number) => {
    setPage(newPage)
  }

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRowsPerPage(parseInt(event.target.value, 10))
    setPage(0)
  }

  const paginatedRequests = filteredRequests.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* Header Bar */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', md: 'center' },
          flexDirection: { xs: 'column', md: 'row' },
          gap: 2,
        }}
      >
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 0.5 }}>
            <Typography variant="h5" sx={{ fontWeight: 800, color: '#0f172a' }}>
              My Requests
            </Typography>
            <Chip
              label={`${requests.length} Total`}
              size="small"
              sx={{ bgcolor: '#e0f2fe', color: '#0369a1', fontWeight: 700, fontSize: 11 }}
            />
          </Box>
          <Typography variant="body2" sx={{ color: '#64748b' }}>
            Monitor request fulfillment lifecycle, approvals, and live ServiceNow status synchronization
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', gap: 1.5, width: { xs: '100%', md: 'auto' } }}>
          <TextField
            size="small"
            placeholder="Search by REQ#, service..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(0)
            }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRounded sx={{ color: '#94a3b8', fontSize: 18 }} />
                  </InputAdornment>
                ),
              },
            }}
            sx={{
              width: { xs: '100%', md: 260 },
              bgcolor: '#ffffff',
              '& .MuiOutlinedInput-root': {
                borderRadius: 2,
                '& fieldset': { borderColor: '#e2e8f0' },
              },
            }}
          />
          {onRefresh && (
            <Tooltip title="Refresh Requests">
              <IconButton
                onClick={onRefresh}
                sx={{ border: '1px solid #e2e8f0', bgcolor: '#ffffff', borderRadius: 2 }}
              >
                <RefreshRounded sx={{ fontSize: 20, color: '#64748b' }} />
              </IconButton>
            </Tooltip>
          )}
          <Button
            variant="contained"
            startIcon={<AddRounded />}
            onClick={onNewRequest}
            sx={{
              bgcolor: '#0284c7',
              '&:hover': { bgcolor: '#0369a1' },
              textTransform: 'none',
              fontWeight: 700,
              borderRadius: 2,
              px: 2.5,
              whiteSpace: 'nowrap',
            }}
          >
            New Request
          </Button>
        </Box>
      </Box>

      {/* Error Alert if any */}
      {error && (
        <Alert
          severity="error"
          sx={{ borderRadius: 2 }}
          action={
            onRefresh && (
              <Button color="inherit" size="small" onClick={onRefresh}>
                Retry
              </Button>
            )
          }
        >
          {error}
        </Alert>
      )}

      {/* Filter Chips Bar */}
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        {['All', 'Active', 'Pending Approval', 'Completed', 'Cancelled / Rejected'].map((tab) => (
          <Chip
            key={tab}
            label={tab}
            clickable
            color={filter === tab ? 'primary' : 'default'}
            variant={filter === tab ? 'filled' : 'outlined'}
            onClick={() => {
              setFilter(tab)
              setPage(0)
            }}
            sx={{
              fontWeight: 700,
              fontSize: 12,
              borderRadius: 1.5,
              bgcolor: filter === tab ? '#0284c7' : '#ffffff',
              borderColor: '#e2e8f0',
            }}
          />
        ))}
      </Box>

      {/* Requests Table Paper */}
      <Paper elevation={0} sx={{ borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        {loading ? (
          <Box sx={{ p: 3 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 1.5, borderBottom: '1px solid #f1f5f9' }}>
                <Skeleton variant="text" width={100} height={24} />
                <Skeleton variant="text" width={220} height={24} sx={{ flex: 1 }} />
                <Skeleton variant="text" width={120} height={24} />
                <Skeleton variant="rounded" width={90} height={24} />
                <Skeleton variant="text" width={110} height={24} />
                <Skeleton variant="rounded" width={80} height={28} />
              </Box>
            ))}
          </Box>
        ) : filteredRequests.length === 0 ? (
          <Box sx={{ p: 6, textAlign: 'center' }}>
            <ReceiptLongRounded sx={{ fontSize: 48, color: '#cbd5e1', mb: 1.5 }} />
            <Typography variant="h6" sx={{ fontWeight: 700, color: '#334155', mb: 0.5 }}>
              No requests found
            </Typography>
            <Typography variant="body2" sx={{ color: '#64748b', mb: 2.5 }}>
              {search
                ? `No requests matching "${search}".`
                : 'You have not submitted any service requests yet.'}
            </Typography>
            <Button
              variant="contained"
              onClick={onNewRequest}
              sx={{ bgcolor: '#0284c7', textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
            >
              Browse Service Catalog
            </Button>
          </Box>
        ) : (
          <>
            <TableContainer>
              <Table sx={{ minWidth: 800 }}>
                <TableHead sx={{ bgcolor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12, color: '#475569', py: 1.5 }}>
                      REQUEST NUMBER
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12, color: '#475569', py: 1.5 }}>
                      SERVICE OFFERING
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12, color: '#475569', py: 1.5 }}>
                      REQUESTED FOR
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12, color: '#475569', py: 1.5 }}>
                      SUBMISSION DATE
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12, color: '#475569', py: 1.5 }}>
                      LIFECYCLE STAGE
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12, color: '#475569', py: 1.5 }}>
                      SERVICENOW SYNC
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, fontSize: 12, color: '#475569', py: 1.5 }}>
                      ACTION
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {paginatedRequests.map((req) => (
                    <TableRow
                      key={req.id}
                      hover
                      onClick={() => onOpenRequest(req)}
                      sx={{
                        cursor: 'pointer',
                        '&:hover': { bgcolor: '#f8fafc' },
                        borderBottom: '1px solid #f1f5f9',
                      }}
                    >
                      <TableCell sx={{ fontWeight: 700, color: '#0284c7', fontSize: 13 }}>
                        {req.requestNumber || req.id.slice(0, 8)}
                      </TableCell>
                      <TableCell>
                        <Typography sx={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>
                          {req.serviceName || 'Service Request'}
                        </Typography>
                        {req.department && (
                          <Typography sx={{ fontSize: 11, color: '#64748b' }}>
                            Dept: {req.department.replaceAll('_', ' ')}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                          <PersonOutlineRounded sx={{ fontSize: 16, color: '#64748b' }} />
                          <Typography sx={{ fontSize: 13, color: '#334155', fontWeight: 600 }}>
                            {req.requestedForName || req.requesterName || 'Current Employee'}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ fontSize: 13, color: '#475569' }}>
                        {req.createdAt || 'Recent'}
                      </TableCell>
                      <TableCell>
                        {(() => {
                          const lc = getRequestLifecycleSummary(req.status, req.serviceName, req.fields)
                          return (
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.4, alignItems: 'flex-start' }}>
                              <Chip
                                label={lc.label}
                                size="small"
                                color={lc.color}
                                sx={{ fontWeight: 700, fontSize: 11, height: 24 }}
                              />
                              <Typography sx={{ fontSize: 10, color: '#64748b', fontWeight: 700 }}>
                                Stage {lc.stepIndex}/{lc.totalSteps} · {formatStatus(req.status)}
                              </Typography>
                            </Box>
                          )
                        })()}
                      </TableCell>
                      <TableCell>
                        {req.servicenowReqNumber || req.servicenowRitmNumber ? (
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                            <SyncRounded sx={{ fontSize: 15, color: '#059669' }} />
                            <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#059669' }}>
                              {req.servicenowReqNumber || req.servicenowRitmNumber}
                            </Typography>
                          </Box>
                        ) : (
                          <Typography sx={{ fontSize: 12, color: '#94a3b8' }}>
                            Syncing…
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <Button
                          size="small"
                          endIcon={<ArrowForwardRounded sx={{ fontSize: 14 }} />}
                          onClick={(e) => {
                            e.stopPropagation()
                            onOpenRequest(req)
                          }}
                          sx={{ textTransform: 'none', fontWeight: 700, fontSize: 12, color: '#0284c7' }}
                        >
                          View Details
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              rowsPerPageOptions={[5, 10, 25]}
              component="div"
              count={filteredRequests.length}
              rowsPerPage={rowsPerPage}
              page={page}
              onPageChange={handleChangePage}
              onRowsPerPageChange={handleChangeRowsPerPage}
              sx={{ borderTop: '1px solid #e2e8f0' }}
            />
          </>
        )}
      </Paper>
    </Box>
  )
}
