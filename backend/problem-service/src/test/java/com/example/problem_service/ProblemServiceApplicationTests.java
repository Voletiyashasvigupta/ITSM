package com.example.problem_service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.example.problem_service.entity.Problem;
import com.example.problem_service.integration.ServiceNowProblemClient;
import com.example.problem_service.repository.ProblemRepository;
import com.example.problem_service.service.ProblemNotFoundException;
import com.example.problem_service.service.ProblemService;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ProblemServiceApplicationTests {

    @Mock
    private ProblemRepository repository;

    @Mock
    private ServiceNowProblemClient serviceNowClient;

    private ProblemService problemService;

    @BeforeEach
    void setUp() {
        problemService = new ProblemService(repository, serviceNowClient);
    }

    @Test
    void createProblem_serviceNowReturnsNumber_populatesPrbNumberAndOpenStatus() {
        // Arrange
        Problem p = new Problem();
        p.setTitle("Oracle cursor leak");
        p.setDescription("High memory consumption in core banking DB");
        p.setPriority("high");
        when(serviceNowClient.createProblem(any())).thenReturn(Map.of("number", "PRB0041234", "sys_id", "0123456789abcdef0123456789abcdef"));
        when(serviceNowClient.getProblem("0123456789abcdef0123456789abcdef"))
                .thenReturn(Map.of("number", "PRB0041234", "sys_id", "0123456789abcdef0123456789abcdef", "state", "101"));
        when(repository.save(any(Problem.class))).thenAnswer(inv -> {
            Problem saved = inv.getArgument(0);
            if (saved.getId() == null) saved.setId(123L);
            return saved;
        });

        // Act
        Problem saved = problemService.createProblem(p);

        // Assert
        assertEquals("OPEN", saved.getStatus());
        assertEquals("HIGH", saved.getPriority());
        assertEquals("PRB0041234", saved.getProblemNumber());
        assertEquals("0123456789abcdef0123456789abcdef", saved.getServicenowSysId());
        assertEquals("SYNCED", saved.getServicenowSyncStatus());
    }

    @Test
    void createProblem_serviceNowUnavailable_savesLocallyWithDefaultMediumPriority() {
        // Arrange
        Problem p = new Problem();
        p.setTitle("Network jitter");
        when(serviceNowClient.createProblem(any())).thenThrow(new RuntimeException("ServiceNow down"));
        when(repository.save(any(Problem.class))).thenAnswer(inv -> inv.getArgument(0));

        // Act
        Problem saved = problemService.createProblem(p);

        // Assert
        assertEquals("OPEN", saved.getStatus());
        assertEquals("MEDIUM", saved.getPriority());
        assertEquals("FAILED", saved.getServicenowSyncStatus());
        verify(repository, times(2)).save(p);
    }

    @Test
    void syncProblem_existingMappingReadsAndTransitionsWithoutCreatingDuplicate() {
        Problem p = new Problem();
        p.setId(7L);
        p.setServicenowSysId("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
        p.setStatus("INVESTIGATION");
        p.setTitle("Existing issue");
        p.setAssignedTo("alex@example.test");
        when(repository.findById(7L)).thenReturn(Optional.of(p));
        when(serviceNowClient.getProblem(p.getServicenowSysId())).thenReturn(
                Map.of("sys_id", p.getServicenowSysId(), "number", "PRB0040007",
                        "state", "103", "assigned_to", "remote-user-sys-id"));
        when(serviceNowClient.transitionProblem(eq(p.getServicenowSysId()), any())).thenReturn(
                Map.of("sys_id", p.getServicenowSysId(), "number", "PRB0040007"));
        when(repository.save(any(Problem.class))).thenAnswer(inv -> inv.getArgument(0));

        Problem result = problemService.syncProblem(7L);

        assertEquals("SYNCED", result.getServicenowSyncStatus());
        assertEquals("PRB0040007", result.getProblemNumber());
        verify(serviceNowClient).transitionProblem(eq(p.getServicenowSysId()),
                org.mockito.ArgumentMatchers.argThat(payload -> "103".equals(payload.get("state"))
                        && "alex@example.test".equals(payload.get("assigned_to"))));
        verify(serviceNowClient, never()).createProblem(any());
    }

    @Test
    void managerUpdate_openProblem_assignsTeamAndTransitionsToAssigned() {
        // Arrange
        Problem p = new Problem();
        p.setTitle("DB deadlock");
        p.setStatus("OPEN");
        when(repository.findById(10L)).thenReturn(Optional.of(p));
        when(repository.save(any(Problem.class))).thenAnswer(inv -> inv.getArgument(0));

        // Act
        Problem updated = problemService.managerUpdate(10L, "Database", "high", "neha@northstar.local", "neha@northstar.local");

        // Assert
        assertEquals("ASSIGNED", updated.getStatus());
        assertEquals("HIGH", updated.getPriority());
        assertEquals("neha@northstar.local", updated.getAssignedAnalyst());
    }

    @Test
    void analystUpdate_recordsRootCauseAndWorkaroundAndStatus() {
        // Arrange
        Problem p = new Problem();
        p.setStatus("INVESTIGATION");
        when(repository.findById(11L)).thenReturn(Optional.of(p));
        when(repository.save(any(Problem.class))).thenAnswer(inv -> inv.getArgument(0));

        // Act
        Problem updated = problemService.analystUpdate(
                11L, "Analyzed thread dumps", "Unclosed JDBC cursors", "Restart pool", "KE-104", "root_cause_identified");

        // Assert
        assertEquals("ROOT_CAUSE_IDENTIFIED", updated.getStatus());
        assertEquals("Unclosed JDBC cursors", updated.getRootCause());
        assertEquals("Restart pool", updated.getWorkaround());
        assertEquals("KE-104", updated.getKnownError());
    }

    @Test
    void getProblemById_missingId_throwsProblemNotFoundException() {
        when(repository.findById(999L)).thenReturn(Optional.empty());
        assertThrows(ProblemNotFoundException.class, () -> problemService.getProblemById(999L));
    }
}
