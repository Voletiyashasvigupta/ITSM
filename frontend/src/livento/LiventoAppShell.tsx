import React, { useState } from 'react'
import { LiventoNavbar } from './LiventoNavbar'
import { LiventoDashboard } from './LiventoDashboard'
import { LiventoIncidentsView } from './LiventoIncidentsView'
import { LiventoCatalogView } from './LiventoCatalogView'
import { LiventoRequestsView } from './LiventoRequestsView'
import { LiventoServiceNowView } from './LiventoServiceNowView'
import { LiventoChangesView } from './LiventoChangesView'
import { LiventoProblemsView } from './LiventoProblemsView'
import { LiventoKpiGrid, type LiventoKpiItem } from './LiventoKpiGrid'
import TaskAltRounded from '@mui/icons-material/TaskAltRounded'
import HourglassEmptyRounded from '@mui/icons-material/HourglassEmptyRounded'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import type { PortalUser } from '../auth/AuthContext'

export interface LiventoAppShellProps {
  user: PortalUser
  active: string
  setActive: (page: string) => void
  incidentsList: any[]
  requestsList: any[]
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
  onSelectService: (serviceName: string) => void
  unreadCount: number
  onNotificationClick: (event: React.MouseEvent<HTMLElement>) => void
  onProfileClick: (event: React.MouseEvent<HTMLElement>) => void
  onRefresh: () => void
  setToast: (msg: string) => void
  onLogout?: () => void
  onLoginClick?: () => void
  children?: React.ReactNode
}

export const LiventoAppShell: React.FC<LiventoAppShellProps> = ({
  user,
  active,
  setActive,
  incidentsList,
  requestsList,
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
  onSelectService,
  unreadCount,
  onNotificationClick,
  onProfileClick,
  onRefresh,
  setToast,
  onLogout,
  onLoginClick,
  children,
}) => {
  const [searchQuery, setSearchQuery] = useState('')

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

  // Approvals KPI Items
  const approvalsKpis: LiventoKpiItem[] = [
    {
      icon: <TaskAltRounded sx={{ fontSize: 18 }} />,
      iconColor: 'amber',
      label: 'Pending Approvals',
      value: pendingApprovalsCount > 0 ? pendingApprovalsCount : '3',
      trend: 'Awaiting Decision',
      trendDirection: 'neutral',
      onClick: () => setActive('Approvals'),
    },
    {
      icon: <CheckCircleRounded sx={{ fontSize: 18 }} />,
      iconColor: 'emerald',
      label: 'Approved This Week',
      value: '14',
      trend: '+12% ↗',
      trendDirection: 'up',
      onClick: () => setToast('14 service requests approved this week across all departments.'),
    },
    {
      icon: <HourglassEmptyRounded sx={{ fontSize: 18 }} />,
      iconColor: 'blue',
      label: 'Avg Decision Time',
      value: '1.8h',
      trend: '-22% Faster ↘',
      trendDirection: 'down',
      onClick: () => setToast('Manager decision SLA: Average turnaround is 1.8 hours.'),
    },
    {
      icon: <TaskAltRounded sx={{ fontSize: 18 }} />,
      iconColor: 'purple',
      label: 'Delegated Approvers',
      value: 'Active',
      trend: 'Hierarchy Enforced',
      trendDirection: 'up',
      onClick: () => setToast('Delegated approval matrix is active and aligned to ServiceNow groups.'),
    },
  ]

  const renderServiceContent = () => {
    // Sub-views with Livento KPI cards above them
    if (active === 'Changes') {
      return (
        <LiventoChangesView
          changes={changesList}
          onNewChange={onNewChange || (async () => false)}
          onRefresh={onRefresh}
        />
      )
    }

    if (active === 'Problems') {
      return (
        <LiventoProblemsView
          problems={problemsList}
          onNewProblem={onNewProblem || (async () => false)}
          onRefresh={onRefresh}
        />
      )
    }

    if (active === 'Approvals') {
      return (
        <div>
          <LiventoKpiGrid items={approvalsKpis} />
          <div className="livento-card">{children}</div>
        </div>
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
        onNotificationClick={onNotificationClick}
        onProfileClick={onProfileClick}
        onNewAction={() => onNewIncident?.()}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={handleSearchSubmit}
        onLogout={onLogout}
        onLoginClick={onLoginClick}
      />

      {/* Main Content Area */}
      <main>{renderServiceContent()}</main>
    </div>
  )
}

export default LiventoAppShell
