import React, { useState } from 'react'
import { LiventoNavbar } from './LiventoNavbar'
import { LiventoDashboard } from './LiventoDashboard'
import { LiventoIncidentsView } from './LiventoIncidentsView'
import { LiventoCatalogView } from './LiventoCatalogView'
import { LiventoRequestsView } from './LiventoRequestsView'
import { LiventoApprovalsView } from './LiventoApprovalsView'
import { LiventoMyRecordsView } from './LiventoMyRecordsView'
import { LiventoServiceNowView } from './LiventoServiceNowView'
import { LiventoChangesView } from './LiventoChangesView'
import { LiventoProblemsView } from './LiventoProblemsView'
import type { PortalUser } from '../auth/AuthContext'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
} from '@mui/material'

export interface LiventoAppShellProps {
  user: PortalUser
  active: string
  setActive: (page: string) => void
  incidentsList: any[]
  requestsList: any[]
  approvalsList?: any[]
  changesList?: any[]
  problemsList?: any[]
  openIncidentsCount: number
  p1IncidentsCount: number
  requestsCount: number
  pendingApprovalsCount: number
  problemsCount: number
  changesCount: number
  catalogItems?: any[]
  onOpenIncident: (id: string) => void
  onOpenRequest: (req: any) => void
  onNewIncident?: (payload?: any) => Promise<boolean> | void
  onNewRequest: () => void
  onNewChange?: (payload: any) => Promise<boolean>
  onNewProblem?: (payload: any) => Promise<boolean>
  onSubmitRequest?: (payload: any) => Promise<boolean> | void
  onApprove?: (id: string) => Promise<void> | void
  onReject?: (id: string) => Promise<void> | void
  onSelectService: (serviceName: string) => void
  unreadCount: number
  onRefresh: () => void
  setToast: (msg: string) => void
  onLogout?: () => void
  onLoginClick?: () => void
  onBack?: () => void
  notificationsList?: any[]
  readNotifIds?: string[]
  onNotificationItemClick?: (notif: any) => void
  onMarkAllNotificationsRead?: () => void
  onTestAsUser?: () => void
  onAccountSettings?: () => void
  children?: React.ReactNode
  // Impersonation
  isImpersonating?: boolean
  impersonationOpen?: boolean
  impersonationUsers?: PortalUser[]
  impersonationUserId?: string
  impersonationBusy?: boolean
  onCloseImpersonation?: () => void
  onSelectImpersonationUserId?: (id: string) => void
  onStartImpersonation?: () => void
  onStopImpersonating?: () => void
}

