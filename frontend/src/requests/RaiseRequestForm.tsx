import React, { useState } from 'react'
import {
  Box,
  Typography,
  Paper,
  Button,
  Chip,
  TextField,
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  FormControlLabel,
  Checkbox,
  FormHelperText,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Divider,
  CircularProgress,
} from '@mui/material'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import AssignmentTurnedInRounded from '@mui/icons-material/AssignmentTurnedInRounded'
import PersonRounded from '@mui/icons-material/PersonRounded'
import AccessTimeRounded from '@mui/icons-material/AccessTimeRounded'
import EditRounded from '@mui/icons-material/EditRounded'
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import SyncRounded from '@mui/icons-material/SyncRounded'
import AddShoppingCartRounded from '@mui/icons-material/AddShoppingCartRounded'
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded'
import type { PortalUser } from '../auth/AuthContext'
import { resolveRequestWorkflowMeta, SERVICE_NOW_CAT_ITEM_IDS, type CatalogServiceItem } from './catalogData'

export interface SubmissionResult {
  id: string
  requestNumber: string
  serviceName: string
  requesterId?: string
  requestedForId?: string
  status: string
  serviceNowNumber?: string | null
  createdAt: string
}

export interface RaiseRequestFormProps {
  service: CatalogServiceItem
  user: PortalUser
  approvers: Array<{ id: string; fullName: string; role?: string; email?: string }>
  onCancel: () => void
  onNavigate?: (page: string) => void
  onSubmit?: (formData: any) => Promise<SubmissionResult | any>
}

const SERVICE_NOW_ASSET_ITEMS: Record<string, string> = {
  'Standard 24-inch Monitor': '1d7e0b51186a1d001017ed13c02bccd6',
  'Standard 22-inch Monitor': '3022c182d52d3904c602d97466d5a6b1',
  'Plantronics Wideband Headset': '381cc3dd182a1d001017ed13c02bccce',
  'Wireless Keyboard and Mouse': '729166dc47d20950f53d37d2846d434a',
}

const DEFAULT_ASSET_ITEM_VALUES: Record<string, { configuration: string; unitCost: string }> = {
  'Standard 24-inch Monitor': { configuration: 'Standard', unitCost: '249.00' },
  'Standard 22-inch Monitor': { configuration: 'Standard', unitCost: '189.00' },
  'Plantronics Wideband Headset': { configuration: 'Ergonomic configuration', unitCost: '129.00' },
  'Wireless Keyboard and Mouse': { configuration: 'Standard', unitCost: '79.00' },
}

const DEPARTMENT_LABELS: Record<string, string> = {
  IT: 'IT',
  SOFTWARE_ENGINEERING: 'Software Engineering',
  SALES: 'Sales',
  ADMINISTRATION: 'Administration',
  HUMAN_RESOURCES: 'Human Resources',
  FINANCE: 'Finance',
  FACILITIES: 'Facilities',
  OPERATIONS: 'Operations',
  CUSTOMER_SUPPORT: 'Customer Support',
  LEGAL: 'Legal',
  OTHER: 'IT',
}

const resolveDepartmentByRole = (user: PortalUser): string => {
  if (user.department && DEPARTMENT_LABELS[user.department]) {
    return DEPARTMENT_LABELS[user.department]
  }
  const roleUpper = (user.role || '').toUpperCase()
  const allRoles = new Set([roleUpper, ...(user.roles || []).map((r) => r.toUpperCase())])
  if (allRoles.has('MANAGER_ADMIN') || allRoles.has('ADMIN')) return 'Administration'
  if (
    allRoles.has('ASSET_MANAGER') ||
    allRoles.has('ASSET_TECHNICIAN') ||
    allRoles.has('ITSM_ANALYST') ||
    allRoles.has('ITSM_MANAGER') ||
    allRoles.has('CHANGE_MANAGER')
  ) {
    return 'IT'
  }
  if (allRoles.has('MANAGER')) return 'Operations'
  return 'Software Engineering'
}

const ASSET_MODEL_SUGGESTIONS: Record<string, string[]> = {
  Laptop: ['Standard Laptop', 'Apple MacBook Pro 16', 'Lenovo ThinkPad X1 Carbon'],
  Desktop: ['Dell OptiPlex 7010', 'Apple Mac Studio'],
  Monitor: ['Standard 24" Monitor', 'Standard 22" Monitor', 'Dell UltraSharp 27"'],
  Keyboard: ['Wireless Keyboard and Mouse', 'Microsoft Wired Keyboard'],
  Mouse: ['Wireless Keyboard and Mouse', 'Logitech Wireless Mouse'],
  Headset: ['Plantronics Wideband Headset', 'Logitech USB Headset'],
}

const deriveAssetTypeFromCart = (productName: string): string => {
  const lower = (productName || '').toLowerCase()
  if (lower.includes('monitor')) return 'Monitor'
  if (lower.includes('headset')) return 'Headset'
  if (lower.includes('keyboard')) return 'Keyboard'
  if (lower.includes('mouse')) return 'Mouse'
  if (lower.includes('laptop')) return 'Laptop'
  return 'Monitor'
}

