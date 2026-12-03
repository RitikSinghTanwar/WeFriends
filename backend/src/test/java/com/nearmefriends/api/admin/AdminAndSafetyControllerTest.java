package com.nearmefriends.api.admin;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nearmefriends.api.admin.AdminDtos.AdminReportPageResponse;
import com.nearmefriends.api.admin.AdminDtos.AdminStatsResponse;
import com.nearmefriends.api.admin.AdminDtos.AdminUserPageResponse;
import com.nearmefriends.api.admin.AdminDtos.AuditLogPageResponse;
import com.nearmefriends.api.config.SecurityConfig;
import com.nearmefriends.api.interest.InterestDtos.AdminInterestDto;
import com.nearmefriends.api.safety.ReportStatus;
import com.nearmefriends.api.safety.ReportTargetType;
import com.nearmefriends.api.safety.SafetyController;
import com.nearmefriends.api.safety.SafetyDtos.BlockedUserSummary;
import com.nearmefriends.api.safety.SafetyDtos.ReportView;
import com.nearmefriends.api.safety.SafetyService;
import com.nearmefriends.api.security.CookieService;
import com.nearmefriends.api.security.JwtAuthenticationFilter;
import com.nearmefriends.api.security.JwtService;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest({SafetyController.class, AdminController.class})
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class})
class AdminAndSafetyControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private SafetyService safetyService;

    @MockitoBean
    private AdminService adminService;

    @Test
    void standardUserReceives403OnAllAdminEndpoints() throws Exception {
        UUID someId = UUID.randomUUID();
        String userJwt = jwtService.generateAccessToken(UUID.randomUUID(), "user@example.com", List.of("ROLE_USER"));

        mockMvc.perform(get("/api/v1/admin/stats"))
            .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/admin/stats").cookie(new Cookie(CookieService.ACCESS_COOKIE, userJwt)))
            .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/users").cookie(new Cookie(CookieService.ACCESS_COOKIE, userJwt)))
            .andExpect(status().isForbidden());
        mockMvc.perform(
                post("/api/v1/admin/users/" + someId + "/status")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, userJwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"actionType\":\"SUSPEND\",\"reason\":\"spam\"}")
            )
            .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/reports").cookie(new Cookie(CookieService.ACCESS_COOKIE, userJwt)))
            .andExpect(status().isForbidden());
        mockMvc.perform(
                post("/api/v1/admin/reports/" + someId + "/review")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, userJwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"status\":\"RESOLVED\"}")
            )
            .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/interests").cookie(new Cookie(CookieService.ACCESS_COOKIE, userJwt)))
            .andExpect(status().isForbidden());
        mockMvc.perform(
                post("/api/v1/admin/interests")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, userJwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"slug\":\"cycling\",\"name\":\"Cycling\",\"category\":\"Fitness\"}")
            )
            .andExpect(status().isForbidden());
        mockMvc.perform(
                patch("/api/v1/admin/interests/" + someId)
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, userJwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"active\":false}")
            )
            .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/audit-logs").cookie(new Cookie(CookieService.ACCESS_COOKIE, userJwt)))
            .andExpect(status().isForbidden());
    }

    @Test
    void adminAndSafetyEndpointsWorkWithProperRoles() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        String adminJwt = jwtService.generateAccessToken(adminId, "admin@example.com", List.of("ROLE_ADMIN"));

        when(adminService.getStats()).thenReturn(new AdminStatsResponse(10, 9, 1, 0, 2, 1));
        when(adminService.searchUsers(null, null, 0, 20))
            .thenReturn(new AdminUserPageResponse(List.of(), 0, 20, false));
        when(adminService.listReports(null, 0, 20))
            .thenReturn(new AdminReportPageResponse(List.of(), 0, 20, false));
        when(adminService.listAuditLogs(0, 20))
            .thenReturn(new AuditLogPageResponse(List.of(), 0, 20, false));
        when(adminService.createInterest(eq(adminId), eq("ROLE_ADMIN"), any()))
            .thenReturn(new AdminInterestDto(UUID.randomUUID(), "cycling", "Cycling", "Fitness", "Bike", true));

        mockMvc.perform(get("/api/v1/admin/stats").cookie(new Cookie(CookieService.ACCESS_COOKIE, adminJwt)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalUsers").value(10))
            .andExpect(jsonPath("$.openReports").value(2));

        mockMvc.perform(
                post("/api/v1/admin/interests")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, adminJwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"slug\":\"cycling\",\"name\":\"Cycling\",\"category\":\"Fitness\",\"icon\":\"Bike\"}")
            )
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.slug").value("cycling"));

        when(safetyService.blockUser(adminId, targetId))
            .thenReturn(new BlockedUserSummary(targetId, "Blocked User", null, Instant.now()));
        when(safetyService.submitReport(eq(adminId), any()))
            .thenReturn(new ReportView(
                UUID.randomUUID(), adminId, ReportTargetType.USER, targetId, "SPAM", "Bot", ReportStatus.OPEN, null, null, Instant.now()
            ));

        mockMvc.perform(
                post("/api/v1/blocks/" + targetId)
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, adminJwt))
            )
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.userId").value(targetId.toString()));

        mockMvc.perform(
                post("/api/v1/reports")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, adminJwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"targetType\":\"USER\",\"targetId\":\"" + targetId + "\",\"reason\":\"SPAM\",\"details\":\"Bot\"}")
            )
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.status").value("OPEN"));

        mockMvc.perform(
                delete("/api/v1/blocks/" + targetId)
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, adminJwt))
            )
            .andExpect(status().isNoContent());
    }
}
