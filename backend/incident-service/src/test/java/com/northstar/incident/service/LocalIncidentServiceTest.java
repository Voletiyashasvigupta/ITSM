package com.northstar.incident.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.northstar.incident.dto.IncidentDetailResponse;
import com.northstar.incident.dto.IncidentInput;
import com.northstar.incident.dto.IncidentResponse;
import com.northstar.incident.dto.IncidentStatusInput;
import com.northstar.incident.entity.IncidentEntity;
import com.northstar.incident.integration.ServiceNowIncidentClient;
import com.northstar.incident.integration.ServiceNowIncidentMapper;
import com.northstar.incident.repository.IncidentCommentRepository;
import com.northstar.incident.repository.IncidentRepository;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class LocalIncidentServiceTest {

    @Mock
    private IncidentRepository incidents;

    @Mock
    private IncidentCommentRepository comments;

    @Mock
    private ServiceNowIncidentClient serviceNowClient;

    private LocalIncidentService service;

    @BeforeEach
    void setUp() {
        service = new LocalIncidentServiceImpl(
                incidents, comments, serviceNowClient, new ServiceNowIncidentMapper());
    }

    @Test
    void create_networkCategory_routesToNetworkOperationsLeadAndSyncs() {
        // Arrange
        when(incidents.count()).thenReturn(5L);
        when(incidents.findTop100ByOrderByCreatedAtDesc()).thenReturn(List.of());
        when(serviceNowClient.createIncident(any())).thenReturn(Map.of(
                "number", "INC0010099",
                "sys_id", "sn-inc-sys-1"));
        when(incidents.save(any(IncidentEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        IncidentInput input = new IncidentInput(
                null, "alex", "Network", "VPN", "Network", null, "Portal",
                null, "2 - High", "2 - High", null, null,
                "Office VPN tunnel packet loss", null, "VPN disconnects every 5 minutes");

        // Act
        IncidentResponse created = service.create("alex", input);

        // Assert
        assertEquals("INC0010099", created.incidentNumber());
        assertEquals("Network Operations Lead", created.assignmentGroup());
        assertEquals("3 - Moderate", created.priority());
        assertEquals("SYNCED", created.syncStatus());
    }

    @Test
    void create_p1ImpactAndUrgency_escalatesAsMajorIncidentToIncidentManagement() {
        // Arrange
        when(incidents.count()).thenReturn(1L);
        when(incidents.findTop100ByOrderByCreatedAtDesc()).thenReturn(List.of());
        when(serviceNowClient.createIncident(any())).thenReturn(Map.of(
                "number", "INC0010100",
                "sys_id", "sn-inc-sys-2"));
        when(incidents.save(any(IncidentEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        IncidentInput input = new IncidentInput(
                null, "alex", "Database", "Oracle", "Core Banking", null, "Portal",
                null, "1 - High", "1 - High", null, null,
                "Core database cluster unreachable", null, "Complete core outage");

        // Act
        IncidentResponse created = service.create("alex", input);

        // Assert
        assertEquals("1 - Critical", created.priority());
        assertEquals("Incident Management", created.assignmentGroup());
    }

    @Test
    void create_serviceNowOffline_persistsIncidentWithPendingRetry() {
        // Arrange
        when(incidents.count()).thenReturn(2L);
        when(incidents.findTop100ByOrderByCreatedAtDesc()).thenReturn(List.of());
        when(serviceNowClient.createIncident(any())).thenThrow(new RuntimeException("Timeout"));
        when(incidents.save(any(IncidentEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        IncidentInput input = new IncidentInput(
                null, "alex", "Hardware", "Laptop", "Workstation", null, "Portal",
                null, "3 - Low", "3 - Low", null, null,
                "Laptop keyboard backlight flickering", null, "Minor issue");

        // Act
        IncidentResponse created = service.create("alex", input);

        // Assert
        assertEquals("Hardware Support Specialist", created.assignmentGroup());
        assertEquals("PENDING_RETRY", created.syncStatus());
        assertEquals("local", created.externalSystem());
    }

    @Test
    void list_legacyIncidentWithoutRemoteMapping_reportsUnmapped() {
        IncidentEntity entity = new IncidentEntity(
                "INC0010101", "alex", "Software", null, null, null, "Portal",
                "New", "3 - Low", "3 - Low", "4 - Low", null,
                "Legacy local incident", "Existing record", "alex");
        when(incidents.findByReporterIdOrderByCreatedAtDesc("alex")).thenReturn(List.of(entity));

        List<IncidentResponse> result = service.list("alex", false);

        assertEquals("UNMAPPED", result.get(0).syncStatus());
    }

    @Test
    void retry_legacyIncidentWithoutCorrelationId_blocksRemoteWriteToPreventDuplicate() {
        IncidentEntity entity = new IncidentEntity(
                "INC0010199", "alex", "Network", null, null, null, "Portal",
                "New", "3 - Low", "3 - Low", "4 - Low", null,
                "Legacy local incident", "Existing record", "alex");
        when(incidents.findById(entity.getId())).thenReturn(Optional.of(entity));
        when(incidents.save(any(IncidentEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.retry(entity.getId(), "alex", false));

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        assertEquals("FAILED", entity.getSyncStatus());
        verifyNoInteractions(serviceNowClient);
    }

    @Test
    void update_nonSupportUser_throwsForbidden() {
        // Arrange
        UUID id = UUID.randomUUID();
        IncidentStatusInput update = new IncidentStatusInput("Resolved", "Resolved", null, null, null, null, null);

        // Act & Assert
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.update(id, "alex", false, update));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void update_supportUser_updatesStateAndPropagatesToServiceNow() {
        // Arrange
        IncidentEntity entity = new IncidentEntity(
                "INC0010102", "alex", "Database", "Oracle", "Core Banking", null, "Portal",
                "In Progress", "2 - High", "2 - High", "3 - Moderate", null,
                "Oracle cursor timeout", "Timeout error", "alex");
        entity.setExternalLink("sn-sys-99", "servicenow");
        when(incidents.findById(entity.getId())).thenReturn(Optional.of(entity));

        // Act
        IncidentResponse updated = service.update(entity.getId(), "neha", true,
                new IncidentStatusInput("Resolved", "Resolved", null, "neha", null, null, null));

        // Assert
        assertEquals("Resolved", updated.state());
        assertEquals("neha", updated.assignedTo());
        ArgumentCaptor<Map<String, Object>> payloadCaptor = ArgumentCaptor.forClass(Map.class);
        verify(serviceNowClient).updateIncident(eq("sn-sys-99"), payloadCaptor.capture());
        assertEquals("6", payloadCaptor.getValue().get("incident_state"));
    }

    @Test
    void detail_nonOwnerWithoutSupportRole_throwsForbidden() {
        // Arrange
        IncidentEntity entity = new IncidentEntity(
                "INC0010103", "alex", "Network", null, null, null, "Portal",
                "New", "3 - Low", "3 - Low", "4 - Low", null,
                "Private issue", "Details", "alex");
        when(incidents.findById(entity.getId())).thenReturn(Optional.of(entity));

        // Act & Assert
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.detail(entity.getId(), "another-user", false));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }
}
