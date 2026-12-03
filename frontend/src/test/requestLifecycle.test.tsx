import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ALL_17_SERVICES } from '../requests/catalogData'
import { RaiseRequestForm } from '../requests/RaiseRequestForm'
import { RequestLifecycleCard } from '../requests/RequestLifecycleCard'

afterEach(() => {
  cleanup()
})

describe('RequestLifecycleCard', () => {
  it('displays Flow 2 Manager Review Gate and out-of-stock hold indicators with action buttons', async () => {
    const onCompleteReview = vi.fn().mockResolvedValue(undefined)
    render(
      <RequestLifecycleCard
        request={{
          id: 'req-1',
          requestNumber: 'REQ0010500',
          serviceName: 'Asset Request',
          status: 'APPROVED',
          approverName: 'Sarah Jenkins',
          createdAt: '2026-12-03T08:00:00Z',
          variables: {
            serviceNowStage: 'review',
            serviceNowCorrelationDisplay: 'AWAITING_MANAGER_REVIEW',
          },
        }}
        canReview
        onCompleteReview={onCompleteReview}
      />,
    )

    expect(screen.getByText('Flow 2: Asset Request Automation')).toBeInTheDocument()
    expect(screen.getByText('3. Manager Review Gate')).toBeInTheDocument()
    const reviewBtn = screen.getByRole('button', { name: /Complete Manager Review/i })
    fireEvent.click(reviewBtn)
    expect(onCompleteReview).toHaveBeenCalledOnce()
  })

  it('shows Out of Stock hold banner and Complete Fulfillment button when state is -5', () => {
    const onCompleteFulfillment = vi.fn().mockResolvedValue(undefined)
    render(
      <RequestLifecycleCard
        request={{
          id: 'req-2',
          requestNumber: 'REQ0010501',
          serviceName: 'Asset Request',
          status: 'IN_PROGRESS',
          createdAt: '2026-12-03T08:00:00Z',
          variables: {
            serviceNowState: '-5',
            workflowStage: 'AWAITING_STOCK',
          },
        }}
        canFulfill
        onCompleteFulfillment={onCompleteFulfillment}
      />,
    )

    expect(screen.getByText(/Out of Stock · Asset Management Hold/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Mark Fulfillment Complete/i })).toBeInTheDocument()
  })

  it('shows Auto-Approved policy badge for Flow 1 auto-approved catalog item', () => {
    render(
      <RequestLifecycleCard
        request={{
          id: 'req-3',
          requestNumber: 'REQ0010502',
          serviceName: 'MacBook Air Power Adapter',
          status: 'IN_PROGRESS',
          createdAt: '2026-12-03T08:00:00Z',
          variables: {},
        }}
      />,
    )

    expect(screen.getByText('Flow 1: Service Catalog Fulfillment')).toBeInTheDocument()
    expect(screen.getByText('Auto-Approved')).toBeInTheDocument()
  })
})

describe('RaiseRequestForm Asset Request Flow 2', () => {
  it('renders Flow 2 required fields and conditional expedited justification', () => {
    const assetRequestService = ALL_17_SERVICES.find((s) => s.id === 'asset-request')!
    expect(assetRequestService).toBeDefined()

    render(
      <RaiseRequestForm
        service={assetRequestService}
        user={{
          id: 'u-1',
          employeeId: 'EMP-10005',
          username: 'alex',
          fullName: 'Alex Rivera',
          email: 'alex@northstar.local',
          role: 'EMPLOYEE',
          roles: ['EMPLOYEE'],
          department: 'SOFTWARE_ENGINEERING',
          managerId: 'mgr-1',
          managerName: 'Sarah Jenkins',
        }}
        approvers={[{ id: 'mgr-1', fullName: 'Sarah Jenkins' }]}
        onCancel={vi.fn()}
      />,
    )

    expect(screen.getByLabelText(/Employee ID/i)).toHaveValue('EMP-10005')
    expect(screen.getByLabelText(/Employee ID/i)).toHaveAttribute('readonly')
    expect(screen.getByLabelText(/Department/i)).toHaveValue('Software Engineering')
    expect(screen.getByLabelText(/Department/i)).toHaveAttribute('readonly')
    expect(screen.getByLabelText(/Assigned Approver/i)).toHaveValue('Sarah Jenkins')
    expect(screen.getByLabelText(/Assigned Approver/i)).toHaveAttribute('readonly')
    expect(screen.getByLabelText(/Required By Date/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Flow 2: Asset Request Automation/i).length).toBeGreaterThan(0)
    expect(screen.queryByLabelText(/Expedited Justification/i)).not.toBeInTheDocument()

    fireEvent.click(screen.getByLabelText(/Request Expedited Fulfillment/i))
    expect(screen.getByLabelText(/Expedited Justification/i)).toBeInTheDocument()
  })
})
