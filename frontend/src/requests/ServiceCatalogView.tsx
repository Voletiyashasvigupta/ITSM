import React, { useState } from 'react'
import {
  Box,
  Typography,
  Paper,
  ButtonBase,
  Chip,
  TextField,
  InputAdornment,
} from '@mui/material'
import SearchRounded from '@mui/icons-material/SearchRounded'
import ShoppingCartRounded from '@mui/icons-material/ShoppingCartRounded'
import LaptopMacRounded from '@mui/icons-material/LaptopMacRounded'
import VpnKeyRounded from '@mui/icons-material/VpnKeyRounded'
import AppsRounded from '@mui/icons-material/AppsRounded'
import AccessTimeRounded from '@mui/icons-material/AccessTimeRounded'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import DevicesRounded from '@mui/icons-material/DevicesRounded'
import PhoneAndroidRounded from '@mui/icons-material/PhoneAndroidRounded'
import DesktopWindowsRounded from '@mui/icons-material/DesktopWindowsRounded'
import CloudQueueRounded from '@mui/icons-material/CloudQueueRounded'
import {
  ALL_17_SERVICES,
  type CatalogServiceItem,
} from './catalogData'

export interface ServiceCatalogViewProps {
  onSelectServiceDetail: (service: CatalogServiceItem) => void
  onQuickOrder?: (service: CatalogServiceItem) => void
}

