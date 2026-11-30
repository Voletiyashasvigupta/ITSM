import React from 'react'
import {
  Box,
  Typography,
  Paper,
  Button,
  Chip,
  Divider,
} from '@mui/material'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import AccessTimeRounded from '@mui/icons-material/AccessTimeRounded'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import VerifiedUserRounded from '@mui/icons-material/VerifiedUserRounded'
import MonetizationOnOutlined from '@mui/icons-material/MonetizationOnOutlined'
import LaptopMacRounded from '@mui/icons-material/LaptopMacRounded'
import VpnKeyRounded from '@mui/icons-material/VpnKeyRounded'
import AppsRounded from '@mui/icons-material/AppsRounded'
import ShoppingCartRounded from '@mui/icons-material/ShoppingCartRounded'
import AssignmentTurnedInRounded from '@mui/icons-material/AssignmentTurnedInRounded'
import CloudQueueRounded from '@mui/icons-material/CloudQueueRounded'
import type { CatalogServiceItem } from './catalogData'

export interface ServiceDetailViewProps {
  service: CatalogServiceItem
  onBack: () => void
  onProceedToRaise: (service: CatalogServiceItem) => void
}

export const ServiceDetailView: React.FC<ServiceDetailViewProps> = ({
  service,
  onBack,
  onProceedToRaise,
}) => {
  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'Hardware & Workstation Equipment':
        return <LaptopMacRounded sx={{ fontSize: 28, color: '#16a34a' }} />
      case 'Access':
        return <VpnKeyRounded sx={{ fontSize: 28, color: '#7c3aed' }} />
      case 'Cloud & Security':
        return <CloudQueueRounded sx={{ fontSize: 28, color: '#0284c7' }} />
      case 'Software & Enterprise Licensing':
        return <AppsRounded sx={{ fontSize: 28, color: '#0369a1' }} />
      default:
        return <ShoppingCartRounded sx={{ fontSize: 28, color: '#475569' }} />
    }
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* Breadcrumb & Navigation */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Button
          size="small"
          startIcon={<ArrowBackRounded />}
          onClick={onBack}
          sx={{ textTransform: 'none', fontWeight: 600, color: '#64748b' }}
        >
          Back to Service Catalog
        </Button>
        <Typography sx={{ color: '#cbd5e1' }}>/</Typography>
        <Typography sx={{ fontSize: 13, color: '#94a3b8' }}>{service.category}</Typography>
        <Typography sx={{ color: '#cbd5e1' }}>/</Typography>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{service.name}</Typography>
      </Box>

      {/* Main Header Card */}
      <Paper
        elevation={0}
        sx={{
          p: { xs: 3, md: 4 },
          borderRadius: 3,
          bgcolor: '#ffffff',
          border: '1px solid #e2e8f0',
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', md: 'center' },
          gap: 3,
        }}
      >
        <Box sx={{ display: 'flex', gap: 2.5, alignItems: 'flex-start' }}>
          <Box
            sx={{
              width: 56,
              height: 56,
              borderRadius: 2.5,
              bgcolor: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {getCategoryIcon(service.category)}
          </Box>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 1 }}>
              <Chip
                label={service.category}
                size="small"
                sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#f1f5f9', color: '#334155' }}
              />
              <Chip
                icon={<AccessTimeRounded sx={{ fontSize: '13px !important' }} />}
                label={`SLA: ${service.sla}`}
                size="small"
                sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#ecfdf5', color: '#059669' }}
              />
              {service.estimatedCost && (
                <Chip
                  icon={<MonetizationOnOutlined sx={{ fontSize: '13px !important' }} />}
                  label={service.estimatedCost}
                  size="small"
                  sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#eff6ff', color: '#0284c7' }}
                />
              )}
            </Box>
            <Typography variant="h4" sx={{ fontWeight: 800, color: '#0f172a', mb: 1 }}>
              {service.name}
            </Typography>
            <Typography sx={{ color: '#64748b', fontSize: 15, maxWidth: 700, lineHeight: 1.6 }}>
              {service.description}
            </Typography>
          </Box>
        </Box>

        <Box sx={{ flexShrink: 0, width: { xs: '100%', md: 'auto' } }}>
          <Button
            variant="contained"
            size="large"
            fullWidth
            onClick={() => onProceedToRaise(service)}
            sx={{
              bgcolor: '#0284c7',
              '&:hover': { bgcolor: '#0369a1' },
              textTransform: 'none',
              fontWeight: 800,
              fontSize: 15,
              borderRadius: 2,
              px: 4,
              py: 1.5,
              boxShadow: '0 4px 14px rgba(2, 132, 199, 0.25)',
            }}
          >
            Raise a Request
          </Button>
        </Box>
      </Paper>

      {/* Details Grid */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' }, gap: 3 }}>
        {/* Left Column: Comprehensive Details */}
        <Paper elevation={0} sx={{ p: 3.5, borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 1.5 }}>
              Service Overview & Specifications
            </Typography>
            <Typography sx={{ color: '#334155', fontSize: 14, lineHeight: 1.8 }}>
              {service.longDescription}
            </Typography>
          </Box>

          <Divider />

          <Box>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
              <VerifiedUserRounded sx={{ fontSize: 20, color: '#0284c7' }} /> Eligibility & Prerequisites
            </Typography>
            <Typography sx={{ color: '#475569', fontSize: 14, lineHeight: 1.7, mb: 1.5 }}>
              {service.eligibility}
            </Typography>
            <Box sx={{ p: 2, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0' }}>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#475569', mb: 1 }}>
                Required Before Submission:
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <CheckCircleRounded sx={{ fontSize: 16, color: '#16a34a' }} />
                  <Typography sx={{ fontSize: 13, color: '#334155' }}>
                    Active employee profile in Northstar corporate portal
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <CheckCircleRounded sx={{ fontSize: 16, color: '#16a34a' }} />
                  <Typography sx={{ fontSize: 13, color: '#334155' }}>
                    Designated manager assigned for operational review
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <CheckCircleRounded sx={{ fontSize: 16, color: '#16a34a' }} />
                  <Typography sx={{ fontSize: 13, color: '#334155' }}>
                    Valid business justification aligned with project scope
                  </Typography>
                </Box>
              </Box>
            </Box>
          </Box>

          <Divider />

          <Box>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 1.5 }}>
              Dynamic Request Form Preview
            </Typography>
            <Typography sx={{ color: '#64748b', fontSize: 13, mb: 2 }}>
              When raising this request, you will provide answers to the following specific configuration fields:
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {service.fields.map((field) => (
                <Box
                  key={field.name}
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
                  <Box>
                    <Typography sx={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>
                      {field.label} {field.required && <span style={{ color: '#ef4444' }}>*</span>}
                    </Typography>
                    {field.placeholder && (
                      <Typography sx={{ fontSize: 11, color: '#94a3b8' }}>
                        e.g. {field.placeholder}
                      </Typography>
                    )}
                  </Box>
                  <Chip
                    label={field.type.toUpperCase()}
                    size="small"
                    sx={{ fontSize: 10, fontWeight: 700, bgcolor: '#e2e8f0', color: '#475569' }}
                  />
                </Box>
              ))}
            </Box>
          </Box>
        </Paper>

        {/* Right Column: SLA & Workflow Info */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Paper elevation={0} sx={{ p: 3, borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #e2e8f0' }}>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
              <AccessTimeRounded sx={{ color: '#059669' }} /> SLA Commitments
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                  Standard Turnaround
                </Typography>
                <Typography sx={{ fontSize: 20, fontWeight: 800, color: '#0f172a' }}>
                  {service.sla}
                </Typography>
              </Box>
              <Divider />
              <Box>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                  Fulfillment Channel
                </Typography>
                <Typography sx={{ fontSize: 14, fontWeight: 600, color: '#334155' }}>
                  Automated Provisioning & IT Service Desk
                </Typography>
              </Box>
              <Divider />
              <Box>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                  ServiceNow Alignment
                </Typography>
                <Typography sx={{ fontSize: 13, color: '#334155' }}>
                  Creates synchronized REQ and RITM in connected ServiceNow instance.
                </Typography>
              </Box>
            </Box>
          </Paper>

          <Paper elevation={0} sx={{ p: 3, borderRadius: 2.5, bgcolor: '#f0f9ff', border: '1px solid #bae6fd' }}>
            <Typography sx={{ fontWeight: 800, fontSize: 15, color: '#0369a1', mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
              <AssignmentTurnedInRounded sx={{ fontSize: 18 }} /> Ready to Order?
            </Typography>
            <Typography sx={{ fontSize: 13, color: '#0c4a6e', lineHeight: 1.5, mb: 2 }}>
              Click below to complete the customized request form. Your manager will be automatically notified for sign-off.
            </Typography>
            <Button
              variant="contained"
              fullWidth
              onClick={() => onProceedToRaise(service)}
              sx={{
                bgcolor: '#0284c7',
                '&:hover': { bgcolor: '#0369a1' },
                textTransform: 'none',
                fontWeight: 700,
                borderRadius: 1.5,
              }}
            >
              Proceed to Request Form
            </Button>
          </Paper>
        </Box>
      </Box>
    </Box>
  )
}