export const LiventoAppShell: React.FC<LiventoAppShellProps> = ({
  user,
  active,
  setActive,
  incidentsList,
  requestsList,
  approvalsList = [],
  changesList = [],
  problemsList = [],
  openIncidentsCount,
  p1IncidentsCount,
  requestsCount,
  pendingApprovalsCount,
  problemsCount,
  changesCount,
  catalogItems = [],
  onOpenIncident,
  onOpenRequest,
  onNewIncident,
  onNewRequest,
  onNewChange,
  onNewProblem,
  onSubmitRequest,
  onApprove,
  onReject,
  onSelectService,
  unreadCount,
  onRefresh,
  setToast,
  onLogout,
  onLoginClick,
  onBack,
  notificationsList = [],
  readNotifIds = [],
  onNotificationItemClick,
  onMarkAllNotificationsRead,
  onTestAsUser,
  onAccountSettings,
  children,
  isImpersonating = false,
  impersonationOpen = false,
  impersonationUsers = [],
  impersonationUserId = '',
  impersonationBusy = false,
  onCloseImpersonation,
  onSelectImpersonationUserId,
  onStartImpersonation,
  onStopImpersonating,
}) => {
  const [searchQuery, setSearchQuery] = useState('')
  const isManagerAdmin = user?.role === 'MANAGER_ADMIN'

  // Map active to standard Livento tabs
  const getActiveTab = () => {
    if (active === 'Overview' || active === 'Admin dashboard' || active === 'Dashboard' || active === 'Employee Dashboard') {
      return 'Dashboard'
    }
    if (active === 'Incidents' || active === 'Incident Detail') {
      return 'Incidents'
    }
    if (active === 'Service catalog' || active === 'Service Catalog' || active === 'Service Details' || active === 'Raise Request') {
      return 'Service Catalog'
    }
    if (active === 'Requests' || active === 'My requests' || active === 'Request Detail' || active === 'Request receipt') {
      return 'Requests'
    }
    if (active === 'Approvals') {
      return 'Approvals'
    }
    if (active === 'Changes') {
      return 'Changes'
    }
    if (active === 'Problems') {
      return 'Problems'
    }
    if (active === 'ServiceNow Sync') {
      return 'ServiceNow Sync'
    }
    return active
  }

  const handleTabChange = (tab: string) => {
    setActive(tab)
  }

  const handleSearchSubmit = () => {
    if (searchQuery.trim()) {
      setActive('Service Catalog')
    }
  }

  const renderServiceContent = () => {
    if (active === 'Changes') {
      return (
        <LiventoChangesView
          changes={changesList}
          isManagerAdmin={isManagerAdmin}
          onNewChange={onNewChange || (async () => false)}
          onRefresh={onRefresh}
        />
      )
    }

    if (active === 'Problems') {
      return (
        <LiventoProblemsView
          problems={problemsList}
          isManagerAdmin={isManagerAdmin}
          incidents={incidentsList}
          onNewProblem={onNewProblem || (async () => false)}
          onOpenIncident={onOpenIncident}
          onRefresh={onRefresh}
          setToast={setToast}
        />
      )
    }

    if (active === 'My Records') {
      return (
        <LiventoMyRecordsView
          user={user}
          requestsList={requestsList}
          incidentsList={incidentsList}
          problemsList={problemsList}
          changesList={changesList}
          onOpenRequest={onOpenRequest}
          onOpenIncident={onOpenIncident}
          onNavigate={setActive}
        />
      )
    }

    if (active === 'Approvals') {
      return (
        <LiventoApprovalsView
          approvals={approvalsList}
          currentUserId={user.id}
          onApprove={onApprove || (async () => {})}
          onReject={onReject || (async () => {})}
          onRefresh={onRefresh}
        />
      )
    }

    if (
      children &&
      (active === 'Incident Detail' ||
        active === 'Request Detail' ||
        active === 'Settings' ||
        active === 'User access' ||
        active === 'Service Details' ||
        active === 'Raise Request' ||
        active === 'Service catalog' ||
        active === 'Service Catalog' ||
        active === 'Requests' ||
        active === 'My requests' ||
        active === 'Employee Dashboard' ||
        active === 'Overview')
    ) {
      return <div className="livento-card">{children}</div>
    }

    const currentTab = getActiveTab()

    switch (currentTab) {
      case 'Dashboard':
        return (
          <LiventoDashboard
            openIncidentsCount={openIncidentsCount}
            p1IncidentsCount={p1IncidentsCount}
            requestsCount={requestsCount}
            pendingApprovalsCount={pendingApprovalsCount}
            problemsCount={problemsCount}
            changesCount={changesCount}
            incidentsList={incidentsList}
            requestsList={requestsList}
            onOpenIncident={onOpenIncident}
            onOpenRequest={onOpenRequest}
            onNavigate={setActive}
          />
        )

      case 'Incidents':
        return (
          <LiventoIncidentsView
            incidents={incidentsList}
            onOpenIncident={onOpenIncident}
            onNewIncident={onNewIncident}
            onRefresh={onRefresh}
          />
        )

      case 'Service Catalog':
        return (
          <LiventoCatalogView
            catalogItems={catalogItems}
            onSelectService={onSelectService}
            onSubmitRequest={onSubmitRequest}
          />
        )

      case 'Requests':
        return (
          <LiventoRequestsView
            requests={requestsList}
            onOpenRequest={onOpenRequest}
            onNewRequest={onNewRequest}
          />
        )

      case 'Approvals':
        return (
          <LiventoApprovalsView
            approvals={approvalsList}
            onApprove={onApprove || (async () => {})}
            onReject={onReject || (async () => {})}
            onRefresh={onRefresh}
          />
        )

      case 'ServiceNow Sync':
        return (
          <LiventoServiceNowView
            onRefresh={onRefresh}
            setToast={setToast}
          />
        )

      default:
        return children || null
    }
  }

  return (
    <div className="livento-wrapper">
      {/* Top Livento Header with Pill Tabs */}
      <LiventoNavbar
        activeTab={getActiveTab()}
        onTabChange={handleTabChange}
        user={user}
        unreadCount={unreadCount}
        onNewAction={() => onNewIncident?.()}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={handleSearchSubmit}
        onLogout={onLogout}
        onLoginClick={onLoginClick}
        onBack={onBack}
        notificationsList={notificationsList}
        readNotifIds={readNotifIds}
        onNotificationItemClick={onNotificationItemClick}
        onMarkAllNotificationsRead={onMarkAllNotificationsRead}
        onTestAsUser={onTestAsUser}
        onAccountSettings={onAccountSettings}
      />

      {/* Impersonation warning banner — always rendered */}
      {isImpersonating && (
        <Alert
          severity="warning"
          sx={{ borderRadius: 0, mb: 0 }}
          action={
            <Button color="inherit" size="small" onClick={onStopImpersonating}>
              Stop testing
            </Button>
          }
        >
          Testing as <strong>{user.fullName}</strong> ({user.email}). Actions you take will be saved to this user&apos;s account.
        </Alert>
      )}

      {/* Impersonation user-select dialog — always rendered at shell root so it always mounts */}
      <Dialog
        open={impersonationOpen}
        onClose={() => !impersonationBusy && onCloseImpersonation?.()}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Test as a user</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            Choose an active account with assigned portal access. This uses that user&apos;s permissions and saves any actions to their account.
          </Typography>
          <FormControl fullWidth>
            <InputLabel id="impersonation-user-label">User account</InputLabel>
            <Select
              labelId="impersonation-user-label"
              label="User account"
              value={impersonationUserId}
              onChange={(e) => onSelectImpersonationUserId?.(e.target.value)}
            >
              {impersonationUsers.map((candidate) => (
                <MenuItem key={candidate.id} value={candidate.id}>
                  {candidate.fullName} (@{candidate.username ?? candidate.email.split('@')[0]}) · {candidate.email} (
                  {candidate.role === 'MANAGER_ADMIN' ? 'Manager + Administrator' : 'Employee'})
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          {impersonationUsers.length === 0 && (
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              No other active accounts with assigned access are available.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={impersonationBusy} onClick={onCloseImpersonation}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disabled={impersonationBusy || !impersonationUserId}
            onClick={onStartImpersonation}
          >
            {impersonationBusy ? 'Starting…' : 'Start testing'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Main Content Area */}
      <main>{renderServiceContent()}</main>
    </div>
  )
}

export default LiventoAppShell
