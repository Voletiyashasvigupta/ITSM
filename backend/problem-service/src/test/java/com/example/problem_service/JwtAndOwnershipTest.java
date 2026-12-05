package com.example.problem_service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.example.problem_service.controller.ProblemController;
import com.example.problem_service.entity.Problem;
import com.example.problem_service.security.JwtService;
import com.example.problem_service.service.ProblemService;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.List;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

/**
 * Unit tests for JWT claim enforcement and per-user Problem ownership isolation in {@code problem-service}.
 */
class JwtAndOwnershipTest {

    private static final String SECRET = "test-secret-that-is-at-least-thirty-two-bytes-long";

    /**
     * Verifies {@link JwtService} enforces signature, expiration, issuer, and audience claims.
     */
    @Test
    void jwtService_rejectsInvalidIssuerAudienceAndExpiredTokens() {
        JwtService jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "secret", SECRET);
        ReflectionTestUtils.setField(jwtService, "issuer", "northstar-auth");
        ReflectionTestUtils.setField(jwtService, "audience", "northstar-portal");

        SecretKey key = Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8));
        Date future = new Date(System.currentTimeMillis() + 300_000);
        Date past = new Date(System.currentTimeMillis() - 60_000);

        String valid = Jwts.builder()
                .subject("sub-1")
                .issuer("northstar-auth")
                .audience().add("northstar-portal").and()
                .claim("email", "priya@northstar.local")
                .claim("roles", List.of("EMPLOYEE"))
                .expiration(future)
                .signWith(key)
                .compact();
        assertTrue(jwtService.validateToken(valid));
        assertEquals("sub-1", jwtService.extractSubject(valid));

        String wrongIssuer = Jwts.builder()
                .subject("sub-1")
                .issuer("bad-issuer")
                .audience().add("northstar-portal").and()
                .expiration(future)
                .signWith(key)
                .compact();
        assertFalse(jwtService.validateToken(wrongIssuer));

        String wrongAud = Jwts.builder()
                .subject("sub-1")
                .issuer("northstar-auth")
                .audience().add("wrong-app").and()
                .expiration(future)
                .signWith(key)
                .compact();
        assertFalse(jwtService.validateToken(wrongAud));

        String expired = Jwts.builder()
                .subject("sub-1")
                .issuer("northstar-auth")
                .audience().add("northstar-portal").and()
                .expiration(past)
                .signWith(key)
                .compact();
        assertFalse(jwtService.validateToken(expired));
    }

    /**
     * Verifies {@link ProblemController} stamps {@code createdBy}/{@code createdByUserId} from the
     * authenticated principal and forbids cross-user read access for non-manager users.
     */
    @Test
    void problemController_stampsCreatorAndIsolatesCrossUserRead() {
        ProblemService problemService = mock(ProblemService.class);
        ProblemController controller = new ProblemController(problemService);

        Problem input = new Problem();
        input.setTitle("Database connection pool exhaustion");
        input.setCreatedBy("spoofed-user@northstar.local");

        UsernamePasswordAuthenticationToken userY = new UsernamePasswordAuthenticationToken(
                "usery@northstar.local", "jwt-token", List.of(new SimpleGrantedAuthority("ROLE_EMPLOYEE")));
        userY.setDetails("user-y-uuid");

        when(problemService.createProblem(any(Problem.class))).thenAnswer(inv -> inv.getArgument(0));

        Problem created = controller.create(input, userY);
        assertEquals("usery@northstar.local", created.getCreatedBy());
        assertEquals("user-y-uuid", created.getCreatedByUserId());

        when(problemService.getProblemById(42L)).thenReturn(created);

        UsernamePasswordAuthenticationToken userX = new UsernamePasswordAuthenticationToken(
                "userx@northstar.local", "jwt-token", List.of(new SimpleGrantedAuthority("ROLE_EMPLOYEE")));
        userX.setDetails("user-x-uuid");

        ResponseStatusException forbidden = assertThrows(
                ResponseStatusException.class,
                () -> controller.get(42L, userX));
        assertEquals(403, forbidden.getStatusCode().value());

        UsernamePasswordAuthenticationToken manager = new UsernamePasswordAuthenticationToken(
                "manager@northstar.local", "jwt-token", List.of(new SimpleGrantedAuthority("ROLE_MANAGER")));
        assertEquals("usery@northstar.local", controller.get(42L, manager).getCreatedBy());
    }
}
