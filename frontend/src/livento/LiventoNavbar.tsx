import React, { useState } from 'react'
import {
  Badge,
  Box,
  Button,
  Chip,
  Divider,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Typography,
} from '@mui/material'
import SearchRounded from '@mui/icons-material/SearchRounded'
import NotificationsNoneRounded from '@mui/icons-material/NotificationsNoneRounded'
import AddRounded from '@mui/icons-material/AddRounded'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded'
import LogoutRounded from '@mui/icons-material/LogoutRounded'
import LoginRounded from '@mui/icons-material/LoginRounded'
import ReportProblemRounded from '@mui/icons-material/ReportProblemRounded'
import ShoppingCartRounded from '@mui/icons-material/ShoppingCartRounded'
import SyncRounded from '@mui/icons-material/SyncRounded'
import LaptopMacRounded from '@mui/icons-material/LaptopMacRounded'
import DoneAllRounded from '@mui/icons-material/DoneAllRounded'
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded'
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded'
import HourglassEmptyRounded from '@mui/icons-material/HourglassEmptyRounded'
import SupportAgentRounded from '@mui/icons-material/SupportAgentRounded'
import HelpOutlineRounded from '@mui/icons-material/HelpOutlineRounded'
import type { PortalUser } from '../auth/AuthContext'

export type LiventoTab =
  | 'Dashboard'
  | 'Incidents'
  | 'Service Catalog'
  | 'Requests'
  | 'My Records'
  | 'Approvals'
  | 'Changes'
  | 'Problems'
  | 'ServiceNow Sync'
  | 'User access'

export interface LiventoNavbarProps {
  activeTab: string
  onTabChange: (tab: string) => void
  user: PortalUser
  unreadCount: number
  onNotificationClick?: (event: React.MouseEvent<HTMLElement>) => void
  onProfileClick?: (event: React.MouseEvent<HTMLElement>) => void
  onNewAction: () => void
  searchQuery: string
  onSearchChange: (q: string) => void
  onSearchSubmit: () => void
  onLogout?: () => void
  onLoginClick?: () => void
  onBack?: () => void
  notificationsList?: Array<{
    id: string
    type: 'request' | 'incident' | 'approval'
    ticketNumber: string
    title: string
    status: string
    timestamp: number
    rawRecord: any
  }>
  readNotifIds?: string[]
  onNotificationItemClick?: (notif: any) => void
  onMarkAllNotificationsRead?: () => void
  onTestAsUser?: () => void
  onAccountSettings?: () => void
}

