"""Generate ServiceNow_8_Workflows_Setup_Guide.pdf using headless Chrome/Edge."""
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
HTML_PATH = os.path.join(ROOT, "scratch", "workflow_guide.html")
PDF_PATH = os.path.join(ROOT, "ServiceNow_8_Workflows_Setup_Guide.pdf")

HTML = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Northstar ITSM - ServiceNow 8 Workflows Fast-Build Guide</title>
<style>
  @page {
    size: A4;
    margin: 1.2cm 1.2cm 1.4cm 1.2cm;
    @bottom-right {
      content: "Page " counter(page) " of " counter(pages);
      font-size: 7.5pt;
      color: #64748b;
    }
    @bottom-left {
      content: "Northstar ITSM · ServiceNow PDI 8 Workflows Fast-Build Guide";
      font-size: 7.5pt;
      color: #64748b;
    }
  }

  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #0f172a;
    font-size: 8.8pt;
    line-height: 1.45;
    margin: 0;
    padding: 0;
  }

  h1 { font-size: 19pt; margin: 0 0 6pt 0; color: #0f2d5e; font-weight: 800; }
  h2 {
    font-size: 12.5pt;
    margin: 14pt 0 6pt 0;
    padding-bottom: 3pt;
    border-bottom: 1.5pt solid #cbd5e1;
    color: #0f2d5e;
  }
  h3 { font-size: 10pt; margin: 8pt 0 3pt 0; color: #0f766e; }
  p { margin: 0 0 5pt 0; }
  ul, ol { margin: 2pt 0 6pt 0; padding-left: 16pt; }
  li { margin-bottom: 2.5pt; }

  .page-break { page-break-after: always; }
  .avoid-break { page-break-inside: avoid; }

  .hero {
    background: linear-gradient(135deg, #0f2d5e 0%, #1d4ed8 100%);
    color: #ffffff;
    padding: 20pt 22pt;
    border-radius: 8pt;
    margin-bottom: 12pt;
  }
  .hero-badge {
    display: inline-block;
    background: rgba(255,255,255,0.2);
    color: #ffffff;
    padding: 2pt 9pt;
    border-radius: 999px;
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 0.7px;
    text-transform: uppercase;
    margin-bottom: 8pt;
  }
  .hero h1 { color: #ffffff; font-size: 20pt; margin-bottom: 4pt; }
  .hero p { color: #dbeafe; font-size: 9.5pt; margin: 0; }

  .kpi-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8pt;
    margin: 10pt 0 12pt 0;
  }
  .kpi {
    border: 1pt solid #cbd5e1;
    border-top: 3pt solid #1d4ed8;
    border-radius: 5pt;
    padding: 7pt 9pt;
    background: #f8fafc;
  }
  .kpi .num { font-size: 13pt; font-weight: 800; color: #0f2d5e; }
  .kpi .lbl { font-size: 7.2pt; color: #475569; font-weight: 600; text-transform: uppercase; }

  table {
    width: 100%;
    border-collapse: collapse;
    margin: 5pt 0 10pt 0;
    font-size: 7.9pt;
  }
  th, td {
    border: 0.6pt solid #cbd5e1;
    padding: 4pt 5.5pt;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #0f2d5e;
    color: #ffffff;
    font-weight: 700;
    font-size: 7.6pt;
    text-transform: uppercase;
    letter-spacing: 0.3px;
  }
  tr:nth-child(even) td { background: #f8fafc; }

  code {
    font-family: "Consolas", "Courier New", monospace;
    font-size: 7.6pt;
    background: #eef2ff;
    color: #1e3a8a;
    padding: 0.8pt 3pt;
    border-radius: 2.5pt;
    word-break: break-word;
  }
  pre {
    background: #0f172a;
    color: #e2e8f0;
    padding: 6pt 8pt;
    border-radius: 4pt;
    font-family: "Consolas", "Courier New", monospace;
    font-size: 7.4pt;
    margin: 3pt 0 6pt 0;
    white-space: pre-wrap;
  }

  .callout {
    background: #eff6ff;
    border-left: 3pt solid #2563eb;
    padding: 6pt 9pt;
    border-radius: 0 4pt 4pt 0;
    margin: 6pt 0 10pt 0;
    font-size: 8.2pt;
  }
  .callout-warn {
    background: #fffbeb;
    border-left: 3pt solid #d97706;
    padding: 6pt 9pt;
    border-radius: 0 4pt 4pt 0;
    margin: 6pt 0 10pt 0;
    font-size: 8.2pt;
  }

  .wf-card {
    border: 1pt solid #cbd5e1;
    border-radius: 6pt;
    margin-bottom: 10pt;
    overflow: hidden;
    page-break-inside: avoid;
  }
  .wf-head {
    background: #f1f5f9;
    border-bottom: 1pt solid #cbd5e1;
    padding: 6pt 10pt;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .wf-title { font-weight: 800; font-size: 10pt; color: #0f2d5e; }
  .wf-meta { display: flex; gap: 5pt; align-items: center; }
  .pill {
    display: inline-block;
    padding: 1.5pt 6pt;
    border-radius: 999px;
    font-size: 6.9pt;
    font-weight: 700;
    text-transform: uppercase;
  }
  .p-blue { background: #dbeafe; color: #1e40af; }
  .p-teal { background: #ccfbf1; color: #115e59; }
  .p-amber { background: #fef3c7; color: #92400e; }
  .p-purple { background: #ede9fe; color: #5b21b6; }
  .p-slate { background: #e2e8f0; color: #334155; }

  .wf-body { padding: 7pt 10pt; }
  .wf-grid {
    display: grid;
    grid-template-columns: 1fr 1.1fr;
    gap: 8pt;
    margin-bottom: 5pt;
  }
  .box {
    background: #f8fafc;
    border: 0.6pt solid #e2e8f0;
    border-radius: 4pt;
    padding: 5pt 7pt;
    font-size: 7.9pt;
  }
  .box-lbl {
    font-size: 6.8pt;
    font-weight: 800;
    color: #475569;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    margin-bottom: 2pt;
  }
  .steps-list {
    margin: 3pt 0 4pt 0;
    padding-left: 15pt;
    font-size: 8.1pt;
  }
  .steps-list li { margin-bottom: 2.5pt; }
  .wf-foot {
    background: #f8fafc;
    border-top: 0.6pt solid #e2e8f0;
    padding: 4pt 10pt;
    font-size: 7.6pt;
    color: #334155;
  }
  .check { display: inline-block; width: 9pt; height: 9pt; border: 1pt solid #475569; border-radius: 1.5pt; margin-right: 4pt; vertical-align: middle; }
</style>
</head>
<body>

<!-- PAGE 1: OVERVIEW & PRE-FLIGHT -->
<div class="hero">
  <div class="hero-badge">Fast-Build Operator Manual · ServiceNow Flow Designer</div>
  <h1>Northstar ITSM — 8 Workflows Setup Guide</h1>
  <p>Step-by-step instructions to build, activate, and wire all 8 ServiceNow Flow Designer workflows on a fresh PDI in ~45–60 minutes.</p>
</div>

<div class="kpi-row">
  <div class="kpi"><div class="num">8 Flows</div><div class="lbl">Flow Designer UI</div></div>
  <div class="kpi"><div class="num">4 Tables</div><div class="lbl">RITM · INC · PRB · CHG</div></div>
  <div class="kpi"><div class="num">~50 Min</div><div class="lbl">Total Build Time</div></div>
  <div class="kpi"><div class="num">Zero Guess</div><div class="lbl">Exact Field Values</div></div>
</div>

<h2>1. Master Inventory of All 8 Workflows</h2>
<p>Build these in the exact order listed so cross-table dependencies (e.g., Incident → Problem → Change) are ready when tested.</p>

<table>
  <thead>
    <tr>
      <th style="width:4%;">#</th>
      <th style="width:31%;">Exact Flow Name</th>
      <th style="width:14%;">Table / Trigger</th>
      <th style="width:10%;">Est. Time</th>
      <th style="width:24%;">Legacy sys_id (dev426011)</th>
      <th style="width:17%;">Code Files to Update</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>1</strong></td>
      <td>Northstar - Service Catalog Request Fulfillment</td>
      <td><code>sc_req_item</code><br>Service Catalog</td>
      <td>8 min</td>
      <td><code>2de5cb8e2fb817107528118a6fa4e345</code></td>
      <td><code>bind_catalog_items.py</code><br><code>bind_all_catalog.py</code></td>
    </tr>
    <tr>
      <td><strong>2</strong></td>
      <td>Northstar - Automated Incident Triage &amp; Routing</td>
      <td><code>incident</code><br>Created</td>
      <td>7 min</td>
      <td><code>eee5cb8e2fb817107528118a6fa4e3b0</code></td>
      <td><code>IncidentProxyController</code><br><code>IncidentLifecycleCard</code></td>
    </tr>
    <tr>
      <td><strong>3</strong></td>
      <td>Auto-Close Resolved Incident</td>
      <td><code>incident</code><br>Updated (State=6)</td>
      <td>4 min</td>
      <td><code>affdf58b2fb8db107528118a6fa4e35a</code></td>
      <td><code>IncidentProxyController</code><br><code>IncidentLifecycleCard</code></td>
    </tr>
    <tr>
      <td><strong>4</strong></td>
      <td>Auto-Create &amp; Link Problem</td>
      <td><code>incident</code> → <code>problem</code><br>Created / Updated</td>
      <td>6 min</td>
      <td><code>1edb73c32f7c1f107528118a6fa4e3e0</code></td>
      <td><code>IncidentLifecycleCard</code></td>
    </tr>
    <tr>
      <td><strong>5</strong></td>
      <td>Northstar - Problem Investigation &amp; Root Cause</td>
      <td><code>problem</code><br>Created</td>
      <td>6 min</td>
      <td><code>8d8a63022ffc17107528118a6fa4e3c7</code></td>
      <td><code>ProblemProxyController</code><br><code>ProblemLifecycleDialog</code></td>
    </tr>
    <tr>
      <td><strong>6</strong></td>
      <td>Auto-Resolve Incidents from Fixed Problem</td>
      <td><code>problem</code> → <code>incident</code><br>Updated (State=106)</td>
      <td>6 min</td>
      <td><code>f6c352532f309f107528118a6fa4e33d</code></td>
      <td><code>ProblemProxyController</code><br><code>ProblemLifecycleDialog</code></td>
    </tr>
    <tr>
      <td><strong>7</strong></td>
      <td>Create Normal Change from Problem Fix</td>
      <td><code>problem</code> → <code>change_request</code><br>Updated (RCA/Fix)</td>
      <td>7 min</td>
      <td><code>c71f7f4f2f7c1f107528118a6fa4e35f</code></td>
      <td><code>ProblemProxyController</code><br><code>ProblemLifecycleDialog</code></td>
    </tr>
    <tr>
      <td><strong>8</strong></td>
      <td>Northstar - Change Request CAB Approval Workflow</td>
      <td><code>change_request</code><br>Created</td>
      <td>8 min</td>
      <td><code>77e50f8e2fb817107528118a6fa4e385</code></td>
      <td><code>ChangeProxyController</code></td>
    </tr>
  </tbody>
</table>

<h2>2. Pre-Flight Checklist (Do This BEFORE Opening Flow Designer)</h2>
<div class="callout-warn">
  <strong>Time-Saver Rule:</strong> Script the prerequisites first via Table API (see <code>AGENTS.md</code> Sections 2–3). Flow Designer dropdowns will immediately show every Group, User, and Custom Field when you build the 8 flows.
</div>
<ol>
  <li><span class="check"></span><strong>Create Groups &amp; Roles</strong> (run <code>scratch/setup_groups_and_roles.py</code> updated for new PDI URL):<br>
    <code>Service Desk Tier 1</code>, <code>Identity &amp; Access Admin</code>, <code>Network Operations Lead</code>, <code>Hardware Support Specialist</code>, <code>Core Banking DBA</code>, <code>CAB Approval</code>, <code>Problem Analyzers</code> + org groups (<code>COMPANY_INFRASTRUCTURE</code>, <code>CORPORATE</code>, <code>GENERAL</code>, <code>MANAGEMENT</code>). Assign <code>itil</code> role to all support groups.</li>
  <li><span class="check"></span><strong>Create Users &amp; Group Memberships</strong>: Ensure <code>aarav</code> (Service Desk Tier 1), <code>rohan</code> (Network Operations Lead), <code>daniel</code> (Hardware Support Specialist), <code>neha</code> (Core Banking DBA), <code>sanchit</code> &amp; <code>sravanthi</code> (CAB Approval), <code>sarah.jenkins</code>, <code>alex.rivera</code>, and <code>admin</code> exist in <code>sys_user</code>.</li>
  <li><span class="check"></span><strong>Create 2 Custom Fields</strong> in <code>sys_dictionary</code> (or Form Designer):
    <ul>
      <li><code>change_request.u_cab_status</code> — Type: String (or Choice: <code>Pending</code>, <code>Approved</code>, <code>Rejected</code>), default: <code>Pending</code>.</li>
      <li><code>incident.u_problem_id</code> — Type: Reference → Table: <code>problem</code> (label: <em>Problem ID</em>).</li>
    </ul>
  </li>
  <li><span class="check"></span><strong>Create Business Rule</strong> <code>Northstar Sync Approval to Stage</code> on <code>sc_req_item</code> (<code>before</code> Insert + Update, <code>active=true</code>, <code>advanced=true</code>) so updating <code>approval</code> moves the read-only <code>stage</code> widget to <code>fulfillment</code> / <code>Request Cancelled</code>.</li>
  <li><span class="check"></span><strong>Open Flow Designer</strong>: All → <strong>Process Automation → Flow Designer</strong>. Always set <strong>Application = Global</strong> and <strong>Run As = System User</strong> for every flow below.</li>
  <li><span class="check"></span><strong>How to copy a flow's new <code>sys_id</code></strong>: After clicking <strong>Activate</strong>, click the <strong>⋯ (More Actions)</strong> menu → <strong>Copy sys_id</strong> (or run <code>scratch/list_northstar_flows.py</code>).</li>
</ol>

<div class="callout">
  <strong>Global UI Shortcut:</strong> For every flow, use <strong>Create New → Flow</strong>, enter the exact Name &amp; Description, click <strong>Properties → Run As → System User</strong>, build the steps, then click <strong>Save</strong> → <strong>Activate</strong>. Do <em>not</em> skip Activate — unpublished drafts never fire!
</div>

<div class="page-break"></div>

<!-- PAGE 2: WORKFLOWS 1, 2, 3 -->
<h2>3. Step-by-Step Build Instructions (Workflows 1–3)</h2>

<!-- FLOW 1 -->
<div class="wf-card">
  <div class="wf-head">
    <div class="wf-title">Workflow 1 · Northstar - Service Catalog Request Fulfillment</div>
    <div class="wf-meta"><span class="pill p-blue">sc_req_item</span><span class="pill p-slate">~8 min</span></div>
  </div>
  <div class="wf-body">
    <div class="wf-grid">
      <div class="box">
        <div class="box-lbl">Flow Properties</div>
        <strong>Name:</strong> <code>Northstar - Service Catalog Request Fulfillment</code><br>
        <strong>Application:</strong> Global · <strong>Run As:</strong> System User<br>
        <strong>Description:</strong> Manager approval, fulfillment routing, and completion tracking for Northstar Service Hub catalog orders.
      </div>
      <div class="box">
        <div class="box-lbl">Trigger</div>
        <strong>Type:</strong> <code>Service Catalog</code> (under Application triggers)<br>
        <em>This makes the flow selectable in <code>sc_cat_item.flow_designer_flow</code>.</em>
      </div>
    </div>
    <ol class="steps-list">
      <li><strong>Action → ServiceNow Core → Update Record</strong> (Record = <code>Trigger → Requested Item Record</code>):<br>
        Set <code>State = Open (1)</code>, <code>Approval = Requested</code>, <code>Stage = waiting_for_approval</code>.</li>
      <li><strong>Action → ServiceNow Core → Ask for Approval</strong> (Record = <code>Trigger → Requested Item Record</code>):<br>
        Approval Field = <code>approval</code> · Journal Field = <code>approval_history</code>.<br>
        Rules: <code>Approve</code> when <strong>Anyone approves</strong> → User = <code>Trigger → Requested Item Record → Request → Requested for → Manager</code> (fallback: <code>admin</code> / <code>sarah</code>).</li>
      <li><strong>Flow Logic → If</strong> (<code>Approval State</code> <strong>is</strong> <code>Approved</code>):
        <ul>
          <li><strong>Update Record</strong> (RITM): <code>State = Work in Progress (2)</code>, <code>Stage = fulfillment</code>, <code>Approval = Approved</code>, <code>Work notes = [AUTO-FULFILL] Approved. Routed to fulfillment group.</code></li>
          <li><strong>Create Catalog Task</strong> (<code>sc_task</code>): Requested item = <code>Trigger → Requested Item Record</code> · Short description = <code>Fulfill: [RITM → Short description]</code> · Assignment group = <code>Hardware Support Specialist</code> · <strong>Wait = true</strong>.</li>
          <li><strong>Update Record</strong> (RITM): <code>State = Closed Complete (3)</code>, <code>Stage = complete</code>, <code>Work notes = [AUTO-COMPLETE] Catalog task completed.</code></li>
        </ul>
      </li>
      <li><strong>Flow Logic → Else</strong> (Rejected):
        <ul>
          <li><strong>Update Record</strong> (RITM): <code>State = Closed Incomplete (4)</code>, <code>Stage = Request Cancelled</code>, <code>Approval = Rejected</code>, <code>Work notes = [AUTO-REJECT] Manager rejected request.</code></li>
        </ul>
      </li>
    </ol>
  </div>
  <div class="wf-foot">
    <strong>Post-Build:</strong> Save → <strong>Activate</strong> → Copy <code>sys_id</code> → Update <code>scratch/bind_catalog_items.py</code> &amp; <code>bind_all_catalog.py</code> and run to bind active <code>sc_cat_item</code> rows.
  </div>
</div>

<!-- FLOW 2 -->
<div class="wf-card">
  <div class="wf-head">
    <div class="wf-title">Workflow 2 · Northstar - Automated Incident Triage &amp; Routing</div>
    <div class="wf-meta"><span class="pill p-teal">incident</span><span class="pill p-slate">~7 min</span></div>
  </div>
  <div class="wf-body">
    <div class="wf-grid">
      <div class="box">
        <div class="box-lbl">Flow Properties</div>
        <strong>Name:</strong> <code>Northstar - Automated Incident Triage &amp; Routing</code><br>
        <strong>Application:</strong> Global · <strong>Run As:</strong> System User<br>
        <strong>Description:</strong> Automated incident priority calculation, Sev-1 detection, and dynamic group/lead routing.
      </div>
      <div class="box">
        <div class="box-lbl">Trigger</div>
        <strong>Type:</strong> Record → <strong>Created</strong><br>
        <strong>Table:</strong> <code>Incident [incident]</code><br>
        <strong>Condition:</strong> <code>Active is true</code> (Run: Always).
      </div>
    </div>
    <ol class="steps-list">
      <li><strong>Flow Logic → If</strong> (<code>Trigger → Incident Record → Assignment group</code> <strong>is empty</strong>):
        <ul>
          <li><strong>If</strong> <code>Category</code> <strong>is</strong> <code>Database</code> OR <code>Core Banking</code>: Update Record → <code>Assignment group = Core Banking DBA</code>, <code>Assigned to = neha</code>.</li>
          <li><strong>Else If</strong> <code>Category</code> <strong>is</strong> <code>Network</code>: Update Record → <code>Assignment group = Network Operations Lead</code>, <code>Assigned to = rohan</code>.</li>
          <li><strong>Else If</strong> <code>Category</code> <strong>is</strong> <code>Hardware</code>: Update Record → <code>Assignment group = Hardware Support Specialist</code>, <code>Assigned to = daniel</code>.</li>
          <li><strong>Else</strong>: Update Record → <code>Assignment group = Service Desk Tier 1</code>, <code>Assigned to = aarav</code>.</li>
        </ul>
      </li>
      <li><strong>Flow Logic → If</strong> (<code>Trigger → Incident Record → Priority</code> <strong>is</strong> <code>1 - Critical</code>):
        <ul>
          <li><strong>Update Record</strong> (Incident): <code>Work notes = [AUTO-TRIAGE] P1 Critical Major Outage detected. Escalated to assigned group lead immediately.</code></li>
          <li><em>(Optional)</em> <strong>Send Email</strong> / <strong>Log</strong>: Notify <code>Assignment group → Manager</code> of P1 incident.</li>
        </ul>
      </li>
      <li><strong>Flow Logic → Else</strong>:
        <ul>
          <li><strong>Update Record</strong> (Incident): <code>Work notes = [AUTO-TRIAGE] Incident triaged and routed to [Assignment group → Name].</code></li>
        </ul>
      </li>
    </ol>
  </div>
  <div class="wf-foot">
    <strong>Note:</strong> The literal tag <code>[AUTO-TRIAGE]</code> is parsed by <code>IncidentLifecycleCard.tsx</code> to mark Stage 2 complete. Copy <code>sys_id</code> → update <code>IncidentProxyController.java</code> line ~109 &amp; <code>IncidentLifecycleCard.tsx</code>.
  </div>
</div>

<!-- FLOW 3 -->
<div class="wf-card">
  <div class="wf-head">
    <div class="wf-title">Workflow 3 · Auto-Close Resolved Incident</div>
    <div class="wf-meta"><span class="pill p-teal">incident</span><span class="pill p-slate">~4 min</span></div>
  </div>
  <div class="wf-body">
    <div class="wf-grid">
      <div class="box">
        <div class="box-lbl">Flow Properties</div>
        <strong>Name:</strong> <code>Auto-Close Resolved Incident</code><br>
        <strong>Application:</strong> Global · <strong>Run As:</strong> System User<br>
        <strong>Description:</strong> Automatically transitions Resolved incidents to Closed with verification work note.
      </div>
      <div class="box">
        <div class="box-lbl">Trigger</div>
        <strong>Type:</strong> Record → <strong>Updated</strong><br>
        <strong>Table:</strong> <code>Incident [incident]</code><br>
        <strong>Condition:</strong> <code>State</code> <strong>changes to</strong> <code>Resolved (6)</code><br>
        <strong>Run Trigger:</strong> Once per state change.
      </div>
    </div>
    <ol class="steps-list">
      <li><em>(Optional for demo speed — omit Wait timer so <code>IncidentProxyController.waitForFlowCompletion()</code> catches completion within 6s!)</em></li>
      <li><strong>Action → ServiceNow Core → Update Record</strong> (Record = <code>Trigger → Incident Record</code>):
        <ul>
          <li><code>State = Closed (7)</code></li>
          <li><code>Active = false</code></li>
          <li><code>Work notes = [AUTO-CLOSE] Resolution verified. Incident automatically closed by Northstar Auto-Close workflow.</code></li>
        </ul>
      </li>
    </ol>
  </div>
  <div class="wf-foot">
    <strong>Note:</strong> Keep this flow instant (no long wait) so the portal shows Stage 5 <strong>Closed (Auto)</strong> immediately on Resolve! Tag <code>[AUTO-CLOSE]</code> is detected by <code>IncidentLifecycleCard.tsx</code>. Copy <code>sys_id</code> → update <code>IncidentProxyController.java</code> line ~214 &amp; <code>IncidentLifecycleCard.tsx</code>.
  </div>
</div>

<div class="page-break"></div>

<!-- PAGE 3: WORKFLOWS 4, 5, 6 -->
<h2>4. Step-by-Step Build Instructions (Workflows 4–6)</h2>

<!-- FLOW 4 -->
<div class="wf-card">
  <div class="wf-head">
    <div class="wf-title">Workflow 4 · Auto-Create &amp; Link Problem</div>
    <div class="wf-meta"><span class="pill p-teal">incident → problem</span><span class="pill p-slate">~6 min</span></div>
  </div>
  <div class="wf-body">
    <div class="wf-grid">
      <div class="box">
        <div class="box-lbl">Flow Properties</div>
        <strong>Name:</strong> <code>Auto-Create &amp; Link Problem</code><br>
        <strong>Application:</strong> Global · <strong>Run As:</strong> System User<br>
        <strong>Description:</strong> Automatically raises and links a Problem record when a Major/P1 incident occurs with no linked problem.
      </div>
      <div class="box">
        <div class="box-lbl">Trigger</div>
        <strong>Type:</strong> Record → <strong>Created or Updated</strong><br>
        <strong>Table:</strong> <code>Incident [incident]</code><br>
        <strong>Condition:</strong> <code>Priority is 1 - Critical</code> AND <code>Problem ID (u_problem_id) is empty</code> AND <code>Active is true</code>.
      </div>
    </div>
    <ol class="steps-list">
      <li><strong>Action → ServiceNow Core → Create Record</strong> (Table = <code>Problem [problem]</code>):
        <ul>
          <li><code>Short description</code> = <code>[AUTO-PRB] Root cause for: [Trigger → Incident → Short description]</code></li>
          <li><code>Description</code> = <code>Auto-generated from P1 Incident [Number]: [Description]</code></li>
          <li><code>Category</code> = <code>Trigger → Incident → Category</code></li>
          <li><code>Impact</code> = <code>1 - High</code> · <code>Urgency</code> = <code>1 - High</code> · <code>Priority</code> = <code>1 - Critical</code></li>
          <li><code>Assignment group</code> = <code>Problem Analyzers</code></li>
          <li><code>First reported by</code> = <code>Trigger → Incident</code></li>
        </ul>
      </li>
      <li><strong>Action → ServiceNow Core → Update Record</strong> (Record = <code>Trigger → Incident Record</code>):
        <ul>
          <li><code>Problem ID (u_problem_id)</code> = <code>Step 1 → Problem Record</code></li>
          <li><code>Work notes</code> = <code>[AUTO-PROBLEM] Linked Problem [Step 1 → Number] for root cause investigation.</code></li>
        </ul>
      </li>
    </ol>
  </div>
  <div class="wf-foot">
    <strong>Post-Build:</strong> Save → <strong>Activate</strong> → Copy <code>sys_id</code> → Update <code>KNOWN_FLOW_NAMES</code> in <code>frontend/src/livento/IncidentLifecycleCard.tsx</code>.
  </div>
</div>

<!-- FLOW 5 -->
<div class="wf-card">
  <div class="wf-head">
    <div class="wf-title">Workflow 5 · Northstar - Problem Investigation &amp; Root Cause</div>
    <div class="wf-meta"><span class="pill p-amber">problem</span><span class="pill p-slate">~6 min</span></div>
  </div>
  <div class="wf-body">
    <div class="wf-grid">
      <div class="box">
        <div class="box-lbl">Flow Properties</div>
        <strong>Name:</strong> <code>Northstar - Problem Investigation &amp; Root Cause</code><br>
        <strong>Application:</strong> Global · <strong>Run As:</strong> System User<br>
        <strong>Description:</strong> Automatic triage of Problems, assignment to Problem Analyzers / Core Banking DBA, and RCA tracking.
      </div>
      <div class="box">
        <div class="box-lbl">Trigger</div>
        <strong>Type:</strong> Record → <strong>Created</strong><br>
        <strong>Table:</strong> <code>Problem [problem]</code><br>
        <strong>Condition:</strong> <code>Active is true</code>.
      </div>
    </div>
    <ol class="steps-list">
      <li><strong>Flow Logic → If</strong> (<code>Trigger → Problem Record → Assignment group</code> <strong>is empty</strong>):
        <ul>
          <li><strong>If</strong> <code>Category</code> <strong>is</strong> <code>Database</code> OR <code>Core Banking</code>: Update Record → <code>Assignment group = Core Banking DBA</code>, <code>Assigned to = neha</code>.</li>
          <li><strong>Else</strong>: Update Record → <code>Assignment group = Problem Analyzers</code>.</li>
        </ul>
      </li>
      <li><strong>Action → ServiceNow Core → Update Record</strong> (Record = <code>Trigger → Problem Record</code>):
        <ul>
          <li><code>Work notes</code> = <code>[AUTO-TRIAGE] Problem queued for Root Cause Analysis (RCA) by Northstar Problem Investigation workflow.</code></li>
        </ul>
      </li>
    </ol>
  </div>
  <div class="wf-foot">
    <strong>Note:</strong> Do <em>not</em> auto-transition state from <code>101</code> without populating <code>assigned_to</code> (ServiceNow Data Policy requires it). Copy <code>sys_id</code> → update <code>FLOW_PROBLEM_TRIAGE</code> in <code>ProblemProxyController.java</code> &amp; <code>ProblemLifecycleDialog.tsx</code>.
  </div>
</div>

<!-- FLOW 6 -->
<div class="wf-card">
  <div class="wf-head">
    <div class="wf-title">Workflow 6 · Auto-Resolve Incidents from Fixed Problem</div>
    <div class="wf-meta"><span class="pill p-amber">problem → incident</span><span class="pill p-slate">~6 min</span></div>
  </div>
  <div class="wf-body">
    <div class="wf-grid">
      <div class="box">
        <div class="box-lbl">Flow Properties</div>
        <strong>Name:</strong> <code>Auto-Resolve Incidents from Fixed Problem</code><br>
        <strong>Application:</strong> Global · <strong>Run As:</strong> System User<br>
        <strong>Description:</strong> When a Problem is Resolved with Fix Applied, resolves all linked child Incidents automatically.
      </div>
      <div class="box">
        <div class="box-lbl">Trigger</div>
        <strong>Type:</strong> Record → <strong>Updated</strong><br>
        <strong>Table:</strong> <code>Problem [problem]</code><br>
        <strong>Condition:</strong> <code>State changes to Resolved (106)</code> AND <code>Resolution code is Fix applied (fix_applied)</code>.
      </div>
    </div>
    <ol class="steps-list">
      <li><strong>Action → ServiceNow Core → Look Up Records</strong> (Table = <code>Incident [incident]</code>):<br>
        Condition: <code>Problem ID (u_problem_id)</code> <strong>is</strong> <code>Trigger → Problem Record</code> AND <code>State</code> <strong>is not one of</strong> <code>Resolved, Closed, Canceled</code>.</li>
      <li><strong>Flow Logic → For Each</strong> (Items = <code>Step 1 → Incident Records</code>):
        <ul>
          <li><strong>Update Record</strong> (Record = <code>For Each → Incident Record</code>):<br>
            <code>State = Resolved (6)</code><br>
            <code>Close code = Solution provided</code><br>
            <code>Close notes = Auto-resolved via Problem [Trigger → Problem → Number] (Fix applied).</code><br>
            <code>Work notes = [AUTO-RESOLVE] Parent Problem marked Resolved with permanent fix.</code>
          </li>
        </ul>
      </li>
      <li><strong>Action → ServiceNow Core → Update Record</strong> (Record = <code>Trigger → Problem Record</code>):<br>
        <code>Work notes = [AUTO-RESOLVE] Triggered cascading resolution for linked incidents.</code></li>
    </ol>
  </div>
  <div class="wf-foot">
    <strong>Post-Build:</strong> Save → <strong>Activate</strong> → Copy <code>sys_id</code> → Update <code>FLOW_AUTO_RESOLVE_INCIDENTS</code> in <code>ProblemProxyController.java</code> &amp; <code>ProblemLifecycleDialog.tsx</code>.
  </div>
</div>

<div class="page-break"></div>

<!-- PAGE 4: WORKFLOWS 7 & 8 -->
<h2>5. Step-by-Step Build Instructions (Workflows 7–8)</h2>

<!-- FLOW 7 -->
<div class="wf-card">
  <div class="wf-head">
    <div class="wf-title">Workflow 7 · Create Normal Change from Problem Fix</div>
    <div class="wf-meta"><span class="pill p-amber">problem → change_request</span><span class="pill p-slate">~7 min</span></div>
  </div>
  <div class="wf-body">
    <div class="wf-grid">
      <div class="box">
        <div class="box-lbl">Flow Properties</div>
        <strong>Name:</strong> <code>Create Normal Change from Problem Fix</code><br>
        <strong>Application:</strong> Global · <strong>Run As:</strong> System User<br>
        <strong>Description:</strong> Automatically spawns a Normal Change Request (RFC) and links it to <code>problem.rfc</code> when RCA is documented.
      </div>
      <div class="box">
        <div class="box-lbl">Trigger</div>
        <strong>Type:</strong> Record → <strong>Updated</strong><br>
        <strong>Table:</strong> <code>Problem [problem]</code><br>
        <strong>Condition:</strong> <code>State is one of Root Cause Analysis (103), Fix in Progress (104)</code> AND <code>Cause notes is not empty</code> AND <code>RFC (rfc) is empty</code>.
      </div>
    </div>
    <ol class="steps-list">
      <li><strong>Action → ServiceNow Core → Create Record</strong> (Table = <code>Change Request [change_request]</code>):
        <ul>
          <li><code>Type</code> = <code>normal</code> (Normal Change Model: <code>007c4001c343101035ae3f52c1d3aeb2</code>)</li>
          <li><code>Short description</code> = <code>Permanent Fix for [Trigger → Problem → Number]: [Short description]</code></li>
          <li><code>Description</code> = <code>Root Cause: [Cause notes]\nFix Plan: [Fix notes]</code></li>
          <li><code>Justification</code> = <code>Eliminate recurring incidents linked to [Number].</code></li>
          <li><code>Category</code> = <code>Trigger → Problem → Category</code> · <code>Assignment group</code> = <code>Trigger → Problem → Assignment group</code></li>
          <li><code>Priority</code> = <code>Trigger → Problem → Priority</code> · <code>Risk</code> = <code>Moderate (3)</code></li>
          <li><code>Requested by</code> = <code>Trigger → Problem → Assigned to</code></li>
        </ul>
      </li>
      <li><strong>Action → ServiceNow Core → Update Record</strong> (Record = <code>Trigger → Problem Record</code>):
        <ul>
          <li><code>RFC (rfc)</code> = <code>Step 1 → Change Request Record</code></li>
          <li><code>Work notes</code> = <code>[AUTO-CHANGE] Created Normal Change [Step 1 → Number] to implement permanent fix.</code></li>
        </ul>
      </li>
    </ol>
  </div>
  <div class="wf-foot">
    <strong>Chain Reaction:</strong> Creating this Normal Change automatically triggers <strong>Workflow 8 (CAB Approval)</strong>! Copy <code>sys_id</code> → Update <code>FLOW_AUTO_CREATE_CHANGE</code> in <code>ProblemProxyController.java</code> &amp; <code>ProblemLifecycleDialog.tsx</code>.
  </div>
</div>

<!-- FLOW 8 -->
<div class="wf-card">
  <div class="wf-head">
    <div class="wf-title">Workflow 8 · Northstar - Change Request CAB Approval Workflow</div>
    <div class="wf-meta"><span class="pill p-purple">change_request</span><span class="pill p-slate">~8 min</span></div>
  </div>
  <div class="wf-body">
    <div class="wf-grid">
      <div class="box">
        <div class="box-lbl">Flow Properties</div>
        <strong>Name:</strong> <code>Northstar - Change Request CAB Approval Workflow</code><br>
        <strong>Application:</strong> Global · <strong>Run As:</strong> System User<br>
        <strong>Description:</strong> Auto-approves Standard changes; enforces CAB approval (Sanchit/Sravanthi) for Normal &amp; Emergency changes.
      </div>
      <div class="box">
        <div class="box-lbl">Trigger</div>
        <strong>Type:</strong> Record → <strong>Created</strong><br>
        <strong>Table:</strong> <code>Change Request [change_request]</code><br>
        <strong>Condition:</strong> <code>Active is true</code>.
      </div>
    </div>
    <ol class="steps-list">
      <li><strong>Flow Logic → If</strong> (<code>Trigger → Change Request → Type</code> <strong>is</strong> <code>Standard</code>):
        <ul>
          <li><strong>Update Record</strong> (Change): <code>Approval = Approved</code>, <code>u_cab_status = Approved</code>, <code>State = Scheduled (-2)</code>, <code>Work notes = [AUTO-CAB] Standard change pre-approved per SOP.</code></li>
        </ul>
      </li>
      <li><strong>Flow Logic → Else</strong> (<code>Normal</code> or <code>Emergency</code>):
        <ul>
          <li><strong>Update Record</strong> (Change): <code>Approval = Requested</code>, <code>u_cab_status = Pending</code>, <code>Work notes = [AUTO-CAB] Routed to CAB Approval group for review.</code></li>
          <li><strong>Action → ServiceNow Core → Ask for Approval</strong> (Record = <code>Trigger → Change Request Record</code>):<br>
            Approval Field = <code>approval</code> · Journal Field = <code>approval_history</code>.<br>
            Rule: <code>Approve</code> when <strong>Anyone approves</strong> → Group = <code>CAB Approval</code> (members: <code>sanchit</code>, <code>sravanthi</code>).
          </li>
          <li><strong>If</strong> (<code>Approval State</code> <strong>is</strong> <code>Approved</code>):<br>
            <strong>Update Record</strong> (Change): <code>Approval = Approved</code>, <code>u_cab_status = Approved</code>, <code>Work notes = [AUTO-CAB] CAB Approved. Eligible for Schedule/Implement/Review/Close.</code>
          </li>
          <li><strong>Else</strong> (Rejected):<br>
            <strong>Update Record</strong> (Change): <code>Approval = Rejected</code>, <code>u_cab_status = Rejected</code>, <code>State = Canceled (4)</code>, <code>Work notes = [AUTO-CAB] CAB Rejected. Change canceled.</code>
          </li>
        </ul>
      </li>
    </ol>
  </div>
  <div class="wf-foot">
    <strong>Important:</strong> <code>ChangeProxyController.java</code> enforces that <strong>both</strong> <code>approval=approved</code> and <code>u_cab_status=approved</code> before allowing Schedule/Implement/Review/Close. Copy <code>sys_id</code> → Update <code>ChangeProxyController.java</code> line ~249.
  </div>
</div>

<h2>6. New PDI <code>sys_id</code> Replacement Tracker (Fill In As You Activate)</h2>
<table>
  <thead>
    <tr>
      <th style="width:4%;">#</th>
      <th style="width:36%;">Workflow Name</th>
      <th style="width:30%;">New PDI <code>sys_id</code> (Write/Paste Here)</th>
      <th style="width:30%;">Where to Paste</th>
    </tr>
  </thead>
  <tbody>
    <tr><td>1</td><td>Service Catalog Request Fulfillment</td><td style="height:17pt;"></td><td><code>scratch/bind_catalog_items.py</code></td></tr>
    <tr><td>2</td><td>Automated Incident Triage &amp; Routing</td><td style="height:17pt;"></td><td><code>IncidentProxyController.java</code> &amp; <code>IncidentLifecycleCard.tsx</code></td></tr>
    <tr><td>3</td><td>Auto-Close Resolved Incident</td><td style="height:17pt;"></td><td><code>IncidentProxyController.java</code> &amp; <code>IncidentLifecycleCard.tsx</code></td></tr>
    <tr><td>4</td><td>Auto-Create &amp; Link Problem</td><td style="height:17pt;"></td><td><code>IncidentLifecycleCard.tsx</code></td></tr>
    <tr><td>5</td><td>Problem Investigation &amp; Root Cause</td><td style="height:17pt;"></td><td><code>ProblemProxyController.java</code> &amp; <code>ProblemLifecycleDialog.tsx</code></td></tr>
    <tr><td>6</td><td>Auto-Resolve Incidents from Fixed Problem</td><td style="height:17pt;"></td><td><code>ProblemProxyController.java</code> &amp; <code>ProblemLifecycleDialog.tsx</code></td></tr>
    <tr><td>7</td><td>Create Normal Change from Problem Fix</td><td style="height:17pt;"></td><td><code>ProblemProxyController.java</code> &amp; <code>ProblemLifecycleDialog.tsx</code></td></tr>
    <tr><td>8</td><td>Change Request CAB Approval Workflow</td><td style="height:17pt;"></td><td><code>ChangeProxyController.java</code></td></tr>
  </tbody>
</table>

<h2>7. 5-Minute End-to-End Smoke Test</h2>
<table>
  <thead>
    <tr>
      <th style="width:20%;">Flow(s) Tested</th>
      <th style="width:40%;">Action to Perform</th>
      <th style="width:40%;">Expected Result</th>
    </tr>
  </thead>
  <tbody>
    <tr><td><strong>#1 Catalog</strong></td><td>Order a bound catalog item (e.g. Standard Laptop)</td><td>RITM created → <code>waiting_for_approval</code> → Approve → <code>fulfillment</code> + <code>sc_task</code> → Complete → <code>Closed Complete</code></td></tr>
    <tr><td><strong>#2, #3, #4 Incident</strong></td><td>Create P1 incident with Category=Database &amp; empty group</td><td>Auto-assigned to <code>Core Banking DBA</code> / <code>neha</code> + <code>[AUTO-TRIAGE]</code> + linked Problem created (#4). Resolve (#6) → auto-closes (#3)</td></tr>
    <tr><td><strong>#5, #6, #7 Problem</strong></td><td>Move Problem to RCA (<code>103</code>) with <code>cause_notes</code></td><td>Normal Change created &amp; linked to <code>problem.rfc</code> (#7). Resolve Problem (<code>fix_applied</code>) → linked Incidents resolve (#6)</td></tr>
    <tr><td><strong>#8 Change</strong></td><td>Create Normal Change; sign in as <code>sanchit</code> or <code>sravanthi</code></td><td><code>sysapproval_approver</code> row created → Approve → <code>approval=approved</code> &amp; <code>u_cab_status=Approved</code></td></tr>
  </tbody>
</table>

<div class="callout">
  <strong>Rebuild &amp; Deploy After Updating IDs:</strong> Follow <code>AGENTS.md</code> Section 8 to repackage <code>servicenow-integration</code> and rebuild <code>frontend/</code>, then copy into the Docker containers and restart.
</div>

</body>
</html>
"""

os.makedirs(os.path.dirname(HTML_PATH), exist_ok=True)
with open(HTML_PATH, "w", encoding="utf-8") as f:
    f.write(HTML)

candidates = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]
browser = next((p for p in candidates if os.path.exists(p)), None)
if not browser:
    print("ERROR: No Chrome/Edge executable found.", file=sys.stderr)
    sys.exit(1)

file_url = "file:///" + HTML_PATH.replace("\\", "/")
cmd = [
    browser,
    "--headless=new",
    "--disable-gpu",
    "--no-pdf-header-footer",
    f"--print-to-pdf={PDF_PATH}",
    file_url,
]
res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
if os.path.exists(PDF_PATH) and os.path.getsize(PDF_PATH) > 1000:
    print(f"SUCCESS: Generated {PDF_PATH} ({os.path.getsize(PDF_PATH)} bytes)")
else:
    print("FAILED:", res.returncode, res.stderr, file=sys.stderr)
    sys.exit(1)
