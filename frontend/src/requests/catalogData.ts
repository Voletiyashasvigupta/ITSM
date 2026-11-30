export interface CatalogField {
  name: string
  label: string
  type: 'text' | 'textarea' | 'select' | 'date' | 'checkbox' | 'reference' | 'number'
  required: boolean
  options?: string[]
  defaultValue?: string
  placeholder?: string
  helperText?: string
}

export interface CatalogServiceItem {
  id: string
  name: string
  category: 'Hardware & Workstation Equipment' | 'Access' | 'Cloud & Security' | 'Software & Enterprise Licensing'
  description: string
  longDescription: string
  eligibility: string
  sla: string
  estimatedCost?: string
  iconType: 'laptop' | 'cloud' | 'software' | 'key' | 'phone' | 'device' | 'desktop'
  fields: CatalogField[]
}

export const CATALOG_CATEGORIES = [
  'All Categories',
  'Hardware & Workstation Equipment',
  'Access',
  'Cloud & Security',
  'Software & Enterprise Licensing',
] as const

export const ALL_17_SERVICES: CatalogServiceItem[] = [
  // ----------------------------------------------------
  // 1. Hardware & Workstation Equipment
  // ----------------------------------------------------
  {
    id: 'developer-workstation',
    name: 'Developer Workstation & Laptop',
    category: 'Hardware & Workstation Equipment',
    description: 'High-performance MacBook Pro M3 or ThinkPad P1 workstation with pre-loaded dev tools.',
    longDescription:
      'Engineered specifically for software engineers, data scientists, and DevOps practitioners. Comes equipped with 32GB RAM, 1TB NVMe SSD, enterprise Docker Desktop, Git, and selected IDE environments.',
    eligibility: 'Full-time Software Engineering, DevOps, and Data Platform employees with manager approval.',
    sla: '2 Business Days',
    estimatedCost: 'Standard IT Allocation',
    iconType: 'laptop',
    fields: [
      {
        name: 'modelPreference',
        label: 'Hardware Model Preference',
        type: 'select',
        required: true,
        options: ['Apple MacBook Pro 16" (M3 Pro, 36GB)', 'Apple MacBook Pro 14" (M3 Pro, 18GB)', 'Lenovo ThinkPad P1 Gen 6 (Intel i7, 32GB)', 'Dell Precision 5570 (Intel i7, 32GB)'],
        defaultValue: 'Apple MacBook Pro 16" (M3 Pro, 36GB)',
      },
      {
        name: 'primaryIDE',
        label: 'Primary Development Environment',
        type: 'select',
        required: true,
        options: ['IntelliJ IDEA Ultimate', 'VS Code Enterprise', 'GoLand', 'PyCharm Professional'],
        defaultValue: 'IntelliJ IDEA Ultimate',
      },
      {
        name: 'deliveryLocation',
        label: 'Delivery Office Location / Desk',
        type: 'text',
        required: true,
        placeholder: 'e.g. San Francisco HQ, Floor 4, Desk 412 or Remote Home Address',
      },
      {
        name: 'justification',
        label: 'Business Justification',
        type: 'textarea',
        required: true,
        placeholder: 'Specify project assignment, client engagements, or refresh justification...',
      },
    ],
  },
  {
    id: 'standard-laptop',
    name: 'Standard Laptop (Lenovo Carbon X1)',
    category: 'Hardware & Workstation Equipment',
    description: 'Lightweight Lenovo ThinkPad Carbon X1 for general business and operations workflows.',
    longDescription:
      'Enterprise standard laptop designed for banking operations, business analysts, project management, and corporate staff. Equipped with Intel Core i5, 16GB RAM, 512GB SSD, Windows 11 Enterprise, and full Office 365.',
    eligibility: 'All active corporate employees.',
    sla: '24 - 48 Hours',
    estimatedCost: 'Standard IT Allocation',
    iconType: 'laptop',
    fields: [
      {
        name: 'osPreference',
        label: 'Operating System',
        type: 'select',
        required: true,
        options: ['Windows 11 Enterprise (Default)', 'Ubuntu LTS Enterprise'],
        defaultValue: 'Windows 11 Enterprise (Default)',
      },
      {
        name: 'deliveryLocation',
        label: 'Delivery Office Location',
        type: 'text',
        required: true,
        placeholder: 'e.g. Tower A, Floor 2, Ops Wing',
      },
      {
        name: 'justification',
        label: 'Business Justification',
        type: 'textarea',
        required: true,
        placeholder: 'Reason for laptop allocation or scheduled upgrade...',
      },
    ],
  },
  {
    id: 'dev-laptop-pc',
    name: 'Development Laptop (PC - Dell XPS 13)',
    category: 'Hardware & Workstation Equipment',
    description: 'Compact ultra-portable Dell XPS 13 for traveling engineers and technical leads.',
    longDescription:
      'Ultra-thin form factor with high computing performance. Includes Intel Core i7, 32GB LPDDR5x RAM, FHD+ anti-glare display, and dual Thunderbolt 4 ports.',
    eligibility: 'Technical Leads, Solution Architects, and frequent business travelers.',
    sla: '2 - 3 Business Days',
    estimatedCost: 'Standard IT Allocation',
    iconType: 'laptop',
    fields: [
      {
        name: 'ramSize',
        label: 'Memory Configuration',
        type: 'select',
        required: true,
        options: ['16GB LPDDR5x', '32GB LPDDR5x'],
        defaultValue: '32GB LPDDR5x',
      },
      {
        name: 'deliveryLocation',
        label: 'Delivery Address',
        type: 'text',
        required: true,
        placeholder: 'Office desk or registered home address',
      },
      {
        name: 'justification',
        label: 'Business Justification',
        type: 'textarea',
        required: true,
        placeholder: 'Describe role travel frequency or computing need...',
      },
    ],
  },
  {
    id: 'new-hire-bundle',
    name: 'New Employee Equipment Bundle',
    category: 'Hardware & Workstation Equipment',
    description: 'Complete workspace starter pack: laptop, dual monitors, dock, keyboard, and badge.',
    longDescription:
      'End-to-end onboarding package configured and ready before the new employee day 1 start. Includes chosen enterprise laptop, universal USB-C docking station, dual 27-inch 4K IPS monitors, wireless keyboard/mouse combo, and building smart badge.',
    eligibility: 'Hiring managers and HR business partners onboarding new employees.',
    sla: '3 Business Days Prior to Start Date',
    estimatedCost: 'Department Onboarding Budget',
    iconType: 'desktop',
    fields: [
      {
        name: 'newHireName',
        label: 'New Hire Full Name',
        type: 'text',
        required: true,
        placeholder: 'e.g. Jane Doe',
      },
      {
        name: 'startDate',
        label: 'Official Start Date',
        type: 'date',
        required: true,
      },
      {
        name: 'workTrack',
        label: 'Role Classification',
        type: 'select',
        required: true,
        options: ['Software Engineering (MacBook Pro + Dual 4K)', 'Operations / Finance (ThinkPad + Dual 24")', 'Design / Creative (Mac Studio / M3 Pro + Color Calibrated Display)'],
        defaultValue: 'Software Engineering (MacBook Pro + Dual 4K)',
      },
      {
        name: 'shippingAddress',
        label: 'Office Location / Remote Shipping Address',
        type: 'textarea',
        required: true,
        placeholder: 'Full address including recipient phone number for courier delivery...',
      },
    ],
  },
  {
    id: 'asset-purchase',
    name: 'Asset Purchase (Monitors & Peripherals)',
    category: 'Hardware & Workstation Equipment',
    description: 'Request ergonomic peripherals, high-resolution monitors, webcams, and accessories.',
    longDescription:
      'Procure hardware accessories for home office or corporate desk setups. Includes 27" and 32" 4K USB-C monitors, noise-canceling headsets, mechanical keyboards, ergonomic vertical mice, and 4K conference webcams.',
    eligibility: 'All active employees needing peripheral upgrades or replacements.',
    sla: '2 - 4 Business Days',
    estimatedCost: 'Manager Cost Center Approval',
    iconType: 'desktop',
    fields: [
      {
        name: 'assetCategory',
        label: 'Peripherals Category',
        type: 'select',
        required: true,
        options: ['Dell UltraSharp 27" 4K USB-C Monitor', 'Jabra Evolve2 65 Noise-Canceling Headset', 'Logitech MX Master 3S + MX Mechanical Keyboard', 'Anker 4K B600 Video Bar / Webcam', 'Universal Thunderbolt 4 Docking Station'],
        defaultValue: 'Dell UltraSharp 27" 4K USB-C Monitor',
      },
      {
        name: 'quantity',
        label: 'Quantity',
        type: 'select',
        required: true,
        options: ['1', '2'],
        defaultValue: '1',
      },
      {
        name: 'justification',
        label: 'Ergonomic or Project Justification',
        type: 'textarea',
        required: true,
        placeholder: 'Explain why this accessory is needed for daily work...',
      },
    ],
  },
  {
    id: 'macbook-power-adapter',
    name: 'MacBook Air Power Adapter',
    category: 'Hardware & Workstation Equipment',
    description: 'Replacement Apple 70W USB-C compact power adapter and braided MagSafe 3 cable.',
    longDescription:
      'Original Apple fast-charging power supply compatible with MacBook Air and MacBook Pro 14-inch laptops. Includes 2-meter braided USB-C to MagSafe 3 charging cable.',
    eligibility: 'Employees with active Apple corporate laptops.',
    sla: 'Same Day / Next Day',
    estimatedCost: 'Zero Cost (Standard Replacement)',
    iconType: 'device',
    fields: [
      {
        name: 'reason',
        label: 'Replacement Reason',
        type: 'select',
        required: true,
        options: ['Lost / Damaged Cable or Adapter', 'Secondary Adapter for Remote Work', 'Defective Charging'],
        defaultValue: 'Secondary Adapter for Remote Work',
      },
      {
        name: 'deliveryLocation',
        label: 'Delivery Location',
        type: 'text',
        required: true,
        placeholder: 'e.g. IT Kiosk Floor 3 or Home Delivery',
      },
    ],
  },
  {
    id: 'lenovo-power-adapter',
    name: 'Lenovo ThinkPad Power Adapter - 135W',
    category: 'Hardware & Workstation Equipment',
    description: 'Replacement Lenovo 135W Slim-tip / USB-C AC adapter for ThinkPad workstations.',
    longDescription:
      'High-output Lenovo power adapter designed for power-hungry ThinkPad P-Series and T-Series laptops. Ensures full GPU/CPU performance without battery discharge under load.',
    eligibility: 'Employees with active Lenovo ThinkPad corporate laptops.',
    sla: 'Same Day / Next Day',
    estimatedCost: 'Zero Cost (Standard Replacement)',
    iconType: 'device',
    fields: [
      {
        name: 'connectorType',
        label: 'Adapter Connector Type',
        type: 'select',
        required: true,
        options: ['USB-C Power Delivery (100W/135W)', 'Lenovo Slim-Tip (Yellow Rectangular)'],
        defaultValue: 'USB-C Power Delivery (100W/135W)',
      },
      {
        name: 'deliveryLocation',
        label: 'Pickup / Delivery Location',
        type: 'text',
        required: true,
        placeholder: 'e.g. Tech Stop Desk, Tower 2',
      },
    ],
  },
  {
    id: 'pixel-4a',
    name: 'Google Pixel Mobile Device',
    category: 'Hardware & Workstation Equipment',
    description: 'Corporate mobile handset for on-call engineers, QA testing, and mobile banking verification.',
    longDescription:
      'Enterprise-managed Android device enrolled in Google Android Enterprise Mobile Device Management (MDM). Configured for secure access to corporate MFA tokens, internal test builds, and communication tools.',
    eligibility: 'On-call production engineers, Mobile QA team, and authorized managers.',
    sla: '2 Business Days',
    estimatedCost: 'Department Telecom Allocation',
    iconType: 'phone',
    fields: [
      {
        name: 'purpose',
        label: 'Primary Usage Purpose',
        type: 'select',
        required: true,
        options: ['Mobile Banking App QA & Compatibility Testing', 'Production On-Call Pager & Emergency Response', 'Client Communications'],
        defaultValue: 'Production On-Call Pager & Emergency Response',
      },
      {
        name: 'simOption',
        label: 'Carrier Connectivity',
        type: 'select',
        required: true,
        options: ['Corporate Unlimited eSIM (AT&T / Verizon)', 'Wi-Fi Only (Test Lab Device)'],
        defaultValue: 'Corporate Unlimited eSIM (AT&T / Verizon)',
      },
      {
        name: 'justification',
        label: 'Business Justification',
        type: 'textarea',
        required: true,
        placeholder: 'State on-call rotation schedule or testing requirements...',
      },
    ],
  },
  {
    id: 'telephone-extension',
    name: 'Telephone Extension (IP 560 Phone)',
    category: 'Hardware & Workstation Equipment',
    description: 'Dedicated Polycom / Cisco desk IP phone and corporate DID direct extension.',
    longDescription:
      'Voice over IP (VoIP) hardware desk phone with Gigabit Ethernet passthrough, multi-line support, enterprise directory integration, and direct dial extension.',
    eligibility: 'Customer support agents, trading floor personnel, and facilities coordinators.',
    sla: '24 Hours',
    estimatedCost: 'Zero Cost (Facilities Infrastructure)',
    iconType: 'phone',
    fields: [
      {
        name: 'extensionType',
        label: 'Extension Allocation Type',
        type: 'select',
        required: true,
        options: ['New Direct Inward Dialing (DID) Number', 'Port Existing Extension to New Desk'],
        defaultValue: 'New Direct Inward Dialing (DID) Number',
      },
      {
        name: 'deskLocation',
        label: 'Desk Port Identifier / Location',
        type: 'text',
        required: true,
        placeholder: 'e.g. Bldg B, Floor 1, Port RJ45-128',
      },
    ],
  },

  // ----------------------------------------------------
  // 2. Cloud & Security
  // ----------------------------------------------------
  {
    id: 'cloud-db-access',
    name: 'Cloud & Database Access Grant',
    category: 'Cloud & Security',
    description: 'Request IAM credentials for AWS, Google Cloud, and read-replica MySQL databases.',
    longDescription:
      'Provides role-based access control (RBAC) privileges across Northstar Bank cloud infrastructure. Supports temporary privilege elevation, read-only analytics access, and developer staging cluster permissions.',
    eligibility: 'Engineering, Platform, Data Analytics, and DevOps team members.',
    sla: '4 Business Hours',
    estimatedCost: 'Zero Cost',
    iconType: 'cloud',
    fields: [
      {
        name: 'cloudProvider',
        label: 'Target Cloud Environment',
        type: 'select',
        required: true,
        options: ['AWS Commercial (Staging/Dev VPC)', 'Google Cloud Platform (BigQuery/Data Platform)', 'Azure Enterprise Active Directory', 'Internal Core MySQL Read-Replicas'],
        defaultValue: 'AWS Commercial (Staging/Dev VPC)',
      },
      {
        name: 'accessLevel',
        label: 'Permission Scope',
        type: 'select',
        required: true,
        options: ['Read-Only Analyst', 'Developer / Operator (Deploy to Staging)', 'Full Admin / Power User (Elevated Approval Required)'],
        defaultValue: 'Developer / Operator (Deploy to Staging)',
      },
      {
        name: 'duration',
        label: 'Access Duration',
        type: 'select',
        required: true,
        options: ['Permanent (Role-Based)', '90 Days Temporary', '30 Days Temporary', '24 Hours Emergency'],
        defaultValue: 'Permanent (Role-Based)',
      },
      {
        name: 'justification',
        label: 'Security & Business Justification',
        type: 'textarea',
        required: true,
        placeholder: 'Detail Jira ticket, architectural purpose, or data query requirements...',
      },
    ],
  },
  // ----------------------------------------------------
  // 3. Access
  // ----------------------------------------------------
  {
    id: 'vpn-access',
    name: 'VPN & Remote Access Gateway',
    category: 'Access',
    description: 'Zero-trust network access (ZTNA) profile and hardware security token enrollment.',
    longDescription:
      'Enables high-security encrypted tunnel into Northstar banking intranets from remote locations. Includes posture check validation, Cisco AnyConnect / Cloudflare Access client enrollment, and push MFA certificate issuance.',
    eligibility: 'All remote, hybrid, and traveling employees.',
    sla: '2 Hours (Automated Provisioning)',
    estimatedCost: 'Zero Cost',
    iconType: 'key',
    fields: [
      {
        name: 'gatewayRegion',
        label: 'Primary Gateway Region',
        type: 'select',
        required: true,
        options: ['US-East (New York / DC Gateway)', 'US-West (San Francisco / Oregon Gateway)', 'EMEA (London Gateway)', 'APAC (Singapore / Tokyo Gateway)'],
        defaultValue: 'US-East (New York / DC Gateway)',
      },
      {
        name: 'deviceType',
        label: 'Connecting Device',
        type: 'select',
        required: true,
        options: ['Corporate Issued Laptop (Encrypted & MDM Enrolled)', 'Secondary Corporate Tablet / Mobile'],
        defaultValue: 'Corporate Issued Laptop (Encrypted & MDM Enrolled)',
      },
      {
        name: 'justification',
        label: 'Remote Work Reason',
        type: 'textarea',
        required: true,
        placeholder: 'e.g. Approved hybrid schedule, remote contractor, or business travel...',
      },
    ],
  },
  {
    id: 'database-access',
    name: 'Database Access (Production & Staging)',
    category: 'Access',
    description: 'Direct SQL query permissions, schema credentials, or read-only replica access.',
    longDescription:
      'Security-audited connection grants for MariaDB, MySQL, and PostgreSQL databases supporting banking core microservices. Sessions are logged with complete data-masking compliance.',
    eligibility: 'Backend Engineers, Database Administrators, and Senior QA Leads.',
    sla: '8 Business Hours (Security Audit Required)',
    estimatedCost: 'Zero Cost',
    iconType: 'cloud',
    fields: [
      {
        name: 'databaseCluster',
        label: 'Target Database Cluster',
        type: 'select',
        required: true,
        options: ['northstar_core_banking (Staging)', 'northstar_incident_service (Staging)', 'northstar_auth (Staging)', 'Production Read-Only Analytics Replica'],
        defaultValue: 'northstar_core_banking (Staging)',
      },
      {
        name: 'schemaPermissions',
        label: 'Permission Level',
        type: 'select',
        required: true,
        options: ['SELECT Only (Read-Only)', 'SELECT / INSERT / UPDATE (Dev / Test Staging Only)', 'DDL Schema Migration (Dev Only)'],
        defaultValue: 'SELECT Only (Read-Only)',
      },
      {
        name: 'justification',
        label: 'Compliance & Audit Justification',
        type: 'textarea',
        required: true,
        placeholder: 'List reason for direct DB access, ticket numbers, and tables to query...',
      },
    ],
  },
  {
    id: 'role-delegation',
    name: 'Role Delegation & Group Rights',
    category: 'Access',
    description: 'Delegate managerial approval authority or assign group functional privileges.',
    longDescription:
      'Grants temporary or permanent role delegation within organizational departments. Allows designated delegates to approve service catalog requests, change requests, and incident assignments during manager out-of-office windows.',
    eligibility: 'Team Leads, Managers, and Department Directors.',
    sla: '4 Hours',
    estimatedCost: 'Zero Cost',
    iconType: 'key',
    fields: [
      {
        name: 'delegateTo',
        label: 'Delegate User (Full Name or Email)',
        type: 'text',
        required: true,
        placeholder: 'e.g. alex.chen@northstar.local',
      },
      {
        name: 'delegationScope',
        label: 'Delegation Scope',
        type: 'select',
        required: true,
        options: ['ITSM Service Catalog Approvals Only', 'Change Advisory Board (CAB) Voting Rights', 'Full Department Administrative Delegation'],
        defaultValue: 'ITSM Service Catalog Approvals Only',
      },
      {
        name: 'expiryDate',
        label: 'Delegation Expiration Date',
        type: 'date',
        required: true,
      },
      {
        name: 'justification',
        label: 'Reason for Delegation',
        type: 'textarea',
        required: true,
        placeholder: 'e.g. Out of office annual leave, maternity cover, or project co-management...',
      },
    ],
  },
  {
    id: 'email-alias',
    name: 'Request Corporate Email Alias',
    category: 'Access',
    description: 'Set up departmental email distribution list, team mailbox, or vanity alias.',
    longDescription:
      'Configures corporate email aliases or shared distribution lists in Exchange Online / Microsoft 365. Supports automated forwarding, team reply-as permissions, and spam filtering policies.',
    eligibility: 'All active employees.',
    sla: '4 Business Hours',
    estimatedCost: 'Zero Cost',
    iconType: 'cloud',
    fields: [
      {
        name: 'requestedAlias',
        label: 'Desired Email Address / Alias',
        type: 'text',
        required: true,
        placeholder: 'e.g. devops-core@northstar.local or payments-team@northstar.local',
      },
      {
        name: 'mailboxType',
        label: 'Mailbox Architecture',
        type: 'select',
        required: true,
        options: ['Shared Mailbox (Multi-user delegate access)', 'Distribution List (Broadcast to group members)', 'Personal Secondary Alias'],
        defaultValue: 'Shared Mailbox (Multi-user delegate access)',
      },
      {
        name: 'members',
        label: 'Group Members / Forwarding Recipients',
        type: 'textarea',
        required: true,
        placeholder: 'List email addresses separated by commas...',
      },
    ],
  },
  {
    id: 'password-reset',
    name: 'Password & Credential Reset',
    category: 'Access',
    description: 'Unlock enterprise accounts, reset MFA tokens, or update Active Directory passwords.',
    longDescription:
      'Assistance with account lockouts, expired domain credentials, loss of 2FA authentication devices, or corporate portal access resumption.',
    eligibility: 'All employees and contractors.',
    sla: 'Instant Self-Service / 15 Minutes Helpdesk',
    estimatedCost: 'Zero Cost',
    iconType: 'key',
    fields: [
      {
        name: 'issueType',
        label: 'Lockout / Credential Issue',
        type: 'select',
        required: true,
        options: ['Account Locked Out (Too Many Attempts)', 'Expired Active Directory Password', 'Lost Phone / Reset MFA Authenticator App', 'Temporary Access Code Needed'],
        defaultValue: 'Account Locked Out (Too Many Attempts)',
      },
      {
        name: 'verificationPhone',
        label: 'Registered Phone Number for SMS Code',
        type: 'text',
        required: true,
        placeholder: '+1 (555) 000-0000',
      },
    ],
  },

  // ----------------------------------------------------
  // 3. Software & Enterprise Licensing
  // ----------------------------------------------------
  {
    id: 'enterprise-software-license',
    name: 'Enterprise Software License',
    category: 'Software & Enterprise Licensing',
    description: 'Named license assignment for Tableau, IntelliJ Ultimate, Figma, and Slack Enterprise.',
    longDescription:
      'Assigns a managed SaaS license seat through Northstar single sign-on (SSO). Unlocks premium enterprise features, shared project workspaces, and prioritized vendor support.',
    eligibility: 'Designers, Engineers, Analysts, and Product Managers based on job code.',
    sla: '4 Business Hours',
    estimatedCost: 'Department SaaS Budget',
    iconType: 'software',
    fields: [
      {
        name: 'softwareProduct',
        label: 'Select Software Application',
        type: 'select',
        required: true,
        options: ['JetBrains IntelliJ IDEA Ultimate', 'Figma Enterprise Design & FigJam', 'Tableau Desktop & Creator License', 'Postman Enterprise API Suite', 'Slack Enterprise Grid Dedicated Seat'],
        defaultValue: 'JetBrains IntelliJ IDEA Ultimate',
      },
      {
        name: 'licenseTerm',
        label: 'License Term',
        type: 'select',
        required: true,
        options: ['Annual Seat (Default)', 'Project Duration (6 Months)', 'Evaluation Trial (30 Days)'],
        defaultValue: 'Annual Seat (Default)',
      },
      {
        name: 'justification',
        label: 'Business Justification',
        type: 'textarea',
        required: true,
        placeholder: 'Describe tools required for current deliverables or design sprints...',
      },
    ],
  },
  {
    id: 'software-installation',
    name: 'Standard Software Installation',
    category: 'Software & Enterprise Licensing',
    description: 'Automated software deployment to managed macOS or Windows workstations.',
    longDescription:
      'Silently provisions pre-packaged, security-vetted software applications onto corporate laptops via Jamf Pro or Microsoft Intune endpoint managers.',
    eligibility: 'All active workstations registered in MDM.',
    sla: '2 Hours (Automated Endpoint Push)',
    estimatedCost: 'Zero Cost',
    iconType: 'software',
    fields: [
      {
        name: 'softwarePackage',
        label: 'Software Package',
        type: 'select',
        required: true,
        options: ['Docker Desktop Enterprise', 'Node.js LTS & Yarn / PNPM Toolchain', 'PostgreSQL pgAdmin 4 & DBeaver Pro', 'Wireshark & Network Analyzer Tools', 'Notion Desktop Client'],
        defaultValue: 'Docker Desktop Enterprise',
      },
      {
        name: 'deviceHostname',
        label: 'Computer Asset Tag / Hostname',
        type: 'text',
        required: true,
        placeholder: 'e.g. NSB-MBP-9842 or System Serial Number',
      },
      {
        name: 'justification',
        label: 'Justification / Project Need',
        type: 'textarea',
        required: true,
        placeholder: 'Reason for software deployment...',
      },
    ],
  },
  {
    id: 'adobe-acrobat-pro',
    name: 'Adobe Acrobat Pro License',
    category: 'Software & Enterprise Licensing',
    description: 'PDF editing, document redaction, e-signatures, and form generation license.',
    longDescription:
      'Adobe Creative Cloud Acrobat Pro license with enterprise cloud storage. Enables legal document editing, optical character recognition (OCR), sensitive data redaction, and Adobe Sign integration.',
    eligibility: 'Finance, Legal, HR, and Operations employees.',
    sla: '2 Hours',
    estimatedCost: '$14 / month (Internal Chargeback)',
    iconType: 'software',
    fields: [
      {
        name: 'primaryFunction',
        label: 'Primary Usage Need',
        type: 'select',
        required: true,
        options: ['Contract Redaction & Legal Compliance', 'Document Signing & Form Creation', 'Financial Audit Report Annotation'],
        defaultValue: 'Contract Redaction & Legal Compliance',
      },
      {
        name: 'justification',
        label: 'Business Justification',
        type: 'textarea',
        required: true,
        placeholder: 'Describe weekly PDF editing tasks...',
      },
    ],
  },
  {
    id: 'cisco-jabber-softphone',
    name: 'Cisco Jabber Softphone & Telephony',
    category: 'Software & Enterprise Licensing',
    description: 'VoIP softphone client for making and receiving corporate calls from laptops.',
    longDescription:
      'Connects your laptop directly to Cisco Unified Communications Manager (CUCM). Enables HD voice calling, visual voicemail, contact sync, and call forwarding without requiring a hardware desk phone.',
    eligibility: 'All corporate employees with voice communication duties.',
    sla: '4 Business Hours',
    estimatedCost: 'Zero Cost',
    iconType: 'phone',
    fields: [
      {
        name: 'platform',
        label: 'Operating System Platform',
        type: 'select',
        required: true,
        options: ['macOS Client', 'Windows 11 Client', 'iOS / Android Mobile Client'],
        defaultValue: 'macOS Client',
      },
      {
        name: 'featuresNeeded',
        label: 'Telephony Features',
        type: 'select',
        required: true,
        options: ['Standard Internal Extension Calling', 'International Outbound Long Distance', 'Call Center Hunt Group Queue'],
        defaultValue: 'Standard Internal Extension Calling',
      },
      {
        name: 'justification',
        label: 'Business Justification',
        type: 'textarea',
        required: true,
        placeholder: 'Reason for softphone configuration...',
      },
    ],
  },
]