export const LiventoNavbar: React.FC<LiventoNavbarProps> = ({
  activeTab,
  onTabChange,
  user,
  unreadCount,
  onNewAction,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onLogout,
  onLoginClick,
  onBack,
  notificationsList = [],
  readNotifIds = [],
  onNotificationItemClick,
  onMarkAllNotificationsRead,
  onTestAsUser,
  onAccountSettings,
}) => {
  const [actionAnchor, setActionAnchor] = useState<HTMLElement | null>(null)
  const [notifAnchor, setNotifAnchor] = useState<HTMLElement | null>(null)
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null)
  const [notifFilter, setNotifFilter] = useState<'all' | 'requests' | 'incidents' | 'approvals'>('all')

  const isAdmin =
    user?.role === 'MANAGER_ADMIN' ||
    (Array.isArray(user?.roles) && user.roles.includes('MANAGER_ADMIN'))

  const tabs = [
    { key: 'Dashboard', label: 'Dashboard' },
    { key: 'Incidents', label: 'Incidents' },
    { key: 'Service Catalog', label: 'Service Catalog' },
    { key: 'Requests', label: 'Requests' },
    { key: 'My Records', label: 'My Records' },
    { key: 'Approvals', label: 'Approvals' },
    { key: 'Changes', label: 'Changes' },
    { key: 'Problems', label: 'Problems' },
    { key: 'ServiceNow Sync', label: 'ServiceNow Sync' },
    ...(isAdmin ? [{ key: 'User access', label: 'User Access' }] : []),
  ]

  const initials = user?.fullName
    ? user.fullName
        .split(/\s+/)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'US'

  const roleLabel =
    user?.role === 'MANAGER_ADMIN'
      ? 'Manager + Admin'
      : user?.role === 'MANAGER'
      ? 'Manager'
      : 'IT Agent'

  const handleBackClick = () => {
    if (onBack) {
      onBack()
    } else if (window.history.length > 1) {
      window.history.back()
    } else {
      onTabChange('Dashboard')
    }
  }

  const formatRelativeTime = (timestamp: number) => {
    const diff = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
    if (diff < 60) return 'Just now'
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
    return `${Math.floor(diff / 86400)}d ago`
  }

  const filteredNotifications = notifFilter === 'all'
    ? notificationsList
    : notificationsList.filter((n) => n.type === (notifFilter === 'approvals' ? 'approval' : notifFilter === 'requests' ? 'request' : 'incident'))

  return (
    <header className="livento-header-card">
      {/* Brand Logo & Name */}
      <div
        className="livento-brand"
        onClick={() => onTabChange('Dashboard')}
        title="Go to Northstar Dashboard"
      >
        <div className="livento-brand-logo">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 2L20.66 7V17L12 22L3.34 17V7L12 2Z" stroke="#ffffff" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M12 12L12 22M12 12L20.66 7M12 12L3.34 7" stroke="#bae6fd" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="12" cy="12" r="2.5" fill="#ffffff" />
          </svg>
        </div>
        <div>
          <div className="livento-brand-title">Northstar</div>
        </div>
      </div>

      {/* Pill Tabs Navigation Bar */}
      <nav className="livento-pill-nav" aria-label="Main Navigation">
        {tabs.map((tab) => {
          const isActive =
            activeTab === tab.key ||
            (tab.key === 'Dashboard' && (activeTab === 'Overview' || activeTab === 'Admin dashboard'))
          return (
            <button
              key={tab.key}
              type="button"
              className={`livento-pill-btn ${isActive ? 'active' : ''}`}
              onClick={() => onTabChange(tab.key)}
            >
              {tab.label}
            </button>
          )
        })}
      </nav>

      {/* Header Right Tools */}
      <div className="livento-header-tools">
        {/* Back Button beside the + button */}
        <button
          type="button"
          className="livento-back-btn"
          onClick={handleBackClick}
          title="Go back to previous page"
          aria-label="Go back"
        >
          <ArrowBackRounded sx={{ fontSize: 19 }} />
        </button>

        {/* Quick Action (+) Button with Instant Menu */}
        <button
          type="button"
          className="livento-action-circle"
          onClick={(e) => setActionAnchor(e.currentTarget)}
          title="Create ticket, request, or asset order"
          aria-label="Create new item"
        >
          <AddRounded sx={{ fontSize: 22 }} />
        </button>

        {/* Quick Action (+) Menu */}
        <Menu
          anchorEl={actionAnchor}
          open={Boolean(actionAnchor)}
          onClose={() => setActionAnchor(null)}
          transformOrigin={{ horizontal: 'right', vertical: 'top' }}
          anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
          transitionDuration={100}
          disableAutoFocusItem
          slotProps={{
            paper: {
              sx: {
                borderRadius: 3,
                boxShadow: '0 16px 36px rgba(15, 23, 42, 0.12), 0 0 0 1px #edf2f7',
                minWidth: 230,
                p: 0.75,
              },
            },
          }}
        >
          <MenuItem
            onClick={() => {
              setActionAnchor(null)
              onNewAction()
            }}
            sx={{ borderRadius: 2, py: 1 }}
          >
            <ListItemIcon>
              <ReportProblemRounded sx={{ fontSize: 18, color: '#d97706' }} />
            </ListItemIcon>
            <ListItemText
              primary="Create Incident"
              secondary="Report an outage or system bug"
              slotProps={{ primary: { sx: { fontSize: 13, fontWeight: 700 } }, secondary: { sx: { fontSize: 11 } } }}
            />
          </MenuItem>

          <MenuItem
            onClick={() => {
              setActionAnchor(null)
              onTabChange('Service Catalog')
            }}
            sx={{ borderRadius: 2, py: 1 }}
          >
            <ListItemIcon>
              <ShoppingCartRounded sx={{ fontSize: 18, color: '#0284c7' }} />
            </ListItemIcon>
            <ListItemText
              primary="New Service Request"
              secondary="Browse catalog & software"
              slotProps={{ primary: { sx: { fontSize: 13, fontWeight: 700 } }, secondary: { sx: { fontSize: 11 } } }}
            />
          </MenuItem>

          <MenuItem
            onClick={() => {
              setActionAnchor(null)
              onTabChange('Service Catalog')
            }}
            sx={{ borderRadius: 2, py: 1 }}
          >
            <ListItemIcon>
              <LaptopMacRounded sx={{ fontSize: 18, color: '#16a34a' }} />
            </ListItemIcon>
            <ListItemText
              primary="Order IT Asset"
              secondary="Hardware, monitors, laptops"
              slotProps={{ primary: { sx: { fontSize: 13, fontWeight: 700 } }, secondary: { sx: { fontSize: 11 } } }}
            />
          </MenuItem>

          <MenuItem
            onClick={() => {
              setActionAnchor(null)
              onTabChange('Approvals')
            }}
            sx={{ borderRadius: 2, py: 1 }}
          >
            <ListItemIcon>
              <CheckCircleOutlineRounded sx={{ fontSize: 18, color: '#10b981' }} />
            </ListItemIcon>
            <ListItemText
              primary="Approvals Queue"
              secondary="Review pending manager decisions"
              slotProps={{ primary: { sx: { fontSize: 13, fontWeight: 700 } }, secondary: { sx: { fontSize: 11 } } }}
            />
          </MenuItem>

          <MenuItem
            onClick={() => {
              setActionAnchor(null)
              onTabChange('ServiceNow Sync')
            }}
            sx={{ borderRadius: 2, py: 1 }}
          >
            <ListItemIcon>
              <SyncRounded sx={{ fontSize: 18, color: '#9333ea' }} />
            </ListItemIcon>
            <ListItemText
              primary="ServiceNow Sync"
              secondary="Health check & audit trail"
              slotProps={{ primary: { sx: { fontSize: 13, fontWeight: 700 } }, secondary: { sx: { fontSize: 11 } } }}
            />
          </MenuItem>
        </Menu>

        {/* Search Input Box */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            background: '#ffffff',
            border: '1px solid #edf2f7',
            borderRadius: '9999px',
            padding: '4px 12px',
            height: '38px',
          }}
        >
          <SearchRounded
            sx={{ fontSize: 18, color: '#94a3b8', mr: 0.5, cursor: 'pointer' }}
            onClick={onSearchSubmit}
          />
          <input
            type="text"
            placeholder="Search tickets, catalog..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSearchSubmit()
            }}
            style={{
              border: 'none',
              outline: 'none',
              background: 'transparent',
              fontSize: '12px',
              color: '#334155',
              width: '140px',
            }}
          />
        </div>

        {/* Notifications Button - Instant Response */}
        <button
          type="button"
          className="livento-icon-btn"
          onClick={(e) => setNotifAnchor(e.currentTarget)}
          title="View Notifications"
          aria-label="View Notifications"
        >
          <Badge
            color="error"
            badgeContent={unreadCount}
            max={99}
            sx={{
              '& .MuiBadge-badge': {
                fontSize: 10,
                height: 16,
                minWidth: 16,
                padding: '0 4px',
              },
            }}
          >
            <NotificationsNoneRounded sx={{ fontSize: 20 }} />
          </Badge>
        </button>

        {/* Notifications Popover Menu - Rendered Directly with Zero Latency */}
        <Menu
          anchorEl={notifAnchor}
          open={Boolean(notifAnchor)}
          onClose={() => setNotifAnchor(null)}
          transformOrigin={{ horizontal: 'right', vertical: 'top' }}
          anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
          transitionDuration={120}
          disableAutoFocusItem
          slotProps={{
            paper: {
              sx: {
                width: { xs: 320, sm: 400 },
                maxWidth: '96vw',
                maxHeight: 520,
                borderRadius: 3,
                boxShadow: '0 16px 36px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(15, 23, 42, 0.08)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                p: 0,
              },
            },
          }}
        >
          <Box sx={{ p: 2, pb: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography sx={{ fontWeight: 800, fontSize: 15, color: '#0f172a' }}>
                Notifications
              </Typography>
              {unreadCount > 0 ? (
                <Chip label={`${unreadCount} new`} size="small" color="primary" sx={{ height: 20, fontSize: 11, fontWeight: 700 }} />
              ) : (
                <Chip label="All caught up" size="small" sx={{ height: 20, fontSize: 10, fontWeight: 600, bgcolor: '#f1f5f9' }} />
              )}
            </Box>

            {unreadCount > 0 && onMarkAllNotificationsRead && (
              <Button
                size="small"
                startIcon={<DoneAllRounded sx={{ fontSize: 15 }} />}
                onClick={() => {
                  onMarkAllNotificationsRead()
                }}
                sx={{ textTransform: 'none', fontSize: 11, fontWeight: 600, p: 0.5, minWidth: 'auto', color: '#0284c7' }}
              >
                Mark all read
              </Button>
            )}
          </Box>

          <Box sx={{ px: 2, py: 1, bgcolor: '#f8fafc', display: 'flex', gap: 0.75, borderBottom: '1px solid #f1f5f9', overflowX: 'auto' }}>
            {(['all', 'requests', 'incidents', 'approvals'] as const).map((tab) => {
              const count = tab === 'all'
                ? notificationsList.length
                : notificationsList.filter((n) => n.type === (tab === 'approvals' ? 'approval' : tab === 'requests' ? 'request' : 'incident')).length
              return (
                <Chip
                  key={tab}
                  size="small"
                  clickable
                  label={`${tab.charAt(0).toUpperCase() + tab.slice(1)} (${count})`}
                  variant={notifFilter === tab ? 'filled' : 'outlined'}
                  color={notifFilter === tab ? 'primary' : 'default'}
                  onClick={() => setNotifFilter(tab)}
                  sx={{
                    fontSize: 11,
                    fontWeight: notifFilter === tab ? 700 : 500,
                    height: 24,
                    bgcolor: notifFilter === tab ? '#0284c7' : '#ffffff',
                  }}
                />
              )
            })}
          </Box>

          <Box sx={{ overflowY: 'auto', flex: 1, maxHeight: 360 }}>
            {filteredNotifications.length === 0 ? (
              <Box sx={{ p: 4, textAlign: 'center' }}>
                <CheckCircleOutlineRounded sx={{ fontSize: 38, color: '#10b981', mb: 1, opacity: 0.8 }} />
                <Typography sx={{ fontWeight: 700, fontSize: 13, color: '#1e293b' }}>
                  No notifications in this view
                </Typography>
                <Typography sx={{ fontSize: 11, color: '#64748b', mt: 0.5 }}>
                  Ticket updates and approval events will appear here in real-time.
                </Typography>
              </Box>
            ) : (
              filteredNotifications.map((notif) => {
                const isRead = readNotifIds.includes(notif.id)
                const statusUpper = notif.status?.toUpperCase() || ''

                let StatusIcon = HelpOutlineRounded
                let borderColor = '#94a3b8'

                if (statusUpper.includes('APPROV') || statusUpper.includes('RESOLV') || statusUpper.includes('CLOSE') || statusUpper.includes('COMPLETE')) {
                  StatusIcon = CheckCircleOutlineRounded
                  borderColor = '#10b981'
                } else if (statusUpper.includes('REJECT') || statusUpper.includes('CANCEL')) {
                  StatusIcon = ErrorOutlineRounded
                  borderColor = '#ef4444'
                } else if (statusUpper.includes('PEND') || statusUpper.includes('FAIL') || statusUpper.includes('WAIT')) {
                  StatusIcon = HourglassEmptyRounded
                  borderColor = '#f59e0b'
                } else {
                  StatusIcon = SupportAgentRounded
                  borderColor = '#0284c7'
                }

                return (
                  <Box
                    key={notif.id}
                    onClick={() => {
                      setNotifAnchor(null)
                      if (onNotificationItemClick) onNotificationItemClick(notif)
                    }}
                    sx={{
                      p: 1.5,
                      px: 2,
                      cursor: 'pointer',
                      bgcolor: isRead ? '#ffffff' : '#f0f9ff',
                      borderLeft: `3px solid ${borderColor}`,
                      borderBottom: '1px solid #f1f5f9',
                      transition: 'all 0.15s ease',
                      '&:hover': {
                        bgcolor: isRead ? '#f8fafc' : '#e0f2fe',
                      },
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                        <StatusIcon sx={{ fontSize: 15, color: borderColor }} />
                        <Typography sx={{ fontSize: 10, fontWeight: 800, color: borderColor, letterSpacing: 0.5 }}>
                          {notif.type.toUpperCase()}
                        </Typography>
                        <Typography sx={{ fontSize: 10, color: '#94a3b8' }}>·</Typography>
                        <Typography sx={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>
                          {notif.ticketNumber}
                        </Typography>
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                        <Typography sx={{ fontSize: 10, color: '#64748b', whiteSpace: 'nowrap' }}>
                          {formatRelativeTime(notif.timestamp)}
                        </Typography>
                        {!isRead && (
                          <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: '#0284c7' }} />
                        )}
                      </Box>
                    </Box>

                    <Typography sx={{ fontWeight: isRead ? 600 : 700, fontSize: 12.5, color: '#0f172a', mt: 0.5, lineHeight: 1.35 }}>
                      {notif.title}
                    </Typography>

                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1 }}>
                      <Chip
                        label={notif.status}
                        size="small"
                        variant="outlined"
                        sx={{ height: 19, fontSize: 9.5, fontWeight: 700, px: 0.25 }}
                      />
                      <Typography sx={{ fontSize: 11, color: '#0284c7', fontWeight: 600 }}>
                        View details →
                      </Typography>
                    </Box>
                  </Box>
                )
              })
            )}
          </Box>

          <Box sx={{ p: 1.5, px: 2, bgcolor: '#f8fafc', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Button
              size="small"
              onClick={() => {
                setNotifAnchor(null)
                onTabChange('Requests')
              }}
              sx={{ textTransform: 'none', fontSize: 11, fontWeight: 600, color: '#475569', p: 0 }}
            >
              All requests
            </Button>
            <Button
              size="small"
              onClick={() => {
                setNotifAnchor(null)
                onTabChange('Approvals')
              }}
              sx={{ textTransform: 'none', fontSize: 11, fontWeight: 600, color: '#475569', p: 0 }}
            >
              All approvals
            </Button>
            <Button
              size="small"
              onClick={() => {
                setNotifAnchor(null)
                onTabChange('Incidents')
              }}
              sx={{ textTransform: 'none', fontSize: 11, fontWeight: 600, color: '#475569', p: 0 }}
            >
              All incidents
            </Button>
          </Box>
        </Menu>

        {/* User Authenticated Capsule - Instant Response */}
        {user?.id ? (
          <>
            <div
              className="livento-profile-capsule"
              onClick={(e) => setProfileAnchor(e.currentTarget)}
              title="Account & Permissions"
              aria-label="Account & Permissions"
            >
              <div
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 11,
                  fontWeight: 800,
                }}
              >
                {initials}
              </div>
              <div style={{ textAlign: 'left', lineHeight: 1.15 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                  {user.fullName || 'Admin User'}
                </div>
                <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 500 }}>
                  {roleLabel}
                </div>
              </div>
              <KeyboardArrowDownRounded sx={{ fontSize: 16, color: '#94a3b8', ml: 0.25 }} />
            </div>

            {/* Profile Menu Popover - Instant Local State */}
            <Menu
              anchorEl={profileAnchor}
              open={Boolean(profileAnchor)}
              onClose={() => setProfileAnchor(null)}
              transformOrigin={{ horizontal: 'right', vertical: 'top' }}
              anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
              transitionDuration={100}
              disableAutoFocusItem
              slotProps={{
                paper: {
                  sx: {
                    borderRadius: 3,
                    boxShadow: '0 16px 36px rgba(15, 23, 42, 0.12), 0 0 0 1px #edf2f7',
                    minWidth: 260,
                    p: 0.5,
                  },
                },
              }}
            >
              <Box sx={{ px: 2, py: 1.5 }}>
                <Typography sx={{ fontWeight: 800, fontSize: 13, color: '#0f172a' }}>
                  {user.fullName}
                </Typography>
                <Typography color="text.secondary" sx={{ fontSize: 11 }}>
                  @{user.username || user.email.split('@')[0]} · {user.employeeId || 'EMP-ADMIN'} · {user.email}
                </Typography>
                <Typography color="text.secondary" sx={{ fontSize: 10, mt: 0.5 }}>
                  {user.role === 'MANAGER_ADMIN' ? 'Manager + Administrator' : user.role === 'MANAGER' ? 'Manager (Hierarchy)' : 'Employee'}
                  {user.orgGroup ? ` · ${user.orgGroup.replaceAll('_', ' ')}` : ''}
                  {user.managerName ? ` · Reports to ${user.managerName}` : ''}
                </Typography>
              </Box>
              <Divider />
              {isAdmin && (
                <MenuItem
                  onClick={() => {
                    setProfileAnchor(null)
                    onTabChange('User access')
                  }}
                  sx={{ borderRadius: 2, fontSize: 12.5 }}
                >
                  User access &amp; roles
                </MenuItem>
              )}
              {isAdmin && onTestAsUser && (
                <MenuItem
                  onClick={() => {
                    setProfileAnchor(null)
                    onTestAsUser()
                  }}
                  sx={{ borderRadius: 2, fontSize: 12.5 }}
                >
                  Test as user
                </MenuItem>
              )}
              {onAccountSettings && (
                <MenuItem
                  onClick={() => {
                    setProfileAnchor(null)
                    onAccountSettings()
                  }}
                  sx={{ borderRadius: 2, fontSize: 12.5 }}
                >
                  Account settings
                </MenuItem>
              )}
              <MenuItem
                onClick={() => {
                  setProfileAnchor(null)
                  if (onLogout) onLogout()
                }}
                sx={{ borderRadius: 2, fontSize: 12.5, color: '#e11d48' }}
              >
                Sign out
              </MenuItem>
            </Menu>

            {/* Logout Button */}
            {onLogout && (
              <button
                type="button"
                className="livento-pill-btn"
                onClick={onLogout}
                title="Sign out of Northstar Portal"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '7px 14px',
                  borderRadius: 9999,
                  background: '#fff1f2',
                  border: '1px solid #fecdd3',
                  color: '#e11d48',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.18s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#ffe4e6'
                  e.currentTarget.style.borderColor = '#fda4af'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#fff1f2'
                  e.currentTarget.style.borderColor = '#fecdd3'
                }}
              >
                <LogoutRounded sx={{ fontSize: 15 }} />
                <span>Logout</span>
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            className="livento-pill-btn active"
            onClick={onLoginClick}
            title="Sign in to your account"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '7px 16px',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <LoginRounded sx={{ fontSize: 16 }} />
            <span>Login</span>
          </button>
        )}
      </div>
    </header>
  )
}
