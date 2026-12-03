package com.northstar.integration.mapping;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class ServiceNowStatusMappingTest {

    @Test
    void mapsServiceCatalogRequestAndRitmStates() {
        assertEquals("IN_PROGRESS", ServiceNowStatusMapping.SC_REQUEST_STATES.get("in_process"));
        assertEquals("COMPLETED", ServiceNowStatusMapping.SC_REQUEST_STATES.get("closed_complete"));
        assertEquals("PENDING_APPROVAL", ServiceNowStatusMapping.SC_REQ_ITEM_STATES.get("1"));
        assertEquals("APPROVED", ServiceNowStatusMapping.SC_REQ_ITEM_STAGES.get("request_approved"));
        assertEquals("COMPLETED", ServiceNowStatusMapping.SC_REQ_ITEM_STAGES.get("complete"));
    }

    @Test
    void mapsIncidentStatesAndSeveritiesBidirectionally() {
        assertEquals("In Progress", ServiceNowStatusMapping.INCIDENT_STATES_TO_PORTAL.get("2"));
        assertEquals("Resolved", ServiceNowStatusMapping.INCIDENT_STATES_TO_PORTAL.get("6"));
        assertEquals("6", ServiceNowStatusMapping.INCIDENT_PORTAL_TO_SN_STATE.get("resolved"));
        assertEquals("1", ServiceNowStatusMapping.IMPACT_URGENCY_TO_SN_VALUE.get("1 - high"));
        assertEquals("3", ServiceNowStatusMapping.IMPACT_URGENCY_TO_SN_VALUE.get("3 - low"));
    }
}
