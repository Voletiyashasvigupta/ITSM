package com.northstar.request.service;

import static org.junit.jupiter.api.Assertions.*;

import com.northstar.request.entity.RequestStatus;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class RequestStateMachineExtendedTest {

    private final RequestStateMachine machine = new RequestStateMachine();

    @Test
    void allows_draftAndCompletedTransitions_returnsTrue() {
        assertTrue(machine.allows(RequestStatus.DRAFT, RequestStatus.SUBMITTED));
        assertTrue(machine.allows(RequestStatus.DRAFT, RequestStatus.CANCELLED));
        assertTrue(machine.allows(RequestStatus.IN_PROGRESS, RequestStatus.FULFILLED));
        assertTrue(machine.allows(RequestStatus.COMPLETED, RequestStatus.FULFILLED));
    }

    @Test
    void allows_terminalStatesCancelledAndFulfilled_rejectAllFurtherTransitions() {
        for (RequestStatus next : RequestStatus.values()) {
            assertFalse(machine.allows(RequestStatus.CANCELLED, next));
            assertFalse(machine.allows(RequestStatus.FULFILLED, next));
        }
    }

    @Test
    void require_disallowedTransition_throwsConflictStatus() {
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> machine.require(RequestStatus.SUBMITTED, RequestStatus.COMPLETED));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
        assertTrue(ex.getMessage().contains("SUBMITTED -> COMPLETED"));
    }
}
