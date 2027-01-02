var NorthstarItsmApiHelper = Class.create();
NorthstarItsmApiHelper.prototype = {
    initialize: function() {
        this.verifier = new NorthstarJwtVerifier();
    },

    /* ---------- Auth & response helpers ---------- */
    authenticate: function(request, response) {
        var auth = this.verifier.verifyRequest(request);
        if (!auth.ok) {
            response.setStatus(auth.status);
            response.setBody({ error: { message: auth.message, detail: auth.message } });
            return null;
        }
        return auth;
    },

    sendError: function(response, status, msg) {
        response.setStatus(status);
        response.setBody({ error: { message: msg, detail: msg } });
    },

    sendResult: function(response, result, status) {
        if (status) response.setStatus(status);
        response.setBody(result);
    },

    getBody: function(request) {
        try {
            return (request.body && request.body.data) ? request.body.data : {};
        } catch (e) {
            return {};
        }
    },

    getLimit: function(request, defaultLimit, maxLimit) {
        var raw = request.queryParams && request.queryParams.limit ? String(request.queryParams.limit[0]) : '';
        var n = parseInt(raw, 10);
        if (isNaN(n) || n < 1) return defaultLimit || 50;
        var cap = maxLimit || 100;
        return n > cap ? cap : n;
    },

    isValidSysId: function(id) {
        return /^[0-9a-fA-F]{32}$/.test(String(id || '').trim());
    },

    /* ---------- Serialization ---------- */
    toMap: function(gr, fields, displayAll) {
        var obj = { sys_id: gr.getUniqueValue() };
        for (var i = 0; i < fields.length; i++) {
            var f = fields[i];
            if (!gr.isValidField(f)) continue;
            var val = gr.getValue(f);
            if (displayAll) {
                obj[f] = {
                    value: val === null ? '' : String(val),
                    display_value: String(gr.getDisplayValue(f) || '')
                };
            } else {
                obj[f] = val === null ? '' : String(val);
            }
        }
        return obj;
    },

    pickAllowed: function(src, allowed) {
        var out = {};
        if (!src) return out;
        for (var i = 0; i < allowed.length; i++) {
            var k = allowed[i];
            if (Object.prototype.hasOwnProperty.call(src, k) && src[k] !== undefined && src[k] !== null) {
                out[k] = src[k];
            }
        }
        return out;
    },

    getJournal: function(sysId, limit) {
        var list = [];
        var gr = new GlideRecordSecure('sys_journal_field');
        gr.addQuery('element_id', sysId);
        gr.addQuery('element', 'IN', 'work_notes,comments');
        gr.orderByDesc('sys_created_on');
        gr.setLimit(limit || 50);
        gr.query();
        while (gr.next()) {
            list.push({
                sys_id: gr.getUniqueValue(),
                element: String(gr.getValue('element') || ''),
                value: String(gr.getValue('value') || ''),
                sys_created_by: String(gr.getValue('sys_created_by') || ''),
                sys_created_on: String(gr.getDisplayValue('sys_created_on') || gr.getValue('sys_created_on') || '')
            });
        }
        return list;
    },

    getFlows: function(sysId, limit) {
        var list = [];
        var gr = new GlideRecordSecure('sys_flow_context');
        gr.addQuery('source_record', sysId);
        gr.orderByDesc('sys_created_on');
        gr.setLimit(limit || 15);
        gr.query();
        while (gr.next()) {
            list.push({
                sys_id: gr.getUniqueValue(),
                name: String(gr.getDisplayValue('name') || gr.getValue('name') || ''),
                flow: {
                    value: String(gr.getValue('flow') || ''),
                    display_value: String(gr.getDisplayValue('flow') || '')
                },
                state: String(gr.getValue('state') || ''),
                error_message: String(gr.getValue('error_message') || ''),
                sys_created_on: String(gr.getDisplayValue('sys_created_on') || gr.getValue('sys_created_on') || '')
            });
        }
        return list;
    },

    /* ---------- Field sets ---------- */
    INC_FIELDS: ['number','short_description','description','state','priority','impact','urgency','category','subcategory','active','caller_id','opened_by','assigned_to','assignment_group','u_problem_id','close_code','close_notes','correlation_id','sys_created_on','sys_updated_on','sys_created_by'],
    PRB_FIELDS: ['number','short_description','description','state','priority','impact','urgency','category','subcategory','active','opened_by','assigned_to','assignment_group','known_error','cause_notes','fix_notes','workaround','resolution_code','rfc','correlation_id','sys_created_on','sys_updated_on','sys_created_by'],
    CHG_FIELDS: ['number','short_description','description','justification','type','chg_model','state','approval','u_cab_status','priority','impact','urgency','category','active','requested_by','opened_by','assigned_to','assignment_group','close_code','close_notes','correlation_id','start_date','end_date','sys_created_on','sys_updated_on','sys_created_by'],
    REQ_FIELDS: ['number','short_description','description','cat_item','request','requested_for','opened_by','state','stage','approval','quantity','assignment_group','assigned_to','active','correlation_id','correlation_display','u_manager_reviewed','special_instructions','sys_created_on','sys_updated_on','sys_created_by'],

    /* ---------- Stats ---------- */
    getStats: function(auth, response) {
        var openInc = 0, p1Inc = 0, activeReq = 0, totalChg = 0, pendingApp = 0, activePrb = 0;

        var inc = new GlideRecordSecure('incident');
        inc.addQuery('active', true);
        if (!auth.isManagerOrSupport) {
            var qc = inc.addQuery('caller_id', auth.user.sys_id);
            qc.addOrCondition('opened_by', auth.user.sys_id);
        }
        inc.setLimit(200);
        inc.query();
        while (inc.next()) {
            openInc++;
            if (String(inc.getValue('priority')) === '1') p1Inc++;
        }

        var req = new GlideRecordSecure('sc_req_item');
        req.addQuery('active', true);
        if (!auth.isManagerOrSupport) {
            var qrq = req.addQuery('requested_for', auth.user.sys_id);
            qrq.addOrCondition('opened_by', auth.user.sys_id);
        }
        req.setLimit(200);
        req.query();
        while (req.next()) activeReq++;

        if (auth.isManagerOrSupport) {
            var chg = new GlideRecordSecure('change_request');
            chg.addQuery('active', true);
            chg.setLimit(200);
            chg.query();
            while (chg.next()) {
                totalChg++;
                if (String(chg.getValue('approval')).toLowerCase() === 'requested') pendingApp++;
            }

            var prb = new GlideRecordSecure('problem');
            prb.addQuery('active', true);
            prb.setLimit(200);
            prb.query();
            while (prb.next()) activePrb++;
        }

        this.sendResult(response, {
            openIncidents: openInc,
            p1Incidents: p1Inc,
            activeRequests: activeReq,
            totalChanges: totalChg,
            pendingApprovals: pendingApp,
            activeProblems: activePrb,
            source: 'ServiceNow Scripted REST API (northstar_itsm)'
        });
    },

    /* ---------- Incidents ---------- */
    listIncidents: function(auth, request, response) {
        var gr = new GlideRecordSecure('incident');
        if (!auth.isAdmin) {
            var qc = gr.addQuery('caller_id', auth.user.sys_id);
            qc.addOrCondition('opened_by', auth.user.sys_id);
            qc.addOrCondition('assigned_to', auth.user.sys_id);
        }
        gr.orderByDesc('sys_created_on');
        gr.setLimit(this.getLimit(request, 50, 100));
        gr.query();
        var items = [];
        while (gr.next()) items.push(this.toMap(gr, this.INC_FIELDS, true));
        this.sendResult(response, items);
    },

    createIncident: function(auth, request, response) {
        var body = this.getBody(request);
        var corr = String(body.correlation_id || '').trim();
        if (corr) {
            var dup = new GlideRecordSecure('incident');
            dup.addQuery('correlation_id', corr);
            dup.setLimit(2);
            dup.query();
            if (dup.next()) {
                var firstId = dup.getUniqueValue();
                if (dup.next()) {
                    return this.sendError(response, 409, 'Multiple incidents share correlation_id.');
                }
                dup.get(firstId);
                if (!this._canViewIncident(auth, dup)) {
                    return this.sendError(response, 403, 'Not authorized to access existing correlated incident.');
                }
                return this.sendResult(response, this.toMap(dup, this.INC_FIELDS, true), 200);
            }
        }
        var allowed = this.pickAllowed(body, ['short_description','description','category','subcategory','impact','urgency','priority','correlation_id','assignment_group']);
        if (!allowed.short_description) {
            return this.sendError(response, 400, 'short_description is required.');
        }
        var gr = new GlideRecordSecure('incident');
        if (!gr.canCreate()) {
            return this.sendError(response, 403, 'Caller context lacks create ACL on incident.');
        }
        gr.initialize();
        for (var k in allowed) {
            if (Object.prototype.hasOwnProperty.call(allowed, k) && gr.isValidField(k)) {
                gr.setValue(k, allowed[k]);
            }
        }
        // Derive caller/opened_by strictly from verified JWT unless manager/admin explicitly supplies valid user
        gr.setValue('caller_id', auth.user.sys_id);
        gr.setValue('opened_by', auth.user.sys_id);
        if (auth.isAdmin && body.caller_id && this.isValidSysId(body.caller_id)) {
            gr.setValue('caller_id', String(body.caller_id));
        }
        var id = gr.insert();
        if (!id) return this.sendError(response, 400, 'Incident creation rejected by ServiceNow policy or ACL.');
        this._stampOpenedBy('incident', id, auth.user.sys_id);
        gr.get(id);
        this._autoLinkCategoryProblem(auth, gr);
        gr.get(id);
        this.sendResult(response, this.toMap(gr, this.INC_FIELDS, true), 201);
    },

    _stampOpenedBy: function(tableName, sysId, userSysId) {
        if (!tableName || !sysId || !userSysId) return;
        try {
            var fix = new GlideRecord(tableName);
            if (fix.get(sysId) && fix.isValidField('opened_by')) {
                fix.setValue('opened_by', userSysId);
                fix.autoSysFields(false);
                fix.setWorkflow(false);
                fix.update();
            }
        } catch (ex) {
            gs.warn('NorthstarItsmApiHelper._stampOpenedBy failed: ' + ex);
        }
    },

    /**
     * Auto-creates (or reuses) a Problem when 2+ open incidents share the same category
     * (any priority/criticality) and links all unlinked open incidents via u_problem_id.
     */
    _autoLinkCategoryProblem: function(auth, newIncGr) {
        try {
            var cat = String(newIncGr.getValue('category') || '').trim().toLowerCase();
            if (!cat || !newIncGr.isValidField('u_problem_id')) return;

            var q = new GlideRecordSecure('incident');
            q.addQuery('active', true);
            q.addQuery('category', cat);
            q.addQuery('state', 'NOT IN', '6,7,8');
            q.orderByDesc('sys_created_on');
            q.setLimit(50);
            q.query();

            var unlinkedIds = [];
            var incNumbers = [];
            var existingPrbId = '';
            var targetAssignedTo = String(newIncGr.getValue('assigned_to') || '').trim();
            var targetAssignmentGroup = String(newIncGr.getValue('assignment_group') || '').trim();
            while (q.next()) {
                incNumbers.push(String(q.getValue('number') || ''));
                if (!targetAssignedTo) targetAssignedTo = String(q.getValue('assigned_to') || '').trim();
                if (!targetAssignmentGroup) targetAssignmentGroup = String(q.getValue('assignment_group') || '').trim();
                var linked = String(q.getValue('u_problem_id') || '').trim();
                if (linked) {
                    if (!existingPrbId) existingPrbId = linked;
                } else {
                    unlinkedIds.push(q.getUniqueValue());
                }
            }
            if (incNumbers.length < 2) return;

            var prbId = existingPrbId;
            if (!prbId) {
                var openPrb = new GlideRecordSecure('problem');
                openPrb.addQuery('active', true);
                openPrb.addQuery('category', cat);
                openPrb.addQuery('state', 'NOT IN', '106,107');
                openPrb.orderByDesc('sys_created_on');
                openPrb.setLimit(1);
                openPrb.query();
                if (openPrb.next()) {
                    prbId = openPrb.getUniqueValue();
                }
            }
            if (!prbId) {
                var prb = new GlideRecordSecure('problem');
                prb.initialize();
                var catLabel = cat.charAt(0).toUpperCase() + cat.slice(1);
                prb.setValue('short_description', 'Recurring ' + catLabel + ' Incidents (Auto-Linked)');
                prb.setValue('description', 'Auto-created because 2+ open incidents share category "' + cat + '": ' + incNumbers.join(', '));
                prb.setValue('category', cat);
                prb.setValue('impact', String(newIncGr.getValue('impact') || '2'));
                prb.setValue('urgency', String(newIncGr.getValue('urgency') || '2'));
                prb.setValue('opened_by', auth.user.sys_id);
                if (targetAssignedTo) prb.setValue('assigned_to', targetAssignedTo);
                if (targetAssignmentGroup) prb.setValue('assignment_group', targetAssignmentGroup);
                prbId = prb.insert() || '';
                if (prbId) this._stampOpenedBy('problem', prbId, auth.user.sys_id);
            } else if (targetAssignedTo || targetAssignmentGroup) {
                var prbUpd = new GlideRecordSecure('problem');
                if (prbUpd.get(prbId)) {
                    var changed = false;
                    if (targetAssignedTo && String(prbUpd.getValue('assigned_to') || '') !== targetAssignedTo) {
                        prbUpd.setValue('assigned_to', targetAssignedTo);
                        changed = true;
                    }
                    if (targetAssignmentGroup && String(prbUpd.getValue('assignment_group') || '') !== targetAssignmentGroup) {
                        prbUpd.setValue('assignment_group', targetAssignmentGroup);
                        changed = true;
                    }
                    if (changed) prbUpd.update();
                }
            }
            if (!prbId) return;

            for (var i = 0; i < unlinkedIds.length; i++) {
                var upd = new GlideRecordSecure('incident');
                if (upd.get(unlinkedIds[i]) && !upd.getValue('u_problem_id')) {
                    upd.setValue('u_problem_id', prbId);
                    upd.update();
                }
            }
        } catch (ex) {
            gs.warn('NorthstarItsmApiHelper._autoLinkCategoryProblem failed: ' + ex);
        }
    },

    getIncident: function(auth, sysId, response) {
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid incident sys_id.');
        var gr = new GlideRecordSecure('incident');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Incident not found or not accessible.');
        if (!this._canViewIncident(auth, gr)) return this.sendError(response, 403, 'Forbidden.');
        this.sendResult(response, this.toMap(gr, this.INC_FIELDS, true));
    },

    getIncidentLifecycle: function(auth, sysId, response) {
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid incident sys_id.');
        var gr = new GlideRecordSecure('incident');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Incident not found or not accessible.');
        if (!this._canViewIncident(auth, gr)) return this.sendError(response, 403, 'Forbidden.');
        this.sendResult(response, {
            incident: this.toMap(gr, this.INC_FIELDS, true),
            journal: this.getJournal(sysId, 50),
            flowExecutions: this.getFlows(sysId, 15)
        });
    },

    addIncidentComment: function(auth, sysId, request, response) {
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid incident sys_id.');
        var body = this.getBody(request);
        var text = String(body.comment || body.work_notes || '').trim();
        if (!text) return this.sendError(response, 400, 'Comment text is required.');
        var gr = new GlideRecordSecure('incident');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Incident not found or not accessible.');
        if (!this._canViewIncident(auth, gr)) return this.sendError(response, 403, 'Forbidden.');
        if (!gr.canWrite()) return this.sendError(response, 403, 'Write ACL denied on incident.');
        var isInternal = body.internal === true || String(body.internal) === 'true';
        if (isInternal && !auth.isManagerOrSupport) {
            return this.sendError(response, 403, 'Only support or manager roles can post internal work notes.');
        }
        var stamped = '[' + auth.user.user_name + '] ' + text;
        if (isInternal) gr.work_notes = stamped;
        else gr.comments = stamped;
        if (!gr.update()) return this.sendError(response, 400, 'Comment update rejected.');
        gr.get(sysId);
        this.sendResult(response, this.toMap(gr, this.INC_FIELDS, true));
    },

    transitionIncident: function(auth, sysId, request, response) {
        if (!auth.isManagerOrSupport) return this.sendError(response, 403, 'Only resolver or manager roles can transition incidents.');
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid incident sys_id.');
        var body = this.getBody(request);
        var state = String(body.state || '').trim();
        if (['1','2','3','6','7','8'].indexOf(state) === -1) {
            return this.sendError(response, 400, 'Unsupported incident state: ' + state);
        }
        var gr = new GlideRecordSecure('incident');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Incident not found or not accessible.');
        if (!gr.canWrite()) return this.sendError(response, 403, 'Write ACL denied on incident.');
        gr.setValue('state', state);
        if (body.close_code) gr.setValue('close_code', String(body.close_code));
        if (body.close_notes) gr.setValue('close_notes', String(body.close_notes));
        if (body.work_notes) gr.work_notes = '[' + auth.user.user_name + '] ' + String(body.work_notes);
        if (!gr.update()) return this.sendError(response, 400, 'Incident transition rejected by policy or ACL.');
        gr.get(sysId);
        this.sendResult(response, this.toMap(gr, this.INC_FIELDS, true));
    },

    patchIncident: function(auth, sysId, request, response) {
        if (!auth.isManagerOrSupport) return this.sendError(response, 403, 'Only resolver or manager roles can modify incidents.');
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid incident sys_id.');
        var gr = new GlideRecordSecure('incident');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Incident not found or not accessible.');
        if (!gr.canWrite()) return this.sendError(response, 403, 'Write ACL denied on incident.');
        var allowed = this.pickAllowed(this.getBody(request), ['short_description','description','category','subcategory','impact','urgency','priority','assigned_to','assignment_group','work_notes','comments','u_problem_id','close_code','close_notes','state']);
        for (var k in allowed) {
            if (Object.prototype.hasOwnProperty.call(allowed, k) && gr.isValidField(k)) {
                gr.setValue(k, allowed[k]);
            }
        }
        if (!gr.update()) return this.sendError(response, 400, 'Incident update rejected by policy or ACL.');
        gr.get(sysId);
        this.sendResult(response, this.toMap(gr, this.INC_FIELDS, true));
    },

    _canViewIncident: function(auth, gr) {
        if (auth.isManagerOrSupport) return true;
        var uid = auth.user.sys_id;
        return String(gr.getValue('caller_id')) === uid || String(gr.getValue('opened_by')) === uid;
    },

    _canViewProblem: function(auth, gr) {
        if (auth.isManagerOrSupport) return true;
        return String(gr.getValue('opened_by')) === auth.user.sys_id;
    },

    _canViewChange: function(auth, gr) {
        if (auth.isManagerOrSupport) return true;
        var uid = auth.user.sys_id;
        return String(gr.getValue('requested_by')) === uid || String(gr.getValue('opened_by')) === uid;
    },

    /* ---------- Problems ---------- */
    listProblems: function(auth, request, response) {
        var gr = new GlideRecordSecure('problem');
        if (!auth.isManagerOrSupport) {
            gr.addQuery('opened_by', auth.user.sys_id);
        }
        gr.orderByDesc('sys_created_on');
        gr.setLimit(this.getLimit(request, 50, 100));
        gr.query();
        var items = [];
        while (gr.next()) items.push(this.toMap(gr, this.PRB_FIELDS, true));
        this.sendResult(response, items);
    },

    createProblem: function(auth, request, response) {
        if (!auth.isManagerOrSupport) return this.sendError(response, 403, 'Only support or manager roles can create problems.');
        var body = this.getBody(request);
        var corr = String(body.correlation_id || '').trim();
        if (corr) {
            var dup = new GlideRecordSecure('problem');
            dup.addQuery('correlation_id', corr);
            dup.setLimit(2);
            dup.query();
            if (dup.next()) {
                var firstId = dup.getUniqueValue();
                if (dup.next()) return this.sendError(response, 409, 'Multiple problems share correlation_id.');
                dup.get(firstId);
                return this.sendResult(response, this.toMap(dup, this.PRB_FIELDS, true), 200);
            }
        }
        var allowed = this.pickAllowed(body, ['short_description','description','category','subcategory','priority','impact','urgency','correlation_id','active','state','assigned_to','assignment_group']);
        if (!allowed.short_description) return this.sendError(response, 400, 'short_description is required.');
        var gr = new GlideRecordSecure('problem');
        if (!gr.canCreate()) return this.sendError(response, 403, 'Caller context lacks create ACL on problem.');
        gr.initialize();
        for (var k in allowed) {
            if (Object.prototype.hasOwnProperty.call(allowed, k) && gr.isValidField(k)) {
                gr.setValue(k, allowed[k]);
            }
        }
        gr.setValue('opened_by', auth.user.sys_id);
        var id = gr.insert();
        if (!id) return this.sendError(response, 400, 'Problem creation rejected by policy or ACL.');
        this._stampOpenedBy('problem', id, auth.user.sys_id);
        gr.get(id);
        this.sendResult(response, this.toMap(gr, this.PRB_FIELDS, true), 201);
    },

    getProblem: function(auth, sysId, response) {
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid problem sys_id.');
        var gr = new GlideRecordSecure('problem');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Problem not found or not accessible.');
        if (!this._canViewProblem(auth, gr)) return this.sendError(response, 403, 'Forbidden.');
        this.sendResult(response, this.toMap(gr, this.PRB_FIELDS, true));
    },

    getProblemLifecycle: function(auth, sysId, response) {
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid problem sys_id.');
        var gr = new GlideRecordSecure('problem');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Problem not found or not accessible.');
        if (!this._canViewProblem(auth, gr)) return this.sendError(response, 403, 'Forbidden.');

        var linkedInc = [];
        var inc = new GlideRecordSecure('incident');
        inc.addQuery('u_problem_id', sysId);
        inc.orderByDesc('sys_created_on');
        inc.setLimit(50);
        inc.query();
        while (inc.next()) linkedInc.push(this.toMap(inc, this.INC_FIELDS, true));

        var linkedChange = null;
        var rfcId = String(gr.getValue('rfc') || '').trim();
        if (this.isValidSysId(rfcId)) {
            var chg = new GlideRecordSecure('change_request');
            if (chg.get(rfcId)) linkedChange = this.toMap(chg, this.CHG_FIELDS, true);
        }

        this.sendResult(response, {
            problem: this.toMap(gr, this.PRB_FIELDS, true),
            relatedIncidents: linkedInc,
            linkedChange: linkedChange,
            journal: this.getJournal(sysId, 50),
            flowExecutions: this.getFlows(sysId, 15)
        });
    },

    addProblemComment: function(auth, sysId, request, response) {
        if (!auth.isManagerOrSupport) return this.sendError(response, 403, 'Forbidden.');
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid problem sys_id.');
        var body = this.getBody(request);
        var text = String(body.comment || body.work_notes || '').trim();
        if (!text) return this.sendError(response, 400, 'Comment text is required.');
        var gr = new GlideRecordSecure('problem');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Problem not found or not accessible.');
        if (!gr.canWrite()) return this.sendError(response, 403, 'Write ACL denied on problem.');
        var isInternal = body.internal === undefined || body.internal === true || String(body.internal) === 'true';
        var stamped = '[' + auth.user.user_name + '] ' + text;
        if (isInternal) gr.work_notes = stamped;
        else gr.comments = stamped;
        if (!gr.update()) return this.sendError(response, 400, 'Problem comment rejected.');
        gr.get(sysId);
        this.sendResult(response, this.toMap(gr, this.PRB_FIELDS, true));
    },

    linkIncidentToProblem: function(auth, sysId, request, response) {
        if (!auth.isManagerOrSupport) return this.sendError(response, 403, 'Forbidden.');
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid problem sys_id.');
        var body = this.getBody(request);
        var incId = String(body.incidentSysId || body.incident_sys_id || '').trim();
        if (!this.isValidSysId(incId)) return this.sendError(response, 400, 'Valid incidentSysId is required.');
        var prb = new GlideRecordSecure('problem');
        if (!prb.get(sysId)) return this.sendError(response, 404, 'Problem not found or not accessible.');
        var inc = new GlideRecordSecure('incident');
        if (!inc.get(incId)) return this.sendError(response, 404, 'Incident not found or not accessible.');
        if (!inc.canWrite()) return this.sendError(response, 403, 'Write ACL denied on incident.');
        inc.setValue('u_problem_id', sysId);
        inc.work_notes = '[' + auth.user.user_name + '] Linked to Problem ' + prb.getValue('number');
        if (!inc.update()) return this.sendError(response, 400, 'Failed to link incident.');
        inc.get(incId);
        this.sendResult(response, { problemSysId: sysId, incident: this.toMap(inc, this.INC_FIELDS, true) });
    },

    transitionProblem: function(auth, sysId, request, response) {
        if (!auth.isManagerOrSupport) return this.sendError(response, 403, 'Only support or manager roles can transition problems.');
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid problem sys_id.');
        // Strictly enforce record-level read & write ACLs via GlideRecordSecure first.
        var sec = new GlideRecordSecure('problem');
        if (!sec.get(sysId)) return this.sendError(response, 404, 'Problem not found or not accessible.');
        if (!sec.canWrite()) return this.sendError(response, 403, 'Write ACL denied on problem.');
        var body = this.getBody(request);
        var allowed = this.pickAllowed(body, ['state','cause_notes','fix_notes','workaround','resolution_code','known_error','work_notes','assigned_to','assignment_group','subcategory']);
        if (body.status && !allowed.state) allowed.state = body.status;
        if (allowed.state && ['101','102','103','104','106','107'].indexOf(String(allowed.state)) === -1) {
            return this.sendError(response, 400, 'Unsupported problem state: ' + allowed.state);
        }
        if (allowed.resolution_code && ['fix_applied','risk_accepted','canceled','duplicate'].indexOf(String(allowed.resolution_code)) === -1) {
            return this.sendError(response, 400, 'Unsupported resolution_code: ' + allowed.resolution_code);
        }
        // problem.state has an OOB dictionary read_only override, so GlideRecordSecure silently drops it
        // just like the ServiceNow UI disables direct editing; mirror the OOB UI Action server-side update
        // while keeping all Business Rules, Data Policies, and ProblemModel checks enabled (no setWorkflow(false)).
        var gr = new GlideRecord('problem');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Problem not found.');
        for (var k in allowed) {
            if (Object.prototype.hasOwnProperty.call(allowed, k) && gr.isValidField(k)) {
                if (k === 'work_notes') gr.work_notes = '[' + auth.user.user_name + '] ' + String(allowed[k]);
                else gr.setValue(k, allowed[k]);
            }
        }
        if (!gr.update()) {
            var errMsg = gr.getLastErrorMessage() || 'Problem transition rejected by ServiceNow Data Policy or ACL.';
            return this.sendError(response, 400, errMsg);
        }
        var out = new GlideRecordSecure('problem');
        out.get(sysId);
        this.sendResult(response, this.toMap(out, this.PRB_FIELDS, true));
    },

    /* ---------- Changes ---------- */
    listChanges: function(auth, request, response) {
        var gr = new GlideRecordSecure('change_request');
        if (!auth.isManagerOrSupport) {
            var qc = gr.addQuery('requested_by', auth.user.sys_id);
            qc.addOrCondition('opened_by', auth.user.sys_id);
        }
        gr.orderByDesc('sys_created_on');
        gr.setLimit(this.getLimit(request, 50, 100));
        gr.query();
        var items = [];
        while (gr.next()) items.push(this.toMap(gr, this.CHG_FIELDS, true));
        this.sendResult(response, items);
    },

    createChange: function(auth, request, response) {
        if (!auth.canCreateChange) return this.sendError(response, 403, 'Only Manager or higher-grade roles can raise a Change Request.');
        var body = this.getBody(request);
        var corr = String(body.correlation_id || '').trim();
        if (corr) {
            var dup = new GlideRecordSecure('change_request');
            dup.addQuery('correlation_id', corr);
            dup.setLimit(2);
            dup.query();
            if (dup.next()) {
                var firstId = dup.getUniqueValue();
                if (dup.next()) return this.sendError(response, 409, 'Multiple change requests share correlation_id.');
                dup.get(firstId);
                return this.sendResult(response, this.toMap(dup, this.CHG_FIELDS, true), 200);
            }
        }
        var allowed = this.pickAllowed(body, ['short_description','description','justification','category','type','chg_model','assignment_group','correlation_id','active','start_date','end_date']);
        if (!allowed.short_description) return this.sendError(response, 400, 'short_description is required.');
        var gr = new GlideRecordSecure('change_request');
        if (!gr.canCreate()) return this.sendError(response, 403, 'Caller context lacks create ACL on change_request.');
        gr.initialize();
        for (var k in allowed) {
            if (Object.prototype.hasOwnProperty.call(allowed, k) && gr.isValidField(k)) {
                gr.setValue(k, allowed[k]);
            }
        }
        gr.setValue('requested_by', auth.user.sys_id);
        gr.setValue('opened_by', auth.user.sys_id);
        if (String(allowed.type || '').toLowerCase() === 'standard') {
            gr.setValue('approval', 'approved');
            if (gr.isValidField('u_cab_status')) gr.setValue('u_cab_status', 'Approved');
        }
        var id = gr.insert();
        if (!id) return this.sendError(response, 400, 'Change request creation rejected by policy or ACL.');
        this._stampOpenedBy('change_request', id, auth.user.sys_id);
        gr.get(id);
        this.sendResult(response, this.toMap(gr, this.CHG_FIELDS, true), 201);
    },

    getChange: function(auth, sysId, response) {
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid change sys_id.');
        var gr = new GlideRecordSecure('change_request');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Change request not found or not accessible.');
        if (!this._canViewChange(auth, gr)) return this.sendError(response, 403, 'Forbidden.');
        this.sendResult(response, this.toMap(gr, this.CHG_FIELDS, true));
    },

    getChangeLifecycle: function(auth, sysId, response) {
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid change sys_id.');
        var gr = new GlideRecordSecure('change_request');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Change request not found or not accessible.');
        if (!this._canViewChange(auth, gr)) return this.sendError(response, 403, 'Forbidden.');

        var approvals = [];
        var app = new GlideRecordSecure('sysapproval_approver');
        app.addQuery('sysapproval', sysId);
        app.orderByDesc('sys_created_on');
        app.setLimit(50);
        app.query();
        while (app.next()) {
            approvals.push(this.toMap(app, ['approver','state','comments','sys_created_on','sys_updated_on'], true));
        }

        this.sendResult(response, {
            change: this.toMap(gr, this.CHG_FIELDS, true),
            approvals: approvals,
            journal: this.getJournal(sysId, 50),
            flowExecutions: this.getFlows(sysId, 15)
        });
    },

    decideChangeApproval: function(auth, sysId, approvalSysId, request, response) {
        var uname = String(auth.user.user_name || '').toLowerCase();
        if (uname !== 'sanchit' && uname !== 'sravanthi') {
            return this.sendError(response, 403, 'Only designated CAB approvers (sanchit or sravanthi) can decide CAB approvals.');
        }
        if (!this.isValidSysId(sysId) || !this.isValidSysId(approvalSysId)) {
            return this.sendError(response, 400, 'Invalid change or approval sys_id.');
        }
        var chg = new GlideRecordSecure('change_request');
        if (!chg.get(sysId)) return this.sendError(response, 404, 'Change request not found.');
        if (String(chg.getValue('requested_by')) === auth.user.sys_id || String(chg.getValue('opened_by')) === auth.user.sys_id) {
            return this.sendError(response, 403, 'Self-approval of a Change Request is not permitted.');
        }
        var body = this.getBody(request);
        var decision = String(body.decision || '').trim().toLowerCase();
        if (decision !== 'approved' && decision !== 'rejected') {
            return this.sendError(response, 400, 'Decision must be approved or rejected.');
        }
        var comments = String(body.comments || '').trim();
        if (decision === 'rejected' && !comments) {
            return this.sendError(response, 400, 'Rejection comments are required.');
        }
        var app = new GlideRecordSecure('sysapproval_approver');
        if (!app.get(approvalSysId) || String(app.getValue('sysapproval')) !== sysId) {
            return this.sendError(response, 404, 'Approval record not found for this Change Request.');
        }
        if (String(app.getValue('approver')) !== auth.user.sys_id) {
            return this.sendError(response, 403, 'Caller is not the assigned approver on this record.');
        }
        if (!app.canWrite()) return this.sendError(response, 403, 'Write ACL denied on approval record.');
        app.setValue('state', decision);
        if (comments) app.comments = comments;
        if (!app.update()) return this.sendError(response, 400, 'Approval update rejected.');
        if (decision === 'approved') {
            var chgAdv = new GlideRecordSecure('change_request');
            if (chgAdv.get(sysId) && String(chgAdv.getValue('state') || '') !== '3' && String(chgAdv.getValue('state') || '') !== '4') {
                chgAdv.setValue('u_cab_status', 'Approved');
                chgAdv.setValue('approval', 'approved');
                chgAdv.setValue('state', '-2');
                chgAdv.update();
            }
        }
        app.get(approvalSysId);
        this.sendResult(response, this.toMap(app, ['approver','state','comments','sys_updated_on'], true));
    },

    transitionChange: function(auth, sysId, request, response) {
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid change sys_id.');
        var gr = new GlideRecordSecure('change_request');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Change request not found or not accessible.');
        if (!gr.canWrite()) return this.sendError(response, 403, 'Write ACL denied on change_request.');
        var body = this.getBody(request);
        var target = String(body.targetState || '').trim();
        if (target.toLowerCase() === 'note') {
            if (!auth.isManagerOrSupport) return this.sendError(response, 403, 'Forbidden.');
            var note = String(body.workNotes || '').trim();
            if (!note) return this.sendError(response, 400, 'workNotes is required.');
            gr.work_notes = '[' + auth.user.user_name + '] ' + note;
            if (!gr.update()) return this.sendError(response, 400, 'Work note rejected.');
            gr.get(sysId);
            return this.sendResult(response, this.toMap(gr, this.CHG_FIELDS, true));
        }
        if (!auth.isAdmin) {
            return this.sendError(response, 403, 'Only administrator roles can transition Change Request state.');
        }
        if (['-4','-3','-2','-1','0','3','4'].indexOf(target) === -1) {
            return this.sendError(response, 400, 'Unsupported targetState: ' + target);
        }
        if (['-4','-3','-2','-1','0','3'].indexOf(target) !== -1) {
            var cabVal = String(gr.getValue('u_cab_status') || '').toLowerCase();
            if (cabVal !== 'approved') {
                return this.sendError(response, 403, 'u_cab_status must be Approved before advancing Change Request.');
            }
        }
        gr.setValue('state', target);
        if (body.closeCode || body.close_code) gr.setValue('close_code', String(body.closeCode || body.close_code));
        if (body.closeNotes || body.close_notes) gr.setValue('close_notes', String(body.closeNotes || body.close_notes));
        if (body.workNotes || body.work_notes) gr.work_notes = '[' + auth.user.user_name + '] ' + String(body.workNotes || body.work_notes);
        if (!gr.update()) return this.sendError(response, 400, gr.getLastErrorMessage() || 'Change transition rejected by policy or ACL.');
        this.getChangeLifecycle(auth, sysId, response);
    },

    patchChange: function(auth, sysId, request, response) {
        if (!auth.isManagerOrSupport) return this.sendError(response, 403, 'Forbidden.');
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid change sys_id.');
        var gr = new GlideRecordSecure('change_request');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Change request not found or not accessible.');
        if (!gr.canWrite()) return this.sendError(response, 403, 'Write ACL denied on change_request.');
        var allowed = this.pickAllowed(this.getBody(request), ['short_description','description','justification','category','assigned_to','assignment_group','work_notes','start_date','end_date','close_notes']);
        for (var k in allowed) {
            if (Object.prototype.hasOwnProperty.call(allowed, k) && gr.isValidField(k)) {
                gr.setValue(k, allowed[k]);
            }
        }
        if (!gr.update()) return this.sendError(response, 400, 'Change update rejected by policy or ACL.');
        gr.get(sysId);
        this.sendResult(response, this.toMap(gr, this.CHG_FIELDS, true));
    },

    /* ---------- Requests (Service Catalog via sn_sc.CartJS; preserves Flow #1) ---------- */
    _resolveActiveUserSysId: function(identifier) {
        var val = String(identifier || '').trim();
        if (!val) return '';
        var gr;
        if (this.isValidSysId(val)) {
            gr = new GlideRecordSecure('sys_user');
            if (gr.get(val) && gr.getValue('active') === '1') return gr.getUniqueValue();
        }
        var fields = ['user_name', 'email', 'employee_number'];
        for (var i = 0; i < fields.length; i++) {
            gr = new GlideRecordSecure('sys_user');
            gr.addQuery(fields[i], val);
            gr.addQuery('active', true);
            gr.setLimit(1);
            gr.query();
            if (gr.next()) return gr.getUniqueValue();
        }
        return '';
    },

    _buildRequestDetail: function(ritmGr) {
        var ritmId = ritmGr.getUniqueValue();
        var data = this.toMap(ritmGr, this.REQ_FIELDS, true);
        var reqId = String(ritmGr.getValue('request') || '');
        var reqNum = String(ritmGr.getDisplayValue('request') || '');
        data.ritm_sys_id = ritmId;
        data.ritm_number = String(ritmGr.getValue('number') || '');
        data.request_sys_id = reqId;
        data.request_number = reqNum;
        var reqApproval = '';
        var reqStage = '';
        if (reqId) {
            var reqGr = new GlideRecordSecure('sc_request');
            if (reqGr.get(reqId)) {
                if (!reqNum) data.request_number = String(reqGr.getValue('number') || '');
                reqApproval = String(reqGr.getValue('approval') || '');
                reqStage = String(reqGr.getValue('stage') || '');
            }
        }
        data.request_approval = reqApproval;
        data.request_stage = reqStage;

        // Linked SCTASK records
        var tasks = [];
        var t = new GlideRecordSecure('sc_task');
        t.addQuery('request_item', ritmId);
        t.orderBy('sys_created_on');
        t.setLimit(25);
        t.query();
        while (t.next()) {
            tasks.push(this.toMap(t, ['number','short_description','state','active','assignment_group','assigned_to','sys_created_on','sys_updated_on'], true));
        }
        data.tasks = tasks;

        // Linked approvals (both RITM-level and parent REQ-level for >= $1,000 requests)
        var approvals = [];
        var ritmApprovals = [];
        var requestApprovals = [];
        var app = new GlideRecordSecure('sysapproval_approver');
        app.addQuery('sysapproval', ritmId);
        app.orderByDesc('sys_created_on');
        app.setLimit(25);
        app.query();
        while (app.next()) {
            var rAppObj = this.toMap(app, ['approver','sysapproval','state','comments','sys_created_on','sys_updated_on'], true);
            rAppObj.approval_level = 'ritm';
            ritmApprovals.push(rAppObj);
            approvals.push(rAppObj);
        }
        if (reqId) {
            var reqApp = new GlideRecordSecure('sysapproval_approver');
            reqApp.addQuery('sysapproval', reqId);
            reqApp.orderByDesc('sys_created_on');
            reqApp.setLimit(25);
            reqApp.query();
            while (reqApp.next()) {
                var pAppObj = this.toMap(reqApp, ['approver','sysapproval','state','comments','sys_created_on','sys_updated_on'], true);
                pAppObj.approval_level = 'request';
                requestApprovals.push(pAppObj);
                approvals.push(pAppObj);
            }
        }
        data.approvals = approvals;
        data.ritmApprovals = ritmApprovals;
        data.requestApprovals = requestApprovals;

        // Submitted catalog variables
        var variables = {};
        var mtom = new GlideRecordSecure('sc_item_option_mtom');
        mtom.addQuery('request_item', ritmId);
        mtom.setLimit(100);
        mtom.query();
        while (mtom.next()) {
            var opt = mtom.sc_item_option.getRefRecord();
            if (opt && opt.isValidRecord()) {
                var vName = String(opt.item_option_new.name || opt.item_option_new.getDisplayValue() || '');
                if (vName) variables[vName] = String(opt.getValue('value') || '');
            }
        }
        data.variables = variables;
        data.flowExecutions = this.getFlows(ritmId, 15);
        return data;
    },

    listRequests: function(auth, request, response) {
        var gr = new GlideRecordSecure('sc_req_item');
        if (!auth.isManagerOrSupport) {
            var qc = gr.addQuery('requested_for', auth.user.sys_id);
            qc.addOrCondition('opened_by', auth.user.sys_id);
        }
        gr.orderByDesc('sys_created_on');
        gr.setLimit(this.getLimit(request, 50, 100));
        gr.query();
        var items = [];
        while (gr.next()) items.push(this.toMap(gr, this.REQ_FIELDS, true));
        this.sendResult(response, items);
    },

    createRequest: function(auth, request, response) {
        var body = this.getBody(request);
        var corr = String(body.correlation_id || '').trim();
        if (!corr) {
            return this.sendError(response, 400, 'correlation_id is required for duplicate-safe catalog request creation.');
        }

        // 1. Duplicate prevention on sc_request and sc_req_item
        var existingRitm = new GlideRecordSecure('sc_req_item');
        existingRitm.addQuery('correlation_id', corr);
        existingRitm.setLimit(2);
        existingRitm.query();
        if (existingRitm.next()) {
            var firstRitmId = existingRitm.getUniqueValue();
            if (existingRitm.next()) return this.sendError(response, 409, 'Multiple RITMs share correlation_id.');
            existingRitm.get(firstRitmId);
            if (!auth.isManagerOrSupport && String(existingRitm.getValue('requested_for')) !== auth.user.sys_id && String(existingRitm.getValue('opened_by')) !== auth.user.sys_id) {
                return this.sendError(response, 403, 'Not authorized to access existing correlated request.');
            }
            return this.sendResult(response, this._buildRequestDetail(existingRitm), 200);
        }
        var existingReq = new GlideRecordSecure('sc_request');
        existingReq.addQuery('correlation_id', corr);
        existingReq.setLimit(2);
        existingReq.query();
        if (existingReq.next()) {
            var firstReqId = existingReq.getUniqueValue();
            if (existingReq.next()) return this.sendError(response, 409, 'Multiple requests share correlation_id.');
            existingReq.get(firstReqId);
            var childRitm = new GlideRecordSecure('sc_req_item');
            childRitm.addQuery('request', firstReqId);
            childRitm.orderBy('sys_created_on');
            childRitm.setLimit(1);
            childRitm.query();
            if (childRitm.next()) {
                if (!auth.isManagerOrSupport && String(childRitm.getValue('requested_for')) !== auth.user.sys_id && String(childRitm.getValue('opened_by')) !== auth.user.sys_id) {
                    return this.sendError(response, 403, 'Not authorized to access existing correlated request.');
                }
                return this.sendResult(response, this._buildRequestDetail(childRitm), 200);
            }
            return this.sendResult(response, {
                sys_id: firstReqId,
                request_sys_id: firstReqId,
                request_number: String(existingReq.getValue('number') || ''),
                number: String(existingReq.getValue('number') || '')
            }, 200);
        }

        // 2. Validate catalog item & quantity
        var catItemId = String(body.cat_item || '').trim();
        if (!this.isValidSysId(catItemId)) {
            return this.sendError(response, 400, 'A valid 32-char ServiceNow sc_cat_item sys_id (cat_item) is required.');
        }
        var catGr = new GlideRecordSecure('sc_cat_item');
        if (!catGr.get(catItemId) || catGr.getValue('active') !== '1') {
            return this.sendError(response, 404, 'Active ServiceNow catalog item not found.');
        }
        var qty = parseInt(String(body.quantity === undefined || body.quantity === null ? '1' : body.quantity), 10);
        if (isNaN(qty) || qty < 1 || qty > 50) {
            return this.sendError(response, 400, 'Quantity must be between 1 and 50.');
        }

        // 3. Derive requested_for strictly from JWT unless manager/admin/internal service
        var reqForSysId = auth.user.sys_id;
        if ((auth.isAdmin || auth.isManagerOrSupport) && body.requested_for) {
            var resolvedReqFor = this._resolveActiveUserSysId(body.requested_for);
            if (!resolvedReqFor) {
                return this.sendError(response, 400, 'requested_for could not be resolved to an active ServiceNow user.');
            }
            reqForSysId = resolvedReqFor;
        }

        // 4. Submit order via official server-side sn_sc.CartJS (preserves Flow #1!)
        var cartName = 'northstar_' + corr.replace(/[^A-Za-z0-9_]/g, '_').substring(0, 28) + '_' + String(new Date().getTime()).slice(-6);
        var vars = (body.variables && typeof body.variables === 'object') ? body.variables : {};
        var cleanVars = {};
        for (var vk in vars) {
            if (Object.prototype.hasOwnProperty.call(vars, vk) && vars[vk] !== undefined && vars[vk] !== null && vk !== 'cartItems') {
                cleanVars[vk] = String(vars[vk]);
            }
        }

        var cart;
        var checkoutRes;
        try {
            cart = new sn_sc.CartJS(cartName);
            cart.setRequestedFor(reqForSysId);
            if (body.special_instructions) {
                cart.setSpecialInstructions(String(body.special_instructions));
            }
            cart.addToCart({
                sysparm_id: catItemId,
                sysparm_quantity: String(qty),
                variables: cleanVars
            });
            checkoutRes = cart.checkoutCart();
        } catch (ex) {
            try { if (cart) cart.empty(); } catch (ignoreEmpty) {}
            return this.sendError(response, 400, 'Service Catalog checkout failed: ' + String(ex.message || ex));
        }

        var reqSysId = checkoutRes && checkoutRes.request_id ? String(checkoutRes.request_id) : '';
        var reqNumber = checkoutRes && checkoutRes.request_number ? String(checkoutRes.request_number) : '';
        if (!this.isValidSysId(reqSysId)) {
            return this.sendError(response, 502, 'Service Catalog checkout did not return a request_id.');
        }

        // 5. Stamp correlation_id & opened_by on sc_request (ACL-safe)
        var reqRec = new GlideRecordSecure('sc_request');
        if (reqRec.get(reqSysId)) {
            reqRec.setValue('correlation_id', corr);
            reqRec.setValue('opened_by', auth.user.sys_id);
            reqRec.setValue('requested_for', reqForSysId);
            if (body.special_instructions && reqRec.isValidField('special_instructions')) {
                reqRec.setValue('special_instructions', String(body.special_instructions));
            }
            reqRec.update();
            if (!reqNumber) reqNumber = String(reqRec.getValue('number') || '');
        }

        // 6. Stamp correlation_id on child sc_req_item and read back full detail
        var ritmGr = new GlideRecordSecure('sc_req_item');
        ritmGr.addQuery('request', reqSysId);
        ritmGr.orderBy('sys_created_on');
        ritmGr.setLimit(1);
        ritmGr.query();
        if (ritmGr.next()) {
            ritmGr.setValue('correlation_id', corr);
            ritmGr.setValue('opened_by', auth.user.sys_id);
            ritmGr.setValue('requested_for', reqForSysId);
            if (body.u_manager_reviewed !== undefined && ritmGr.isValidField('u_manager_reviewed')) {
                ritmGr.setValue('u_manager_reviewed', body.u_manager_reviewed === true || String(body.u_manager_reviewed) === 'true');
            }
            ritmGr.update();
            ritmGr.get(ritmGr.getUniqueValue());
            var detail = this._buildRequestDetail(ritmGr);
            detail.sys_id = ritmGr.getUniqueValue();
            detail.number = reqNumber || detail.request_number || detail.ritm_number;
            return this.sendResult(response, detail, 201);
        }

        return this.sendResult(response, {
            sys_id: reqSysId,
            request_sys_id: reqSysId,
            request_number: reqNumber,
            number: reqNumber
        }, 201);
    },

    getRequest: function(auth, sysId, response) {
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid request sys_id.');
        var gr = new GlideRecordSecure('sc_req_item');
        if (!gr.get(sysId)) {
            // Also support lookup by parent sc_request sys_id
            var byReq = new GlideRecordSecure('sc_req_item');
            byReq.addQuery('request', sysId);
            byReq.orderBy('sys_created_on');
            byReq.setLimit(1);
            byReq.query();
            if (!byReq.next()) return this.sendError(response, 404, 'Request item not found or not accessible.');
            gr = byReq;
        }
        if (!auth.isManagerOrSupport) {
            var uid = auth.user.sys_id;
            if (String(gr.getValue('requested_for')) !== uid && String(gr.getValue('opened_by')) !== uid) {
                return this.sendError(response, 403, 'Forbidden.');
            }
        }
        this.sendResult(response, this._buildRequestDetail(gr));
    },

    patchRequest: function(auth, sysId, request, response) {
        if (!auth.isManagerOrSupport) return this.sendError(response, 403, 'Forbidden.');
        if (!this.isValidSysId(sysId)) return this.sendError(response, 400, 'Invalid request sys_id.');
        var gr = new GlideRecordSecure('sc_req_item');
        if (!gr.get(sysId)) return this.sendError(response, 404, 'Request item not found or not accessible.');
        if (!gr.canWrite()) return this.sendError(response, 403, 'Write ACL denied on sc_req_item.');
        var allowed = this.pickAllowed(this.getBody(request), ['state','work_notes','comments','assigned_to','assignment_group','correlation_display','u_manager_reviewed','special_instructions']);
        for (var k in allowed) {
            if (Object.prototype.hasOwnProperty.call(allowed, k) && gr.isValidField(k)) {
                gr.setValue(k, allowed[k]);
            }
        }
        if (!gr.update()) return this.sendError(response, 400, 'Request update rejected.');
        gr.get(sysId);
        this.sendResult(response, this._buildRequestDetail(gr));
    },

    /* ---------- User-Scoped Approval Management (My Approvals, Approved/Rejected by Me, Auto-Approved) ---------- */
    getMyApprovals: function(auth, request, response) {
        var uid = auth.user.sys_id;
        var limit = this.getLimit(request, 50, 100);
        var pending = [];
        var approvedByMe = [];
        var rejectedByMe = [];
        var autoApproved = [];

        var app = new GlideRecordSecure('sysapproval_approver');
        if (!auth.isAdmin) {
            app.addQuery('approver', uid);
        }
        app.orderByDesc('sys_updated_on');
        app.setLimit(limit * 2);
        app.query();
        while (app.next()) {
            var state = String(app.getValue('state') || '').toLowerCase();
            var comments = String(app.getValue('comments') || '');
            var approverId = String(app.getValue('approver') || '');
            var isSystemAuto = /auto[- ]?approv|pre[- ]?approved|system[- ]?generated/i.test(comments);
            var item = this.toMap(app, ['sysapproval','document_id','source_table','approver','state','comments','sys_created_on','sys_updated_on'], true);
            item.approval_source = isSystemAuto ? 'SYSTEM_AUTO' : 'MANUAL';
            if (isSystemAuto && state === 'approved') {
                if (autoApproved.length < limit) autoApproved.push(item);
            } else if (state === 'requested' && (approverId === uid || auth.isAdmin)) {
                if (pending.length < limit) pending.push(item);
            } else if (state === 'approved' && approverId === uid) {
                if (approvedByMe.length < limit) approvedByMe.push(item);
            } else if (state === 'rejected' && approverId === uid) {
                if (rejectedByMe.length < limit) rejectedByMe.push(item);
            }
        }
        this.sendResult(response, {
            pending: pending,
            approvedByMe: approvedByMe,
            rejectedByMe: rejectedByMe,
            autoApproved: autoApproved
        });
    },

    type: 'NorthstarItsmApiHelper'
};
