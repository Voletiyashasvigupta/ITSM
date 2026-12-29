package com.itsm.changemanagement.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.itsm.changemanagement.config.SecurityConfig;
import com.itsm.changemanagement.entity.*;
import com.itsm.changemanagement.repository.ChangeHistoryRepository;
import com.itsm.changemanagement.repository.ChangeRequestRepository;
import com.itsm.changemanagement.service.ChangeService;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(value = ChangeController.class, properties = {
        "app.security.open-access=true",
        "security.jwt.secret=test-secret-with-at-least-thirty-two-bytes",
        "security.jwt.issuer=northstar-auth",
        "security.jwt.audience=northstar-portal"
})
@Import(SecurityConfig.class)
class ChangeControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ChangeService service;

    @MockitoBean
    private ChangeHistoryRepository historyRepository;

    @MockitoBean
    private ChangeRequestRepository changeRepository;

    @Test
    void create_validChangeDto_returns201Created() throws Exception {
        ChangeRequest created = new ChangeRequest();
        created.setId(1L);
        created.setChangeNumber("CHG0040500");
        created.setShortDescription("Firewall upgrade");
        created.setStatus(ChangeStatus.DRAFT);
        when(service.create(any())).thenReturn(created);

        String payload = """
                {
                  "shortDescription": "Firewall upgrade",
                  "detailedDescription": "Upgrade edge firewall firmware",
                  "requestedBy": "rohan",
                  "requesterEmail": "network.ops@northstar.local",
                  "department": "IT",
                  "changeType": "NORMAL",
                  "category": "NETWORK",
                  "priority": "HIGH",
                  "riskLevel": "MEDIUM"
                }
                """;

        mockMvc.perform(post("/api/changes")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.changeNumber").value("CHG0040500"));
    }

    @Test
    void delete_nonDraftChange_returns409Conflict() throws Exception {
        ChangeRequest submitted = new ChangeRequest();
        submitted.setId(2L);
        submitted.setStatus(ChangeStatus.SUBMITTED);
        when(service.get(2L)).thenReturn(submitted);

        mockMvc.perform(delete("/api/changes/2"))
                .andExpect(status().isConflict());
    }

    @Test
    void schedule_approvedChange_transitionsToScheduled() throws Exception {
        ChangeRequest approved = new ChangeRequest();
        approved.setId(3L);
        approved.setStatus(ChangeStatus.APPROVED);

        ChangeRequest scheduled = new ChangeRequest();
        scheduled.setId(3L);
        scheduled.setStatus(ChangeStatus.SCHEDULED);
        when(service.get(3L)).thenReturn(approved);
        when(service.save(any())).thenReturn(approved);
        when(service.transitionPublic(eq(3L), eq(ChangeStatus.SCHEDULED), eq("yashasvi"), eq("Scheduled")))
                .thenReturn(scheduled);

        String start = LocalDateTime.now().plusDays(1).withNano(0).toString();
        String end = LocalDateTime.now().plusDays(1).plusHours(2).withNano(0).toString();
        String body = """
                {
                  "plannedStartDate": "%s",
                  "plannedEndDate": "%s",
                  "maintenanceWindow": "Weekend 02:00 UTC",
                  "scheduledBy": "yashasvi"
                }
                """.formatted(start, end);

        mockMvc.perform(post("/api/changes/3/schedule")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SCHEDULED"));
    }

    @Test
    void close_unvalidatedChange_returns409Conflict() throws Exception {
        ChangeRequest inProgress = new ChangeRequest();
        inProgress.setId(4L);
        inProgress.setStatus(ChangeStatus.IN_PROGRESS);
        when(service.get(4L)).thenReturn(inProgress);

        mockMvc.perform(post("/api/changes/4/close")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"closedBy\":\"yashasvi\",\"closureNotes\":\"Done\"}"))
                .andExpect(status().isConflict());
    }
}