export const ServiceCatalogView: React.FC<ServiceCatalogViewProps> = ({
  onSelectServiceDetail,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All Categories')
  const [searchQuery, setSearchQuery] = useState('')

  const filteredServices = ALL_17_SERVICES.filter((service) => {
    const matchesCategory =
      selectedCategory === 'All Categories' || service.category === selectedCategory
    const q = searchQuery.toLowerCase().trim()
    const matchesSearch =
      !q ||
      service.name.toLowerCase().includes(q) ||
      service.description.toLowerCase().includes(q) ||
      service.category.toLowerCase().includes(q)
    return matchesCategory && matchesSearch
  })

  const getServiceIcon = (iconType: string) => {
    switch (iconType) {
      case 'laptop':
        return <LaptopMacRounded sx={{ fontSize: 22 }} />
      case 'desktop':
        return <DesktopWindowsRounded sx={{ fontSize: 22 }} />
      case 'cloud':
        return <CloudQueueRounded sx={{ fontSize: 22 }} />
      case 'key':
        return <VpnKeyRounded sx={{ fontSize: 22 }} />
      case 'phone':
        return <PhoneAndroidRounded sx={{ fontSize: 22 }} />
      case 'device':
        return <DevicesRounded sx={{ fontSize: 22 }} />
      default:
        return <AppsRounded sx={{ fontSize: 22 }} />
    }
  }

  const getCategoryTheme = (cat: string) => {
    switch (cat) {
      case 'Hardware & Workstation Equipment':
        return { bg: '#f0fdf4', color: '#16a34a', border: '#bbf7d0' }
      case 'Access':
        return { bg: '#f5f3ff', color: '#7c3aed', border: '#ddd6fe' }
      case 'Cloud & Security':
        return { bg: '#eff6ff', color: '#0284c7', border: '#bae6fd' }
      case 'Software & Enterprise Licensing':
        return { bg: '#f0f9ff', color: '#0369a1', border: '#7dd3fc' }
      default:
        return { bg: '#f8fafc', color: '#475569', border: '#e2e8f0' }
    }
  }

  const hardwareCount = ALL_17_SERVICES.filter((s) => s.category === 'Hardware & Workstation Equipment').length
  const accessCount = ALL_17_SERVICES.filter((s) => s.category === 'Access').length
  const cloudCount = ALL_17_SERVICES.filter((s) => s.category === 'Cloud & Security').length
  const softwareCount = ALL_17_SERVICES.filter((s) => s.category === 'Software & Enterprise Licensing').length

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* Header & Search */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', md: 'center' }, flexDirection: { xs: 'column', md: 'row' }, gap: 2 }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 0.5 }}>
            <Typography variant="h5" sx={{ fontWeight: 800, color: '#0f172a' }}>
              IT Service Catalog
            </Typography>
            <Chip
              label={`${ALL_17_SERVICES.length} Enterprise Services`}
              size="small"
              sx={{ bgcolor: '#e0f2fe', color: '#0369a1', fontWeight: 700, fontSize: 11 }}
            />
          </Box>
          <Typography variant="body2" sx={{ color: '#64748b' }}>
            Choose a service to view eligibility, SLAs, and submit a fulfillment request
          </Typography>
        </Box>

        <TextField
          size="small"
          placeholder={`Search all ${ALL_17_SERVICES.length} services...`}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRounded sx={{ color: '#94a3b8', fontSize: 20 }} />
                </InputAdornment>
              ),
            },
          }}
          sx={{
            width: { xs: '100%', md: 320 },
            bgcolor: '#ffffff',
            '& .MuiOutlinedInput-root': {
              borderRadius: 2,
              '& fieldset': { borderColor: '#e2e8f0' },
              '&:hover fieldset': { borderColor: '#cbd5e1' },
            },
          }}
        />
      </Box>

      {/* KPI Cards / Category Fast Filter */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(5, 1fr)' }, gap: 1.5 }}>
        <Paper
          elevation={0}
          component={ButtonBase}
          onClick={() => setSelectedCategory('All Categories')}
          sx={{
            p: 1.75,
            borderRadius: 2,
            bgcolor: selectedCategory === 'All Categories' ? '#0f172a' : '#ffffff',
            color: selectedCategory === 'All Categories' ? '#ffffff' : '#0f172a',
            border: '1px solid',
            borderColor: selectedCategory === 'All Categories' ? '#0f172a' : '#e2e8f0',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            textAlign: 'left',
            transition: 'all 0.15s ease',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ShoppingCartRounded sx={{ fontSize: 18, color: selectedCategory === 'All Categories' ? '#38bdf8' : '#64748b' }} />
            <Typography sx={{ fontWeight: 700, fontSize: 12 }}>All Services</Typography>
          </Box>
          <Chip
            label={ALL_17_SERVICES.length}
            size="small"
            sx={{
              bgcolor: selectedCategory === 'All Categories' ? 'rgba(255,255,255,0.15)' : '#f1f5f9',
              color: selectedCategory === 'All Categories' ? '#ffffff' : '#475569',
              fontWeight: 700,
              fontSize: 10,
              height: 20,
            }}
          />
        </Paper>

        <Paper
          elevation={0}
          component={ButtonBase}
          onClick={() => setSelectedCategory('Hardware & Workstation Equipment')}
          sx={{
            p: 1.75,
            borderRadius: 2,
            bgcolor: selectedCategory === 'Hardware & Workstation Equipment' ? '#166534' : '#ffffff',
            color: selectedCategory === 'Hardware & Workstation Equipment' ? '#ffffff' : '#0f172a',
            border: '1px solid',
            borderColor: selectedCategory === 'Hardware & Workstation Equipment' ? '#166534' : '#e2e8f0',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            textAlign: 'left',
            transition: 'all 0.15s ease',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <LaptopMacRounded sx={{ fontSize: 18, color: selectedCategory === 'Hardware & Workstation Equipment' ? '#bbf7d0' : '#16a34a' }} />
            <Typography sx={{ fontWeight: 700, fontSize: 12 }}>Hardware</Typography>
          </Box>
          <Chip
            label={hardwareCount}
            size="small"
            sx={{
              bgcolor: selectedCategory === 'Hardware & Workstation Equipment' ? 'rgba(255,255,255,0.15)' : '#f0fdf4',
              color: selectedCategory === 'Hardware & Workstation Equipment' ? '#ffffff' : '#16a34a',
              fontWeight: 700,
              fontSize: 10,
              height: 20,
            }}
          />
        </Paper>

        <Paper
          elevation={0}
          component={ButtonBase}
          onClick={() => setSelectedCategory('Access')}
          sx={{
            p: 1.75,
            borderRadius: 2,
            bgcolor: selectedCategory === 'Access' ? '#6b21a8' : '#ffffff',
            color: selectedCategory === 'Access' ? '#ffffff' : '#0f172a',
            border: '1px solid',
            borderColor: selectedCategory === 'Access' ? '#6b21a8' : '#e2e8f0',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            textAlign: 'left',
            transition: 'all 0.15s ease',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <VpnKeyRounded sx={{ fontSize: 18, color: selectedCategory === 'Access' ? '#ddd6fe' : '#7c3aed' }} />
            <Typography sx={{ fontWeight: 700, fontSize: 12 }}>Access</Typography>
          </Box>
          <Chip
            label={accessCount}
            size="small"
            sx={{
              bgcolor: selectedCategory === 'Access' ? 'rgba(255,255,255,0.15)' : '#f5f3ff',
              color: selectedCategory === 'Access' ? '#ffffff' : '#7c3aed',
              fontWeight: 700,
              fontSize: 10,
              height: 20,
            }}
          />
        </Paper>

        <Paper
          elevation={0}
          component={ButtonBase}
          onClick={() => setSelectedCategory('Cloud & Security')}
          sx={{
            p: 1.75,
            borderRadius: 2,
            bgcolor: selectedCategory === 'Cloud & Security' ? '#0369a1' : '#ffffff',
            color: selectedCategory === 'Cloud & Security' ? '#ffffff' : '#0f172a',
            border: '1px solid',
            borderColor: selectedCategory === 'Cloud & Security' ? '#0369a1' : '#e2e8f0',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            textAlign: 'left',
            transition: 'all 0.15s ease',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <CloudQueueRounded sx={{ fontSize: 18, color: selectedCategory === 'Cloud & Security' ? '#bae6fd' : '#0284c7' }} />
            <Typography sx={{ fontWeight: 700, fontSize: 12 }}>Cloud & Security</Typography>
          </Box>
          <Chip
            label={cloudCount}
            size="small"
            sx={{
              bgcolor: selectedCategory === 'Cloud & Security' ? 'rgba(255,255,255,0.15)' : '#eff6ff',
              color: selectedCategory === 'Cloud & Security' ? '#ffffff' : '#0284c7',
              fontWeight: 700,
              fontSize: 10,
              height: 20,
            }}
          />
        </Paper>

        <Paper
          elevation={0}
          component={ButtonBase}
          onClick={() => setSelectedCategory('Software & Enterprise Licensing')}
          sx={{
            p: 1.75,
            borderRadius: 2,
            bgcolor: selectedCategory === 'Software & Enterprise Licensing' ? '#0f766e' : '#ffffff',
            color: selectedCategory === 'Software & Enterprise Licensing' ? '#ffffff' : '#0f172a',
            border: '1px solid',
            borderColor: selectedCategory === 'Software & Enterprise Licensing' ? '#0f766e' : '#e2e8f0',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            textAlign: 'left',
            transition: 'all 0.15s ease',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <AppsRounded sx={{ fontSize: 18, color: selectedCategory === 'Software & Enterprise Licensing' ? '#99f6e4' : '#0f766e' }} />
            <Typography sx={{ fontWeight: 700, fontSize: 12 }}>Software</Typography>
          </Box>
          <Chip
            label={softwareCount}
            size="small"
            sx={{
              bgcolor: selectedCategory === 'Software & Enterprise Licensing' ? 'rgba(255,255,255,0.15)' : '#f0fdfa',
              color: selectedCategory === 'Software & Enterprise Licensing' ? '#ffffff' : '#0f766e',
              fontWeight: 700,
              fontSize: 10,
              height: 20,
            }}
          />
        </Paper>
      </Box>

      {/* Services Grid */}
      <Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 700, color: '#475569' }}>
            Showing {filteredServices.length} {filteredServices.length === 1 ? 'service' : 'services'}
          </Typography>
        </Box>

        {filteredServices.length === 0 ? (
          <Paper elevation={0} sx={{ p: 6, textAlign: 'center', borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #e2e8f0' }}>
            <SearchRounded sx={{ fontSize: 48, color: '#cbd5e1', mb: 1 }} />
            <Typography variant="h6" sx={{ fontWeight: 700, color: '#334155', mb: 0.5 }}>
              No catalog services found
            </Typography>
            <Typography variant="body2" sx={{ color: '#64748b', mb: 2 }}>
              Try searching with different keywords or switch the category filter.
            </Typography>
            <Chip
              label="Reset Search Filters"
              clickable
              onClick={() => { setSearchQuery(''); setSelectedCategory('All Categories'); }}
              sx={{ fontWeight: 700 }}
            />
          </Paper>
        ) : (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)' }, gap: 2.5 }}>
            {filteredServices.map((service) => {
              const theme = getCategoryTheme(service.category)
              return (
                <Paper
                  key={service.id}
                  elevation={0}
                  component={ButtonBase}
                  onClick={() => onSelectServiceDetail(service)}
                  sx={{
                    p: 3,
                    borderRadius: 2.5,
                    bgcolor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    textAlign: 'left',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    '&:hover': {
                      borderColor: '#0284c7',
                      boxShadow: '0 8px 24px rgba(2, 132, 199, 0.1)',
                      transform: 'translateY(-3px)',
                    },
                  }}
                >
                  <Box sx={{ width: '100%' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                      <Box
                        sx={{
                          width: 42,
                          height: 42,
                          borderRadius: 2,
                          bgcolor: theme.bg,
                          color: theme.color,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {getServiceIcon(service.iconType)}
                      </Box>
                      <Chip
                        icon={<AccessTimeRounded sx={{ fontSize: '13px !important' }} />}
                        label={service.sla}
                        size="small"
                        sx={{
                          fontWeight: 700,
                          fontSize: 10,
                          bgcolor: '#f1f5f9',
                          color: '#475569',
                          height: 22,
                        }}
                      />
                    </Box>

                    <Chip
                      label={service.category}
                      size="small"
                      sx={{
                        fontSize: 10,
                        fontWeight: 700,
                        bgcolor: theme.bg,
                        color: theme.color,
                        border: `1px solid ${theme.border}`,
                        mb: 1,
                        height: 20,
                      }}
                    />

                    <Typography sx={{ fontWeight: 800, fontSize: 16, color: '#0f172a', mb: 1, lineHeight: 1.3 }}>
                      {service.name}
                    </Typography>

                    <Typography
                      sx={{
                        fontSize: 13,
                        color: '#64748b',
                        lineHeight: 1.5,
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        mb: 2,
                      }}
                    >
                      {service.description}
                    </Typography>
                  </Box>

                  <Box
                    sx={{
                      width: '100%',
                      pt: 2,
                      borderTop: '1px solid #f1f5f9',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#0284c7' }}>
                      View Details & Order
                    </Typography>
                    <ArrowForwardRounded sx={{ fontSize: 16, color: '#0284c7' }} />
                  </Box>
                </Paper>
              )
            })}
          </Box>
        )}
      </Box>
    </Box>
  )
}
