import React from 'react'
import {
  Box,
  Typography,
  Paper,
  Button,
  ButtonBase,
  Chip,
} from '@mui/material'
import ShoppingCartRounded from '@mui/icons-material/ShoppingCartRounded'
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded'
import TaskAltRounded from '@mui/icons-material/TaskAltRounded'
import SupportAgentRounded from '@mui/icons-material/SupportAgentRounded'
import LaptopMacRounded from '@mui/icons-material/LaptopMacRounded'
import VpnKeyRounded from '@mui/icons-material/VpnKeyRounded'
import AppsRounded from '@mui/icons-material/AppsRounded'
import CloudQueueRounded from '@mui/icons-material/CloudQueueRounded'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import HourglassEmptyRounded from '@mui/icons-material/HourglassEmptyRounded'
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded'
import type { PortalUser } from '../auth/AuthContext'
import { ALL_17_SERVICES, type CatalogServiceItem } from './catalogData'

export interface EmployeeDashboardProps {
  user: PortalUser
  requests: any[]
  approvalsCount: number
  onNavigate: (page: string) => void
  onSelectService: (service: CatalogServiceItem) => void
  onOpenRequest: (request: any) => void
}

export const EmployeeDashboard: React.FC<EmployeeDashboardProps> = ({
  user,
  requests,
  approvalsCount: _approvalsCount,
  onNavigate,
  onSelectService,
  onOpenRequest,
}) => {
  const pendingRequests = requests.filter((r) => {
    const s = r.status?.toUpperCase() || ''
    return s.includes('PENDING') || s.includes('APPROVAL') || s === 'SUBMITTED' || s === 'UNDER_REVIEW'
  })
  const inProgressRequests = requests.filter((r) => {
    const s = r.status?.toUpperCase() || ''
    return s === 'IN_PROGRESS' || s === 'FULFILLMENT' || s === 'APPROVED' || s === 'IN_REVIEW'
  })
  const completedRequests = requests.filter((r) => {
    const s = r.status?.toUpperCase() || ''
    return ['COMPLETED', 'RESOLVED', 'CLOSED'].includes(s)
  })

  const quickLaunchServices = ALL_17_SERVICES.slice(0, 4)

  const hardwareCount = ALL_17_SERVICES.filter((s) => s.category === 'Hardware & Workstation Equipment').length
  const accessCount = ALL_17_SERVICES.filter((s) => s.category === 'Access').length
  const cloudCount = ALL_17_SERVICES.filter((s) => s.category === 'Cloud & Security').length
  const softwareCount = ALL_17_SERVICES.filter((s) => s.category === 'Software & Enterprise Licensing').length

  const getStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case 'COMPLETED':
      case 'RESOLVED':
        return 'success'
      case 'PENDING_APPROVAL':
      case 'UNDER_REVIEW':
        return 'warning'
      case 'FULFILLMENT':
      case 'IN_PROGRESS':
        return 'info'
      case 'REJECTED':
      case 'CANCELLED':
        return 'error'
      default:
        return 'default'
    }
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* Welcome Banner */}
      <Paper
        elevation={0}
        sx={{
          background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
          color: '#ffffff',
          p: { xs: 3, md: 4 },
          borderRadius: 3,
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          border: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <Box sx={{ position: 'relative', zIndex: 1, maxWidth: 640 }}>
          <Chip
            label="EMPLOYEE SERVICE PORTAL"
            size="small"
            sx={{
              bgcolor: 'rgba(56, 189, 248, 0.15)',
              color: '#38bdf8',
              fontWeight: 700,
              fontSize: 11,
              letterSpacing: 0.5,
              mb: 1.5,
            }}
          />
          <Typography variant="h4" sx={{ fontWeight: 800, mb: 1, letterSpacing: -0.5 }}>
            Welcome back, {user.fullName.split(' ')[0]}
          </Typography>
          <Typography sx={{ color: '#94a3b8', fontSize: 15, mb: 3, lineHeight: 1.6 }}>
            Submit hardware, access permissions, and enterprise software requests through our centralized IT service hub.
          </Typography>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            <Button
              variant="contained"
              startIcon={<ShoppingCartRounded />}
              onClick={() => onNavigate('Service catalog')}
              sx={{
                bgcolor: '#0284c7',
                '&:hover': { bgcolor: '#0369a1' },
                textTransform: 'none',
                fontWeight: 700,
                borderRadius: 2,
                px: 2.5,
                py: 1,
              }}
            >
              Browse {ALL_17_SERVICES.length} Services
            </Button>
            <Button
              variant="outlined"
              startIcon={<ReceiptLongRounded />}
              onClick={() => onNavigate('Requests')}
              sx={{
                borderColor: 'rgba(255, 255, 255, 0.25)',
                color: '#ffffff',
                '&:hover': { borderColor: '#ffffff', bgcolor: 'rgba(255, 255, 255, 0.05)' },
                textTransform: 'none',
                fontWeight: 600,
                borderRadius: 2,
                px: 2.5,
                py: 1,
              }}
            >
              My Requests ({requests.length})
            </Button>
          </Box>
        </Box>

        <Box
          sx={{
            display: { xs: 'none', md: 'flex' },
            flexDirection: 'column',
            alignItems: 'center',
            p: 2.5,
            borderRadius: 2.5,
            bgcolor: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            minWidth: 180,
          }}
        >
          <SupportAgentRounded sx={{ fontSize: 40, color: '#38bdf8', mb: 1 }} />
          <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', letterSpacing: 0.5 }}>
            DEPARTMENT
          </Typography>
          <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#ffffff', textAlign: 'center' }}>
            {user.department?.replaceAll('_', ' ') || 'Core Team'}
          </Typography>
          <Typography sx={{ fontSize: 11, color: '#64748b', mt: 0.5 }}>
            {user.employeeId || 'Active Employee'}
          </Typography>
        </Box>
      </Paper>

      {/* Metrics Row */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
        <Paper
          elevation={0}
          sx={{
            p: 2.5,
            borderRadius: 2.5,
            bgcolor: '#ffffff',
            border: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: 2,
              bgcolor: '#eff6ff',
              color: '#0284c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ReceiptLongRounded sx={{ fontSize: 24 }} />
          </Box>
          <Box>
            <Typography sx={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>
              My Total Requests
            </Typography>
            <Typography sx={{ fontSize: 24, fontWeight: 800, color: '#0f172a' }}>
              {requests.length}
            </Typography>
          </Box>
        </Paper>

        <Paper
          elevation={0}
          sx={{
            p: 2.5,
            borderRadius: 2.5,
            bgcolor: '#ffffff',
            border: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: 2,
              bgcolor: '#fffbeb',
              color: '#d97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <HourglassEmptyRounded sx={{ fontSize: 24 }} />
          </Box>
          <Box>
            <Typography sx={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>
              Pending Requests
            </Typography>
            <Typography sx={{ fontSize: 24, fontWeight: 800, color: '#0f172a' }}>
              {pendingRequests.length}
            </Typography>
          </Box>
        </Paper>

        <Paper
          elevation={0}
          sx={{
            p: 2.5,
            borderRadius: 2.5,
            bgcolor: '#ffffff',
            border: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: 2,
              bgcolor: '#f0fdf4',
              color: '#16a34a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <TaskAltRounded sx={{ fontSize: 24 }} />
          </Box>
          <Box>
            <Typography sx={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>
              In-Progress Requests
            </Typography>
            <Typography sx={{ fontSize: 24, fontWeight: 800, color: '#0f172a' }}>
              {inProgressRequests.length}
            </Typography>
          </Box>
        </Paper>

        <Paper
          elevation={0}
          sx={{
            p: 2.5,
            borderRadius: 2.5,
            bgcolor: '#ffffff',
            border: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: 2,
              bgcolor: '#ecfdf5',
              color: '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CheckCircleOutlineRounded sx={{ fontSize: 24 }} />
          </Box>
          <Box>
            <Typography sx={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>
              Completed / Closed
            </Typography>
            <Typography sx={{ fontSize: 24, fontWeight: 800, color: '#0f172a' }}>
              {completedRequests.length}
            </Typography>
          </Box>
        </Paper>
      </Box>

      {/* Available Services Quick Browse */}
      <Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a' }}>
              Available Service Categories
            </Typography>
            <Typography variant="body2" sx={{ color: '#64748b' }}>
              Select a category to view eligible hardware, access rights, cloud services, and enterprise software
            </Typography>
          </Box>
          <Button
            endIcon={<ArrowForwardRounded />}
            onClick={() => onNavigate('Service catalog')}
            sx={{ textTransform: 'none', fontWeight: 700, color: '#0284c7' }}
          >
            Browse Service Catalog
          </Button>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
          <Paper
            elevation={0}
            component={ButtonBase}
            onClick={() => onNavigate('Service catalog')}
            sx={{
              p: 2.5,
              borderRadius: 2.5,
              bgcolor: '#ffffff',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              width: '100%',
              textAlign: 'left',
              transition: 'all 0.2s ease',
              '&:hover': {
                borderColor: '#16a34a',
                boxShadow: '0 8px 24px rgba(22, 163, 74, 0.08)',
                transform: 'translateY(-2px)',
              },
            }}
          >
            <Box
              sx={{
                width: 44,
                height: 44,
                borderRadius: 2,
                bgcolor: '#f0fdf4',
                color: '#16a34a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                mb: 2,
              }}
            >
              <LaptopMacRounded sx={{ fontSize: 24 }} />
            </Box>
            <Typography sx={{ fontWeight: 800, fontSize: 15, color: '#0f172a', mb: 0.5 }}>
              Hardware & Workstation
            </Typography>
            <Typography sx={{ color: '#64748b', fontSize: 12, mb: 2, lineHeight: 1.5, flex: 1 }}>
              Laptops, developer workstations, dual monitors, new hire kits, and peripheral accessories.
            </Typography>
            <Chip label={`${hardwareCount} Services Available`} size="small" sx={{ fontWeight: 600, fontSize: 11, bgcolor: '#f0fdf4', color: '#16a34a' }} />
          </Paper>

          <Paper
            elevation={0}
            component={ButtonBase}
            onClick={() => onNavigate('Service catalog')}
            sx={{
              p: 2.5,
              borderRadius: 2.5,
              bgcolor: '#ffffff',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              width: '100%',
              textAlign: 'left',
              transition: 'all 0.2s ease',
              '&:hover': {
                borderColor: '#7c3aed',
                boxShadow: '0 8px 24px rgba(124, 58, 237, 0.08)',
                transform: 'translateY(-2px)',
              },
            }}
          >
            <Box
              sx={{
                width: 44,
                height: 44,
                borderRadius: 2,
                bgcolor: '#f5f3ff',
                color: '#7c3aed',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                mb: 2,
              }}
            >
              <VpnKeyRounded sx={{ fontSize: 24 }} />
            </Box>
            <Typography sx={{ fontWeight: 800, fontSize: 15, color: '#0f172a', mb: 0.5 }}>
              Access
            </Typography>
            <Typography sx={{ color: '#64748b', fontSize: 12, mb: 2, lineHeight: 1.5, flex: 1 }}>
              Zero-trust VPN, database permissions, role delegation, shared email aliases, and password resets.
            </Typography>
            <Chip label={`${accessCount} Services Available`} size="small" sx={{ fontWeight: 600, fontSize: 11, bgcolor: '#f5f3ff', color: '#7c3aed' }} />
          </Paper>

          <Paper
            elevation={0}
            component={ButtonBase}
            onClick={() => onNavigate('Service catalog')}
            sx={{
              p: 2.5,
              borderRadius: 2.5,
              bgcolor: '#ffffff',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              width: '100%',
              textAlign: 'left',
              transition: 'all 0.2s ease',
              '&:hover': {
                borderColor: '#0284c7',
                boxShadow: '0 8px 24px rgba(2, 132, 199, 0.08)',
                transform: 'translateY(-2px)',
              },
            }}
          >
            <Box
              sx={{
                width: 44,
                height: 44,
                borderRadius: 2,
                bgcolor: '#eff6ff',
                color: '#0284c7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                mb: 2,
              }}
            >
              <CloudQueueRounded sx={{ fontSize: 24 }} />
            </Box>
            <Typography sx={{ fontWeight: 800, fontSize: 15, color: '#0f172a', mb: 0.5 }}>
              Cloud & Security
            </Typography>
            <Typography sx={{ color: '#64748b', fontSize: 12, mb: 2, lineHeight: 1.5, flex: 1 }}>
              AWS/GCP IAM credentials, cloud infrastructure privileges, and security token grants.
            </Typography>
            <Chip label={`${cloudCount} Services Available`} size="small" sx={{ fontWeight: 600, fontSize: 11, bgcolor: '#eff6ff', color: '#0284c7' }} />
          </Paper>

          <Paper
            elevation={0}
            component={ButtonBase}
            onClick={() => onNavigate('Service catalog')}
            sx={{
              p: 2.5,
              borderRadius: 2.5,
              bgcolor: '#ffffff',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              width: '100%',
              textAlign: 'left',
              transition: 'all 0.2s ease',
              '&:hover': {
                borderColor: '#0ea5e9',
                boxShadow: '0 8px 24px rgba(14, 165, 233, 0.08)',
                transform: 'translateY(-2px)',
              },
            }}
          >
            <Box
              sx={{
                width: 44,
                height: 44,
                borderRadius: 2,
                bgcolor: '#f0f9ff',
                color: '#0284c7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                mb: 2,
              }}
            >
              <AppsRounded sx={{ fontSize: 24 }} />
            </Box>
            <Typography sx={{ fontWeight: 800, fontSize: 15, color: '#0f172a', mb: 0.5 }}>
              Software & Licensing
            </Typography>
            <Typography sx={{ color: '#64748b', fontSize: 12, mb: 2, lineHeight: 1.5, flex: 1 }}>
              IntelliJ Ultimate, Figma, Tableau licenses, automated application pushes, and Adobe Acrobat.
            </Typography>
            <Chip label={`${softwareCount} Services Available`} size="small" sx={{ fontWeight: 600, fontSize: 11, bgcolor: '#f0f9ff', color: '#0284c7' }} />
          </Paper>
        </Box>
      </Box>

      {/* Popular Services Quick Launch */}
      <Box>
        <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 2 }}>
          Frequently Requested Services
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
          {quickLaunchServices.map((service) => (
            <Paper
              key={service.id}
              elevation={0}
              sx={{
                p: 2.5,
                borderRadius: 2.5,
                bgcolor: '#ffffff',
                border: '1px solid #e2e8f0',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                transition: 'all 0.2s ease',
                '&:hover': {
                  borderColor: '#cbd5e1',
                  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)',
                },
              }}
            >
              <Box>
                <Chip
                  label={service.sla}
                  size="small"
                  sx={{
                    fontSize: 10,
                    fontWeight: 700,
                    bgcolor: '#f1f5f9',
                    color: '#475569',
                    mb: 1.5,
                  }}
                />
                <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#0f172a', mb: 0.5 }}>
                  {service.name}
                </Typography>
                <Typography
                  sx={{
                    fontSize: 12,
                    color: '#64748b',
                    lineHeight: 1.4,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    mb: 2,
                  }}
                >
                  {service.description}
                </Typography>
              </Box>
              <Button
                size="small"
                variant="outlined"
                onClick={() => onSelectService(service)}
                sx={{
                  textTransform: 'none',
                  fontWeight: 700,
                  fontSize: 12,
                  borderRadius: 1.5,
                  color: '#0284c7',
                  borderColor: '#bae6fd',
                  '&:hover': { borderColor: '#0284c7', bgcolor: '#f0f9ff' },
                }}
              >
                View & Order
              </Button>
            </Paper>
          ))}
        </Box>
      </Box>

      {/* Recent Requests Section */}
      <Paper elevation={0} sx={{ p: 3, borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #e2e8f0' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a' }}>
              Your Recent Requests
            </Typography>
            <Typography variant="body2" sx={{ color: '#64748b' }}>
              Track the progress and approvals of requests submitted from your account
            </Typography>
          </Box>
          <Button
            endIcon={<ArrowForwardRounded />}
            onClick={() => onNavigate('Requests')}
            sx={{ textTransform: 'none', fontWeight: 700, color: '#0284c7' }}
          >
            All Requests
          </Button>
        </Box>

        {requests.length === 0 ? (
          <Box sx={{ py: 4, textAlign: 'center' }}>
            <ReceiptLongRounded sx={{ fontSize: 44, color: '#cbd5e1', mb: 1 }} />
            <Typography sx={{ fontWeight: 700, color: '#475569', mb: 0.5 }}>
              No requests submitted yet
            </Typography>
            <Typography sx={{ fontSize: 13, color: '#94a3b8', mb: 2 }}>
              Explore the catalog to request hardware, software licenses, or cloud access.
            </Typography>
            <Button
              variant="contained"
              onClick={() => onNavigate('Service catalog')}
              sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#0284c7' }}
            >
              Browse Service Catalog
            </Button>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {requests.slice(0, 4).map((req) => (
              <Box
                key={req.id}
                onClick={() => onOpenRequest(req)}
                sx={{
                  p: 2,
                  borderRadius: 2,
                  border: '1px solid #f1f5f9',
                  bgcolor: '#f8fafc',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  '&:hover': {
                    bgcolor: '#f1f5f9',
                    borderColor: '#cbd5e1',
                  },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Box
                    sx={{
                      width: 36,
                      height: 36,
                      borderRadius: 1.5,
                      bgcolor: '#e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#475569',
                    }}
                  >
                    <ReceiptLongRounded sx={{ fontSize: 20 }} />
                  </Box>
                  <Box>
                    <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>
                      {req.serviceName || req.title || 'Service Request'}
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: '#64748b' }}>
                      {req.requestNumber || req.id} · Submitted {req.createdAt || req.date || 'Recent'}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Chip
                    label={req.status}
                    size="small"
                    color={getStatusColor(req.status)}
                    sx={{ fontWeight: 700, fontSize: 11 }}
                  />
                  <ArrowForwardRounded sx={{ fontSize: 18, color: '#94a3b8' }} />
                </Box>
              </Box>
            ))}
          </Box>
        )}
      </Paper>
    </Box>
  )
}
