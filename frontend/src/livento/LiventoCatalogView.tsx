import React, { useState } from 'react'
import {
  LiventoKpiGrid,
  type LiventoKpiItem,
} from './LiventoKpiGrid'
import ShoppingCartRounded from '@mui/icons-material/ShoppingCartRounded'
import LaptopMacRounded from '@mui/icons-material/LaptopMacRounded'
import ManageAccountsRounded from '@mui/icons-material/ManageAccountsRounded'
import SearchRounded from '@mui/icons-material/SearchRounded'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import StarRounded from '@mui/icons-material/StarRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { Dialog, DialogContent, DialogTitle, CircularProgress } from '@mui/material'
import { useAuth } from '../auth/AuthContext'

export interface CatalogItem {
  id?: string
  name: string
  description: string
  category?: string
  icon?: string
}

export interface LiventoCatalogViewProps {
  catalogItems: CatalogItem[]
  onSelectService?: (serviceName: string) => void
  onSubmitRequest?: (payload: any) => Promise<boolean> | void
}

export const LiventoCatalogView: React.FC<LiventoCatalogViewProps> = ({
  catalogItems,
  onSelectService,
  onSubmitRequest,
}) => {
  const { user } = useAuth()
  const isManagerAdmin = user?.role === 'MANAGER_ADMIN'
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [openModal, setOpenModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [selectedService, setSelectedService] = useState<CatalogItem | null>(null)

  const defaultRequesterLabel = user ? `${user.fullName} (@${user.username})` : ''

  // Form state
  const [form, setForm] = useState({
    service_name: '',
    short_description: '',
    justification: '',
    requested_for: defaultRequesterLabel,
    urgency: '3 - Low',
    department: 'Engineering',
    delivery_location: 'San Francisco HQ - Tech Hub Floor 4',
    special_instructions: '',
  })

  // 4 KPI cards matching Livento
  const kpiItems: LiventoKpiItem[] = [
    {
      icon: <ShoppingCartRounded sx={{ fontSize: 18 }} />,
      iconColor: 'blue',
      label: 'Catalog Services',
      value: catalogItems.length > 0 ? catalogItems.length : '18',
      trend: '+4 New ↗',
      trendDirection: 'up',
      onClick: () => setFilter('All'),
    },
    {
      icon: <LaptopMacRounded sx={{ fontSize: 18 }} />,
      iconColor: 'amber',
      label: 'Most Requested',
      value: 'MacBook Pro M3',
      trend: '42 Orders ↗',
      trendDirection: 'up',
      onClick: () => setFilter('Hardware'),
    },
    {
      icon: <ManageAccountsRounded sx={{ fontSize: 18 }} />,
      iconColor: 'purple',
      label: 'Avg SLA Delivery',
      value: '2.4h',
      trend: '-15% Faster ↘',
      trendDirection: 'down',
      onClick: () => setFilter('Hardware'),
    },
    {
      icon: <CheckCircleRounded sx={{ fontSize: 18 }} />,
      iconColor: 'emerald',
      label: 'ServiceNow Sync',
      value: '100%',
      trend: 'Live sc_cat_item ↗',
      trendDirection: 'up',
      onClick: () => setFilter('Access & Security'),
    },
  ]

  const defaultItems: CatalogItem[] = [
    {
      name: 'Developer Workstation & Laptop',
      description: 'Request high-performance MacBook Pro M3 or ThinkPad P1 workstation with pre-loaded IDEs.',
      category: 'Hardware',
    },
    {
      name: 'Cloud & Database Access Grant',
      description: 'Request IAM credentials for AWS, Google Cloud, and MySQL read-replica instances.',
      category: 'Access & Security',
    },
    {
      name: 'Enterprise Software License',
      description: 'License provisioning for Tableau, IntelliJ Ultimate, Figma, and Slack Enterprise Grid.',
      category: 'Software',
    },
    {
      name: 'VPN & Remote Access Gateway',
      description: 'Zero-trust network access (ZTNA) and hardware security token enrollment.',
      category: 'Access & Security',
    },
    {
      name: 'Asset purchase',
      description: 'Procure hardware assets, computer equipment, monitors, or specialized peripherals.',
      category: 'Hardware',
    },
    {
      name: 'Database access',
      description: 'Request read or write database permissions for production or staging schemas.',
      category: 'Access & Security',
    },
    {
      name: 'New employee equipment bundle',
      description: 'Complete onboarding package: laptop, docking station, dual monitors, and badge.',
      category: 'Hardware',
    },
    {
      name: 'Software installation',
      description: 'Request deployment of standard enterprise software packages to managed devices.',
      category: 'Software',
    },
  ]

  const itemsToDisplay = catalogItems.length > 0 ? catalogItems : defaultItems

  const filteredItems = itemsToDisplay.filter((item) => {
    const text = `${item.name} ${item.description} ${item.category || ''}`.toLowerCase()
    if (search && !text.includes(search.toLowerCase())) return false
    if (filter === 'All') return true
    if (filter === item.category) return true
    return true
  })

  const handleOpenRequest = (service: CatalogItem) => {
    setSelectedService(service)
    setForm({
      service_name: service.name,
      short_description: `Order: ${service.name}`,
      justification: `Standard business hardware & access provisioning for ${service.name}`,
      requested_for: defaultRequesterLabel,
      urgency: '3 - Low',
      department: 'Engineering',
      delivery_location: 'San Francisco HQ - Tech Hub Floor 4',
      special_instructions: 'Standard developer profile configuration requested.',
    })
    setOpenModal(true)
    if (onSelectService) onSelectService(service.name)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.justification.trim()) {
      setErrorMsg('Business justification is required')
      return
    }
    setSubmitting(true)
    setErrorMsg('')
    try {
      if (onSubmitRequest) {
        const reqPayload: Record<string, any> = {
          short_description: form.service_name,
          description: `${form.justification}\n\nDelivery Location: ${form.delivery_location}\nSpecial Instructions: ${form.special_instructions}`,
          special_instructions: form.special_instructions,
          delivery_address: form.delivery_location,
          urgency: form.urgency.slice(0, 1),
          correlation_id: 'REQ-' + Date.now(),
        }
        if (selectedService?.id && /^[0-9a-fA-F]{32}$/.test(selectedService.id)) {
          reqPayload.cat_item = selectedService.id
        }
        if (isManagerAdmin && form.requested_for && form.requested_for !== defaultRequesterLabel) {
          reqPayload.requested_for = form.requested_for
        }
        await onSubmitRequest(reqPayload)
      }
      setOpenModal(false)
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit service request')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div>
      {/* 4 KPI Cards */}
      <LiventoKpiGrid items={kpiItems} />

      {/* Main Catalog Card */}
      <div className="livento-card">
        {/* Header with Title and Search */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 20,
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ fontFamily: 'Manrope, sans-serif', fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
              Service Catalog
            </div>
            <span
              style={{
                background: '#e0f2fe',
                color: '#0284c7',
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 9999,
              }}
            >
              {filteredItems.length} Offerings
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            {/* Search */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 9999,
                padding: '4px 12px',
              }}
            >
              <SearchRounded sx={{ fontSize: 16, color: '#94a3b8', mr: 0.5 }} />
              <input
                type="text"
                placeholder="Search catalog..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  fontSize: 12,
                  color: '#334155',
                  width: 140,
                }}
              />
            </div>

            {/* Filter Pills */}
            <div style={{ display: 'flex', gap: 4, background: '#f1f5f9', padding: 3, borderRadius: 9999 }}>
              {['All', 'Hardware', 'Software', 'Access & Security'].map((pill) => (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setFilter(pill)}
                  style={{
                    border: 'none',
                    background: filter === pill ? '#0284c7' : 'transparent',
                    color: filter === pill ? '#ffffff' : '#64748b',
                    borderRadius: 9999,
                    padding: '4px 12px',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {pill}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4-column card grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 20,
          }}
        >
          {filteredItems.map((service, idx) => (
            <div
              key={service.name || idx}
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 16,
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                transition: 'all 0.2s ease',
                boxShadow: '0 2px 4px rgba(0, 0, 0, 0.02)',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span
                      style={{
                        background: '#e0f2fe',
                        color: '#0284c7',
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 9999,
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                      }}
                    >
                      {service.category || 'General IT'}
                    </span>
                    <div
                      style={{
                        fontFamily: 'Manrope, sans-serif',
                        fontSize: 16,
                        fontWeight: 800,
                        color: '#0f172a',
                        marginTop: 8,
                      }}
                    >
                      {service.name}
                    </div>
                  </div>

                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: '50%',
                      background: '#f8fafc',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#0284c7',
                    }}
                  >
                    <ArrowForwardRounded sx={{ fontSize: 16 }} />
                  </div>
                </div>

                <div
                  style={{
                    fontSize: 12,
                    color: '#64748b',
                    margin: '10px 0 16px',
                    lineHeight: 1.5,
                    minHeight: 36,
                  }}
                >
                  {service.description}
                </div>

                {/* Sub-metrics */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 16,
                    padding: '10px 0',
                    borderTop: '1px solid #f1f5f9',
                    borderBottom: '1px solid #f1f5f9',
                    marginBottom: 16,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>2-4h</div>
                    <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 600 }}>SLA Delivery</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>100%</div>
                    <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 600 }}>ServiceNow Sync</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                    <StarRounded sx={{ fontSize: 16, color: '#f59e0b' }} />
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>4.9</span>
                  </div>
                </div>
              </div>

              {/* Action Button */}
              <button
                type="button"
                onClick={() => handleOpenRequest(service)}
                style={{
                  width: '100%',
                  background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '9px 16px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 3px 10px rgba(2, 132, 199, 0.25)',
                }}
              >
                Request Service →
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Request Modal */}
      <Dialog
        open={openModal}
        onClose={() => !submitting && setOpenModal(false)}
        maxWidth="md"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              borderRadius: '24px',
              padding: '1.5rem',
              background: '#ffffff',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
            },
          },
        }}
      >
        <DialogTitle sx={{ p: 0, mb: 2 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  background: '#e0f2fe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#0284c7',
                }}
              >
                <ShoppingCartRounded sx={{ fontSize: 24 }} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', fontFamily: 'Manrope, sans-serif' }}>
                  Request Catalog Service
                </h2>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Submits directly to ServiceNow Service Catalog (<code>sc_request</code> & <code>sc_req_item</code>) triggering the fulfillment flow.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpenModal(false)}
              style={{
                border: 'none',
                background: '#f1f5f9',
                borderRadius: '50%',
                width: 32,
                height: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#64748b',
              }}
            >
              <CloseRounded sx={{ fontSize: 18 }} />
            </button>
          </div>
        </DialogTitle>

        <DialogContent sx={{ p: 0 }}>
          {errorMsg && (
            <div
              style={{
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                background: '#fef2f2',
                color: '#991b1b',
                fontSize: '0.85rem',
                marginBottom: '1rem',
                border: '1px solid #fecaca',
              }}
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Catalog Item
              </label>
              <input
                type="text"
                disabled
                value={form.service_name}
                style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc', fontSize: '0.9rem', color: '#0f172a', fontWeight: 600 }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Requested For
                </label>
                <input
                  type="text"
                  disabled={!isManagerAdmin}
                  value={form.requested_for}
                  onChange={(e) => setForm({ ...form, requested_for: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.85rem',
                    borderRadius: '12px',
                    border: `1px solid ${isManagerAdmin ? '#cbd5e1' : '#e2e8f0'}`,
                    background: isManagerAdmin ? '#ffffff' : '#f8fafc',
                    color: isManagerAdmin ? '#0f172a' : '#475569',
                    fontSize: '0.85rem',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Urgency / Priority
                </label>
                <select
                  value={form.urgency}
                  onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}
                >
                  <option value="2 - High">2 - High</option>
                  <option value="3 - Medium">3 - Medium</option>
                  <option value="4 - Low">4 - Low</option>
                </select>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Business Justification *
              </label>
              <textarea
                required
                rows={2}
                value={form.justification}
                onChange={(e) => setForm({ ...form, justification: e.target.value })}
                placeholder="Explain the operational or project need for this equipment or access..."
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Delivery Location / Tech Hub Office
              </label>
              <input
                type="text"
                value={form.delivery_location}
                onChange={(e) => setForm({ ...form, delivery_location: e.target.value })}
                placeholder="e.g., San Francisco HQ - Floor 4 Engineering Bay"
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Special Instructions / Hardware Configuration
              </label>
              <textarea
                rows={2}
                value={form.special_instructions}
                onChange={(e) => setForm({ ...form, special_instructions: e.target.value })}
                placeholder="Specific software packages, monitor stands, keyboard layouts, or access scopes..."
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setOpenModal(false)}
                className="livento-pill-btn"
                style={{ padding: '0.55rem 1.25rem' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="livento-pill-btn active"
                style={{ padding: '0.55rem 1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              >
                {submitting && <CircularProgress size={16} color="inherit" />}
                {submitting ? 'Submitting to ServiceNow...' : 'Submit Service Request'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
