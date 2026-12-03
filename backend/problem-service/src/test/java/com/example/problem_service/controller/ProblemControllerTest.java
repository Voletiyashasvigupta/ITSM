package com.example.problem_service.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.problem_service.config.SecurityConfig;
import com.example.problem_service.entity.Problem;
import com.example.problem_service.security.JwtAuthenticationFilter;
import com.example.problem_service.security.JwtService;
import com.example.problem_service.service.ProblemNotFoundException;
import com.example.problem_service.service.ProblemService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(value = ProblemController.class, properties = "jwt.secret=test-secret-that-is-at-least-thirty-two-bytes-long")
@Import({SecurityConfig.class, JwtAuthenticationFilter.class})
class ProblemControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ProblemService service;

    @MockitoBean
    private JwtService jwtService;

    @Test
    void list_unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/api/problems"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void create_authenticatedUser_stampsCreatorAndReturnsProblem() throws Exception {
        Problem created = new Problem();
        created.setTitle("Recurring settlement lag");
        created.setStatus("OPEN");
        created.setCreatedBy("yashasvi");
        when(service.createProblem(any(Problem.class))).thenReturn(created);

        mockMvc.perform(post("/api/problems")
                        .with(user("yashasvi").roles("MANAGER_ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Recurring settlement lag\",\"category\":\"Database\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.createdBy").value("yashasvi"));
    }

    @Test
    void investigation_validAnalystTransition_returnsUpdatedProblem() throws Exception {
        Problem updated = new Problem();
        updated.setTitle("Cursor timeout");
        updated.setStatus("ROOT_CAUSE_IDENTIFIED");
        when(service.analystUpdate(eq(5L), any(), eq("Memory leak"), any(), any(), eq("ROOT_CAUSE_IDENTIFIED")))
                .thenReturn(updated);

        mockMvc.perform(put("/api/problems/5/investigation")
                        .with(user("neha").roles("PROBLEM_ANALYST"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rootCause\":\"Memory leak\",\"status\":\"ROOT_CAUSE_IDENTIFIED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ROOT_CAUSE_IDENTIFIED"));
    }

    @Test
    void get_unknownId_returns404() throws Exception {
        when(service.getProblemById(404L)).thenThrow(new ProblemNotFoundException("Not found"));

        mockMvc.perform(get("/api/problems/404")
                        .with(user("yashasvi").roles("MANAGER_ADMIN")))
                .andExpect(status().isNotFound());
    }

    @Test
    void status_validListEndpoint_returnsProblems() throws Exception {
        Problem p = new Problem();
        p.setTitle("DNS flap");
        when(service.getAllProblems()).thenReturn(List.of(p));

        mockMvc.perform(get("/api/problems")
                        .with(user("yashasvi").roles("MANAGER_ADMIN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").value("DNS flap"));
    }
}