export const RaiseRequestForm: React.FC<RaiseRequestFormProps> = ({
  service,
  user,
  approvers,
  onCancel,
  onNavigate,
  onSubmit,
}) => {
  const isAssetPurchase = service.id === 'asset-purchase'
  const isAssetRequest = service.id === 'asset-request'
  const todayIso = new Date().toISOString().slice(0, 10)
  const defaultFutureIso = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  const products = service.fields.find((field) => field.name === 'assetCategory')?.options ?? []
  const [cart, setCart] = useState<Array<{ id: number; product: string; configuration: string; quantity: number; unitCost: string; serviceNowItemId: string }>>([])
  const [nextCartId, setNextCartId] = useState(1)
  const initialProduct = products[0] ?? ''
  const initialDefaults = DEFAULT_ASSET_ITEM_VALUES[initialProduct] ?? { configuration: '', unitCost: '' }
  const [cartDraft, setCartDraft] = useState({
    product: initialProduct,
    configuration: initialDefaults.configuration,
    quantity: 1,
    unitCost: initialDefaults.unitCost,
  })
  const cartTotal = cart.reduce((sum, item) => sum + item.quantity * (Number(item.unitCost) || 0), 0)
  // Step state: 'edit' | 'review'
  const [step, setStep] = useState<'edit' | 'review'>('edit')

  // Initialize dynamic field answers with user profile & role-assigned read-only attributes
  const userDeptLabel = resolveDepartmentByRole(user)
  const fixedEmployeeId = user.employeeId || 'EMP-10005'
  const fixedEmployeeName = user.fullName || user.username
  const initialFields: Record<string, any> = {}
  service.fields.forEach((f) => {
    if (f.type === 'checkbox') {
      initialFields[f.name] = f.defaultValue === 'true' || f.defaultValue === '1'
    } else if (f.name === 'employeeId') {
      initialFields[f.name] = fixedEmployeeId
    } else if (f.name === 'employeeName') {
      initialFields[f.name] = fixedEmployeeName
    } else if (f.name === 'department') {
      initialFields[f.name] = userDeptLabel
    } else if (f.name === 'requiredDate') {
      initialFields[f.name] = defaultFutureIso
    } else {
      initialFields[f.name] = f.defaultValue || ''
    }
  })

  const hasDistinctManager = Boolean(user.managerId && user.managerId !== user.id)
  const fallbackNamedApprover = approvers.find(
    (candidate) => candidate.id !== user.id && Boolean(candidate.fullName && candidate.fullName.trim()),
  )
  const eligibleApprover = hasDistinctManager
    ? approvers.find((candidate) => candidate.id === user.managerId) ?? {
        id: user.managerId!,
        fullName: user.managerName || fallbackNamedApprover?.fullName || 'Assigned Personal Manager',
      }
    : fallbackNamedApprover
  const defaultApproverId = eligibleApprover?.id ?? 'ADMIN_TRIAGE'
  const defaultApproverName = eligibleApprover?.fullName || user.managerName || user.fullName || 'Manager Approver'

  const [fieldValues, setFieldValues] = useState<Record<string, any>>(initialFields)
  const [urgency, setUrgency] = useState<string>('3 - Moderate')
  const selectedApproverId = defaultApproverId
  const [specialInstructions, setSpecialInstructions] = useState<string>('')
  const [errorMsg, setErrorMsg] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submissionResult, setSubmissionResult] = useState<SubmissionResult | null>(null)
  const [successModalOpen, setSuccessModalOpen] = useState(false)

  const handleFieldChange = (name: string, value: any) => {
    if (name === 'employeeId' || name === 'employeeName' || name === 'department') return
    setFieldValues((prev) => ({ ...prev, [name]: value }))
    if (errorMsg) setErrorMsg('')
  }

  // Validate form inputs before advancing to review
  const handleProceedToReview = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')

    // Validate mandatory fields (skipping inactive conditional fields)
    for (const f of service.fields) {
      if (isAssetPurchase && ['assetCategory', 'quantity'].includes(f.name)) continue
      if (f.dependsOn && fieldValues[f.dependsOn.field] !== f.dependsOn.equals) continue
      if (f.required) {
        const val = fieldValues[f.name]
        if (val === undefined || val === null || (typeof val === 'string' && !val.trim())) {
          setErrorMsg(`Please complete required field: "${f.label}"`)
          return
        }
      }
      if (f.type === 'date' && fieldValues[f.name] && String(fieldValues[f.name]) < todayIso && f.name === 'requiredDate') {
        setErrorMsg(`"${f.label}" cannot be in the past.`)
        return
      }
    }
    if (isAssetRequest && (!fieldValues.quantity || Number(fieldValues.quantity) < 1)) {
      setErrorMsg('Quantity must be at least 1.')
      return
    }
    if (isAssetPurchase && cart.length === 0) {
      setErrorMsg('Add at least one product to your cart before continuing.')
      return
    }
    if (isAssetPurchase && cart.some((item) => !item.configuration || !Number.isFinite(Number(item.unitCost)) || Number(item.unitCost) < 0)) {
      setErrorMsg('Choose a configuration and enter a valid estimated unit cost for every cart item.')
      return
    }

    setStep('review')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Real submission handler: sends validated request data to the backend API,
  // creates a persistent record, generates a unique REQ number, and triggers ServiceNow sync.
  const handleConfirmSubmit = async () => {
    if (submitting) return // Prevent duplicate submissions

    setSubmitting(true)
    setErrorMsg('')
    try {
      const chosenApprover = approvers.find((a) => a.id === selectedApproverId)
      const workflowMeta = resolveRequestWorkflowMeta(service.name, {
        ...fieldValues,
        ...(isAssetPurchase ? { estimatedBudget: cartTotal.toFixed(2) } : {}),
      })
      const serializedVariables: Record<string, string> = {}
      Object.entries(fieldValues).forEach(([k, v]) => {
        if (v !== undefined && v !== null && String(v) !== '') {
          serializedVariables[k] = String(v)
        }
      })
      const payload = {
        serviceName: service.name,
        category: service.category,
        justification:
          specialInstructions ||
          fieldValues['businessJustification'] ||
          fieldValues['reason'] ||
          fieldValues['justification'] ||
          `Service request for ${service.name}`,
        specialInstructions,
        urgency,
        approverId: selectedApproverId,
        approverName: chosenApprover?.fullName || user.managerName || 'Manager',
        deliveryLocation: fieldValues['deliveryLocation'] || fieldValues['deskLocation'] || fieldValues['shippingAddress'] || 'Corporate HQ Floor 2',
        variables: {
          ...serializedVariables,
          ...(isAssetPurchase ? {
            cartItems: JSON.stringify(cart),
            assetCategory: cart[0]?.product ?? '',
            assetType: deriveAssetTypeFromCart(cart[0]?.product ?? ''),
            assetModel: cart.map((item) => `${item.product} — ${item.configuration} (x${item.quantity})`).join('; '),
            quantity: String(cart.reduce((sum, item) => sum + item.quantity, 0)),
            estimatedBudget: cartTotal.toFixed(2),
            employeeId: user.employeeId || 'EMP-10005',
            department: userDeptLabel,
            cat_item: cart[0]?.serviceNowItemId || '',
          } : {}),
          ...(isAssetRequest ? {
            employee_id: serializedVariables.employeeId || user.employeeId || 'EMP-10005',
            employee_name: serializedVariables.employeeName || user.fullName,
            asset_type: serializedVariables.assetType || 'Laptop',
            asset_model: serializedVariables.assetModel || '',
            business_justification: serializedVariables.businessJustification || '',
            required_date: serializedVariables.requiredDate || defaultFutureIso,
            cat_item: SERVICE_NOW_CAT_ITEM_IDS['Asset Request'],
          } : {}),
          ...(workflowMeta.serviceNowCatItemId ? { cat_item: workflowMeta.serviceNowCatItemId } : {}),
          reason:
            fieldValues['businessJustification'] ||
            fieldValues['reason'] ||
            fieldValues['justification'] ||
            specialInstructions ||
            `Standard business request for ${service.name}`,
          urgency,
          approverId: selectedApproverId,
          approverName: chosenApprover?.fullName || user.managerName || 'Manager',
          username: user.username,
          email: user.email,
          requesterName: user.fullName,
          deliveryLocation: fieldValues['deliveryLocation'] || fieldValues['deskLocation'] || fieldValues['shippingAddress'] || 'Corporate HQ Floor 2',
        },
      }

      let res: any = null
      if (onSubmit) {
        res = await onSubmit(payload)
      }
      if (res) {
        setSubmissionResult({
          id: res.id || res.backendId || 'REQ',
          requestNumber: res.requestNumber || res.number || res.id,
          serviceName: res.serviceName || service.name,
          requesterId: res.requesterId || user.id,
          requestedForId: res.requestedForId || user.id,
          status: (res.status || 'PENDING_APPROVAL').replace(/_/g, ' '),
          serviceNowNumber: res.serviceNowNumber || res.servicenowReqNumber || res.externalId || null,
          createdAt: res.createdAt || new Date().toISOString(),
        })
        setSuccessModalOpen(true)
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to submit service request to the backend. Please check your network connection and retry.')
    } finally {
      setSubmitting(false)
    }
  }

  const chosenApprover = approvers.find((a) => a.id === selectedApproverId)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* Breadcrumb Navigation */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Button
          size="small"
          startIcon={<ArrowBackRounded />}
          onClick={step === 'review' ? () => setStep('edit') : onCancel}
          sx={{ textTransform: 'none', fontWeight: 600, color: '#64748b' }}
        >
          {step === 'review' ? 'Back to Edit' : 'Cancel & Return'}
        </Button>
        <Typography sx={{ color: '#cbd5e1' }}>/</Typography>
        <Typography sx={{ fontSize: 13, color: '#94a3b8' }}>{service.name}</Typography>
        <Typography sx={{ color: '#cbd5e1' }}>/</Typography>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
          {step === 'review' ? 'Review Request Information' : 'Raise Request Form'}
        </Typography>
      </Box>

      {/* Service Context Header Banner */}
      <Paper
        elevation={0}
        sx={{
          p: 2.5,
          borderRadius: 2.5,
          bgcolor: '#f8fafc',
          border: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 2,
        }}
      >
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a' }}>
              {step === 'review' ? 'Review Request: ' : 'Raise Request: '} {service.name}
            </Typography>
            <Chip
              label={service.category}
              size="small"
              sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#e2e8f0', color: '#334155' }}
            />
          </Box>
          <Typography variant="body2" sx={{ color: '#64748b' }}>
            {step === 'review'
              ? 'Please verify all specifications and routing details below before submitting.'
              : 'Complete the required variables below. You will be able to review all details before submission.'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Chip
            icon={<AccessTimeRounded sx={{ fontSize: '14px !important' }} />}
            label={`Expected SLA: ${service.sla}`}
            sx={{ fontWeight: 700, bgcolor: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0' }}
          />
        </Box>
      </Paper>

      {/* STEP 1: FORM INPUT */}
      {step === 'edit' && (
        <Box component="form" onSubmit={handleProceedToReview}>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' }, gap: 3 }}>
            {/* Left Column: Form Inputs */}
            <Paper
              elevation={0}
              sx={{
                p: 3.5,
                borderRadius: 2.5,
                bgcolor: '#ffffff',
                border: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
              }}
            >
              {errorMsg && (
                <Alert severity="error" sx={{ borderRadius: 2 }}>
                  {errorMsg}
                </Alert>
              )}

              {/* Dynamic Service-Specific Fields */}
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 800, color: '#0f172a', mb: 2 }}>
                  1. Dynamic Service Variables
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2.5 }}>
                  {isAssetPurchase && (
                    <Paper variant="outlined" sx={{ p: 2.5, mb: 2.5, borderRadius: 2.5, borderColor: '#dbeafe', bgcolor: '#f8fbff' }}>
                      <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 1 }}>
                        <AddShoppingCartRounded color="primary" /> Build your equipment cart
                      </Typography>
                      <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5, mb: 2 }}>
                        Select products and configurations, set quantities, and enter estimated unit costs. The cart total is routed through the assigned approver workflow.
                      </Typography>
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '2fr 2fr 1fr 1fr auto' }, gap: 1.5, alignItems: 'center' }}>
                        <FormControl fullWidth size="small">
                          <InputLabel id="cart-product-label">Product</InputLabel>
                          <Select labelId="cart-product-label" label="Product" value={cartDraft.product} onChange={(e) => {
                            const nextProduct = e.target.value
                            const nextDefaults = DEFAULT_ASSET_ITEM_VALUES[nextProduct] ?? { configuration: '', unitCost: '' }
                            setCartDraft((draft) => ({ ...draft, product: nextProduct, configuration: nextDefaults.configuration, unitCost: nextDefaults.unitCost }))
                          }}>
                            {products.map((product) => <MenuItem key={product} value={product}>{product}</MenuItem>)}
                          </Select>
                        </FormControl>
                        <FormControl fullWidth size="small">
                          <InputLabel id="cart-config-label">Configuration</InputLabel>
                          <Select labelId="cart-config-label" label="Configuration" value={cartDraft.configuration} onChange={(e) => setCartDraft((draft) => ({ ...draft, configuration: e.target.value }))}>
                            {['Standard', 'Ergonomic configuration', 'USB-C / Thunderbolt configuration', 'High-resolution / performance configuration'].map((configuration) => <MenuItem key={configuration} value={configuration}>{configuration}</MenuItem>)}
                          </Select>
                        </FormControl>
                        <TextField size="small" type="number" label="Quantity" slotProps={{ htmlInput: { min: 1, step: 1 } }} value={cartDraft.quantity} onChange={(e) => setCartDraft((draft) => ({ ...draft, quantity: Math.max(1, Number.parseInt(e.target.value, 10) || 1) }))} />
                        <TextField size="small" type="number" label="Est. unit cost (USD)" slotProps={{ htmlInput: { min: 0, step: '0.01' } }} value={cartDraft.unitCost} onChange={(e) => setCartDraft((draft) => ({ ...draft, unitCost: e.target.value }))} />
                        <Button variant="contained" startIcon={<AddShoppingCartRounded />} disabled={!cartDraft.product || !cartDraft.configuration || !SERVICE_NOW_ASSET_ITEMS[cartDraft.product] || cartDraft.unitCost === '' || Number(cartDraft.unitCost) < 0} onClick={() => {
                          setCart((items) => [...items, { ...cartDraft, id: nextCartId, serviceNowItemId: SERVICE_NOW_ASSET_ITEMS[cartDraft.product] }])
                          setNextCartId((id) => id + 1)
                          const nextDefaults = DEFAULT_ASSET_ITEM_VALUES[cartDraft.product] ?? { configuration: '', unitCost: '' }
                          setCartDraft((draft) => ({ ...draft, configuration: nextDefaults.configuration, quantity: 1, unitCost: nextDefaults.unitCost }))
                        }}>Add item</Button>
                      </Box>
                      {cart.length > 0 && <Box sx={{ mt: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
                        {cart.map((item) => <Box key={item.id} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, p: 1.5, bgcolor: '#fff', border: '1px solid #e2e8f0', borderRadius: 2 }}>
                          <Box><Typography sx={{ fontWeight: 700, fontSize: 13 }}>{item.product}</Typography><Typography sx={{ color: '#64748b', fontSize: 12 }}>{item.configuration} · Qty {item.quantity} · ${Number(item.unitCost).toFixed(2)} each</Typography></Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Typography sx={{ fontWeight: 800 }}>${(item.quantity * Number(item.unitCost)).toFixed(2)}</Typography><Button aria-label="Remove item" color="error" onClick={() => setCart((items) => items.filter((entry) => entry.id !== item.id))}><DeleteOutlineRounded /></Button></Box>
                        </Box>)}
                        <Typography sx={{ textAlign: 'right', fontWeight: 800, fontSize: 16 }}>Estimated total: ${cartTotal.toFixed(2)} USD</Typography>
                      </Box>}
                    </Paper>
                  )}
                  {service.fields
                    .filter((field) => (!isAssetPurchase || !['assetCategory', 'quantity'].includes(field.name))
                      && (!field.dependsOn || fieldValues[field.dependsOn.field] === field.dependsOn.equals))
                    .map((field) => (
                    <Box
                      key={field.name}
                      sx={{
                        gridColumn:
                          field.type === 'textarea' || field.type === 'checkbox'
                            ? { xs: '1', sm: '1 / span 2' }
                            : 'auto',
                      }}
                    >
                      {field.type === 'select' ? (
                        <FormControl fullWidth size="small">
                          <InputLabel id={`label-${field.name}`}>
                            {field.label} {field.required && '*'}
                          </InputLabel>
                          <Select
                            labelId={`label-${field.name}`}
                            label={`${field.label} ${field.required ? '*' : ''}`}
                            value={fieldValues[field.name] || ''}
                            onChange={(e) => handleFieldChange(field.name, e.target.value)}
                          >
                            {field.options?.map((opt) => (
                              <MenuItem key={opt} value={opt}>
                                {opt}
                              </MenuItem>
                            ))}
                          </Select>
                          {field.helperText && (
                            <FormHelperText sx={{ color: '#64748b' }}>{field.helperText}</FormHelperText>
                          )}
                        </FormControl>
                      ) : field.type === 'textarea' ? (
                        <TextField
                          fullWidth
                          size="small"
                          multiline
                          rows={3}
                          label={`${field.label} ${field.required ? '*' : ''}`}
                          placeholder={field.placeholder}
                          helperText={field.helperText}
                          value={fieldValues[field.name] || ''}
                          onChange={(e) => handleFieldChange(field.name, e.target.value)}
                        />
                      ) : field.type === 'checkbox' ? (
                        <Box sx={{ p: 1, border: '1px solid #e2e8f0', borderRadius: 2 }}>
                          <FormControlLabel
                            control={
                              <Checkbox
                                checked={Boolean(fieldValues[field.name])}
                                onChange={(e) => handleFieldChange(field.name, e.target.checked)}
                              />
                            }
                            label={
                              <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>
                                {field.label} {field.required && '*'}
                              </Typography>
                            }
                          />
                          {field.helperText && (
                            <Typography sx={{ fontSize: 11, color: '#64748b', ml: 4 }}>
                              {field.helperText}
                            </Typography>
                          )}
                        </Box>
                      ) : field.type === 'number' ? (
                        <TextField
                          fullWidth
                          size="small"
                          type="number"
                          label={`${field.label} ${field.required ? '*' : ''}`}
                          placeholder={field.placeholder}
                          helperText={field.helperText}
                          slotProps={{ htmlInput: { min: 1, step: 1 } }}
                          value={fieldValues[field.name] || ''}
                          onChange={(e) => handleFieldChange(field.name, e.target.value)}
                        />
                      ) : (
                        <>
                          <TextField
                            fullWidth
                            size="small"
                            type={field.type === 'date' ? 'date' : 'text'}
                            label={`${field.label} ${field.required ? '*' : ''}`}
                            placeholder={field.placeholder}
                            helperText={field.helperText}
                            value={fieldValues[field.name] || ''}
                            onChange={(e) => handleFieldChange(field.name, e.target.value)}
                            sx={field.readOnly ? {
                              '& .MuiInputBase-root': { bgcolor: '#f8fafc', color: '#334155', fontWeight: 600 },
                            } : undefined}
                            slotProps={{
                              input: field.readOnly ? { readOnly: true } : undefined,
                              inputLabel: field.type === 'date' ? { shrink: true } : undefined,
                              htmlInput: field.type === 'date' && field.name === 'requiredDate' ? { min: todayIso } : undefined,
                            }}
                          />
                          {isAssetRequest && field.name === 'assetModel' && (
                            <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mt: 1 }}>
                              {(ASSET_MODEL_SUGGESTIONS[fieldValues.assetType || 'Laptop'] || []).map((modelOpt) => (
                                <Chip
                                  key={modelOpt}
                                  size="small"
                                  label={modelOpt}
                                  variant={fieldValues.assetModel === modelOpt ? 'filled' : 'outlined'}
                                  color={fieldValues.assetModel === modelOpt ? 'primary' : 'default'}
                                  onClick={() => handleFieldChange('assetModel', modelOpt)}
                                  sx={{ fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
                                />
                              ))}
                            </Box>
                          )}
                        </>
                      )}
                    </Box>
                  ))}
                </Box>
              </Box>

              {/* Standard ITSM Workflow Attributes */}
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 800, color: '#0f172a', mb: 2 }}>
                  2. Priority & Approver Routing
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2.5 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="urgency-label">Request Urgency</InputLabel>
                    <Select
                      labelId="urgency-label"
                      label="Request Urgency"
                      value={urgency}
                      onChange={(e) => setUrgency(e.target.value)}
                    >
                      <MenuItem value="1 - Critical">1 - Critical (System Down / Work Blocked)</MenuItem>
                      <MenuItem value="2 - High">2 - High (Impending Project Deadline)</MenuItem>
                      <MenuItem value="3 - Moderate">3 - Moderate (Standard Business Timeline)</MenuItem>
                      <MenuItem value="4 - Low">4 - Low (Informational / Future Need)</MenuItem>
                    </Select>
                  </FormControl>

                  <TextField
                    fullWidth
                    size="small"
                    label="Assigned Approver"
                    value={defaultApproverName}
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                    helperText="Read-only: Automatically assigned approver name for your request"
                    sx={{
                      '& .MuiInputBase-root': { bgcolor: '#f8fafc', fontWeight: 600 },
                      '& .MuiFormHelperText-root': { color: '#059669', fontWeight: 600 },
                    }}
                  />

                  <Box sx={{ gridColumn: { xs: '1', sm: '1 / span 2' } }}>
                    <TextField
                      fullWidth
                      size="small"
                      multiline
                      rows={2}
                      label="Special Instructions or Delivery Notes (Optional)"
                      placeholder="e.g. Please coordinate delivery with facility receptionist..."
                      value={specialInstructions}
                      onChange={(e) => setSpecialInstructions(e.target.value)}
                    />
                  </Box>
                </Box>
              </Box>

              {/* Form Action Buttons */}
              <Box sx={{ pt: 2, borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
                <Button
                  variant="outlined"
                  onClick={onCancel}
                  sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 2 }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="contained"
                  endIcon={<AssignmentTurnedInRounded />}
                  sx={{
                    bgcolor: '#0284c7',
                    '&:hover': { bgcolor: '#0369a1' },
                    textTransform: 'none',
                    fontWeight: 800,
                    borderRadius: 2,
                    px: 3.5,
                  }}
                >
                  Review Request Information
                </Button>
              </Box>
            </Paper>

            {/* Right Column: Requester Verification & Summary */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              <Paper elevation={0} sx={{ p: 3, borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #e2e8f0' }}>
                <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                  <PersonRounded sx={{ color: '#0284c7' }} /> Requester Profile
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  <Box>
                    <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>FULL NAME</Typography>
                    <Typography sx={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>{user.fullName}</Typography>
                  </Box>
                  <Box>
                    <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>CORPORATE EMAIL</Typography>
                    <Typography sx={{ fontSize: 13, color: '#334155' }}>{user.email}</Typography>
                  </Box>
                  <Box>
                    <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>EMPLOYEE ID</Typography>
                    <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>
                      {user.employeeId || 'EMP-10005'}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>DEPARTMENT</Typography>
                    <Typography sx={{ fontSize: 13, color: '#334155' }}>
                      {user.department?.replaceAll('_', ' ') || 'Software Engineering'}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>REPORTS TO (MANAGER)</Typography>
                    <Typography sx={{ fontSize: 13, color: '#334155' }}>
                      {user.managerName || 'Sarah Jenkins'}
                    </Typography>
                  </Box>
                </Box>
              </Paper>

              {(() => {
                const liveMeta = resolveRequestWorkflowMeta(service.name, {
                  ...fieldValues,
                  ...(isAssetPurchase ? { estimatedBudget: cartTotal.toFixed(2) } : {}),
                })
                return (
                  <Paper elevation={0} sx={{ p: 2.5, borderRadius: 2.5, bgcolor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <Typography sx={{ fontWeight: 800, fontSize: 13, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <InfoOutlined sx={{ fontSize: 16, color: '#0284c7' }} /> Live Workflow Routing
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: '#334155' }}>
                      <strong>Flow:</strong> {liveMeta.flowShortLabel}
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: liveMeta.autoApproved ? '#059669' : '#b45309', fontWeight: 700 }}>
                      {liveMeta.autoApproved
                        ? `Policy Auto-Approved (${liveMeta.autoApprovalReason})`
                        : liveMeta.requiresManagerReviewGate
                        ? `Stock & Dept Check → Auto-Approve + Manager Review Gate, or Manual Approval (${defaultApproverName})`
                        : `Approval: ${defaultApproverName} + ${liveMeta.approverGroup}`}
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: '#475569' }}>
                      <strong>Fulfillment Team:</strong> {liveMeta.fulfillmentGroup}
                    </Typography>
                    <Typography sx={{ fontSize: 11, color: '#64748b', lineHeight: 1.45, mt: 0.5 }}>
                      Upon confirmation, your request enters the lifecycle tracker, persists in Northstar DB, and syncs to ServiceNow.
                    </Typography>
                  </Paper>
                )
              })()}
            </Box>
          </Box>
        </Box>
      )}

      {/* STEP 2: REVIEW REQUEST INFORMATION */}
      {step === 'review' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {errorMsg && (
            <Alert severity="error" sx={{ borderRadius: 2 }}>
              {errorMsg}
            </Alert>
          )}

          <Alert severity="info" sx={{ borderRadius: 2 }}>
            Please review the entered specifications below. If any detail needs modification, click <strong>Edit Form Details</strong>. Once confirmed, your ticket will be created.
          </Alert>

          <Paper elevation={0} sx={{ p: 3.5, borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #e2e8f0' }}>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 2 }}>
              Request Summary & Specifications
            </Typography>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
              {/* General Service Attributes */}
              <Box sx={{ p: 2, borderRadius: 2, bgcolor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#0284c7', textTransform: 'uppercase' }}>
                  Target Service
                </Typography>
                <Box>
                  <Typography sx={{ fontSize: 11, color: '#64748b' }}>SERVICE NAME</Typography>
                  <Typography sx={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>{service.name}</Typography>
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 11, color: '#64748b' }}>CATEGORY</Typography>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>{service.category}</Typography>
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 11, color: '#64748b' }}>FULFILLMENT SLA</Typography>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#059669' }}>{service.sla}</Typography>
                </Box>
              </Box>

              {/* Requester & Routing */}
              <Box sx={{ p: 2, borderRadius: 2, bgcolor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#0284c7', textTransform: 'uppercase' }}>
                  Routing & Approvals
                </Typography>
                <Box>
                  <Typography sx={{ fontSize: 11, color: '#64748b' }}>REQUESTED FOR</Typography>
                  <Typography sx={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>{user.fullName} ({user.email})</Typography>
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 11, color: '#64748b' }}>DESIGNATED MANAGER APPROVER</Typography>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                    {chosenApprover?.fullName || user.managerName || 'Manager Admin'}
                  </Typography>
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 11, color: '#64748b' }}>REQUEST URGENCY</Typography>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>{urgency}</Typography>
                </Box>
              </Box>
            </Box>

            <Divider sx={{ my: 3 }} />

            {isAssetPurchase && <Box sx={{ mb: 3 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, color: '#0f172a', mb: 1.5 }}>Shopping Cart</Typography>
              {cart.map((item) => <Box key={item.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 1, borderBottom: '1px solid #e2e8f0' }}>
                <Typography sx={{ fontSize: 13 }}>{item.product} · {item.configuration} · Qty {item.quantity}</Typography>
                <Typography sx={{ fontSize: 13, fontWeight: 700 }}>${(item.quantity * Number(item.unitCost)).toFixed(2)}</Typography>
              </Box>)}
              <Typography sx={{ textAlign: 'right', fontWeight: 800, mt: 1 }}>Estimated total: ${cartTotal.toFixed(2)} USD</Typography>
            </Box>}

            {/* Submitted Form Variables */}
            <Typography variant="subtitle1" sx={{ fontWeight: 800, color: '#0f172a', mb: 2 }}>
              Configured Dynamic Variables
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
              {service.fields
                .filter((field) => (!isAssetPurchase || !['assetCategory', 'quantity'].includes(field.name))
                  && (!field.dependsOn || fieldValues[field.dependsOn.field] === field.dependsOn.equals))
                .map((field) => {
                const val = fieldValues[field.name]
                return (
                  <Box key={field.name} sx={{ p: 2, borderRadius: 2, bgcolor: '#ffffff', border: '1px solid #e2e8f0' }}>
                    <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>
                      {field.label.toUpperCase()}
                    </Typography>
                    <Typography sx={{ fontSize: 14, fontWeight: 600, color: '#0f172a', mt: 0.5 }}>
                      {typeof val === 'boolean' ? (val ? 'Yes' : 'No') : val || <em style={{ color: '#94a3b8' }}>None specified</em>}
                    </Typography>
                  </Box>
                )
              })}
            </Box>

            {specialInstructions && (
              <Box sx={{ mt: 2.5, p: 2, borderRadius: 2, bgcolor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>
                  SPECIAL INSTRUCTIONS / DELIVERY NOTES
                </Typography>
                <Typography sx={{ fontSize: 13, color: '#334155', mt: 0.5 }}>
                  {specialInstructions}
                </Typography>
              </Box>
            )}

            {/* Actions */}
            <Box sx={{ pt: 3, mt: 3, borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
              <Button
                variant="outlined"
                startIcon={<EditRounded />}
                onClick={() => setStep('edit')}
                disabled={submitting}
                sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
              >
                Edit Form Details
              </Button>
              <Box sx={{ display: 'flex', gap: 2 }}>
                <Button
                  variant="outlined"
                  onClick={onCancel}
                  disabled={submitting}
                  sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 2 }}
                >
                  Cancel
                </Button>
                <Button
                  variant="contained"
                  disabled={submitting}
                  startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <CheckCircleOutlineRounded />}
                  onClick={handleConfirmSubmit}
                  sx={{
                    bgcolor: '#0284c7',
                    '&:hover': { bgcolor: '#0369a1' },
                    textTransform: 'none',
                    fontWeight: 800,
                    borderRadius: 2,
                    px: 3.5,
                  }}
                >
                  {submitting ? 'Creating Request…' : 'Confirm & Submit Request'}
                </Button>
              </Box>
            </Box>
          </Paper>
        </Box>
      )}

      {/* REAL SUCCESSFUL SUBMISSION DIALOG */}
      <Dialog
        open={successModalOpen}
        onClose={() => setSuccessModalOpen(false)}
        maxWidth="sm"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: 3, p: 1 } } }}
      >
        <DialogTitle sx={{ fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <CheckCircleRounded sx={{ color: '#16a34a', fontSize: 28 }} />
          Service Request Submitted Successfully
        </DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, pt: 1 }}>
          <Typography variant="body1" sx={{ color: '#334155' }}>
            Your request for <strong>{submissionResult?.serviceName || service.name}</strong> has been created and persisted.
          </Typography>

          <Box
            sx={{
              p: 2.5,
              borderRadius: 2.5,
              bgcolor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              display: 'flex',
              flexDirection: 'column',
              gap: 1.5,
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#166534', letterSpacing: 0.5 }}>
                  REQUEST NUMBER
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 800, color: '#15803d' }}>
                  {submissionResult?.requestNumber}
                </Typography>
              </Box>
              <Chip
                label={submissionResult?.status || 'PENDING APPROVAL'}
                color={submissionResult?.status?.includes('APPROVED') ? 'success' : 'warning'}
                sx={{ fontWeight: 800, fontSize: 11 }}
              />
            </Box>

            {submissionResult?.serviceNowNumber ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pt: 1, borderTop: '1px solid #dcfce7' }}>
                <SyncRounded sx={{ color: '#059669', fontSize: 18 }} />
                <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#059669' }}>
                  ServiceNow Ticket: {submissionResult.serviceNowNumber} (Synchronized)
                </Typography>
              </Box>
            ) : (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pt: 1, borderTop: '1px solid #dcfce7' }}>
                <InfoOutlined sx={{ color: '#0369a1', fontSize: 16 }} />
                <Typography sx={{ fontSize: 12, color: '#0369a1', fontWeight: 600 }}>
                  Recorded in Northstar ITSM database · Dispatched to approval queue
                </Typography>
              </Box>
            )}
          </Box>

          <Box sx={{ p: 2, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0' }}>
            <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b', mb: 1 }}>
              PERSISTED TICKET SPECIFICATIONS
            </Typography>
            <Typography sx={{ fontSize: 13, color: '#334155' }}>
              • <strong>Service:</strong> {service.name} ({service.category})
            </Typography>
            <Typography sx={{ fontSize: 13, color: '#334155' }}>
              • <strong>Requester:</strong> {user.fullName} ({user.email})
            </Typography>
            <Typography sx={{ fontSize: 13, color: '#334155' }}>
              • <strong>Designated Approver:</strong> {chosenApprover?.fullName || user.managerName || 'Manager'}
            </Typography>
            <Typography sx={{ fontSize: 13, color: '#334155' }}>
              • <strong>Urgency:</strong> {urgency}
            </Typography>
            <Typography sx={{ fontSize: 13, color: '#334155' }}>
              • <strong>Expected SLA:</strong> {service.sla}
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2.5, borderTop: '1px solid #f1f5f9', gap: 1.5 }}>
          <Button
            variant="outlined"
            onClick={() => {
              setSuccessModalOpen(false)
              if (onNavigate) onNavigate('Service Catalog')
              else onCancel()
            }}
            sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 2 }}
          >
            Browse Service Catalog
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              setSuccessModalOpen(false)
              if (onNavigate) onNavigate('Requests')
              else onCancel()
            }}
            sx={{ bgcolor: '#0284c7', textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
          >
            Go to My Requests
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
