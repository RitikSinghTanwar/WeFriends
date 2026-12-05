package com.nearmefriends.api.auth;

import com.nearmefriends.api.auth.AuthDtos.AuthUserResponse;
import com.nearmefriends.api.auth.AuthDtos.ForgotPasswordRequest;
import com.nearmefriends.api.auth.AuthDtos.ForgotUsernameRequest;
import com.nearmefriends.api.auth.AuthDtos.LoginRequest;
import com.nearmefriends.api.auth.AuthDtos.MessageResponse;
import com.nearmefriends.api.auth.AuthDtos.PasswordConfirmRequest;
import com.nearmefriends.api.auth.AuthDtos.RegisterRequest;
import com.nearmefriends.api.auth.AuthDtos.ResetPasswordRequest;
import com.nearmefriends.api.auth.AuthDtos.VerifyEmailRequest;
import com.nearmefriends.api.auth.AuthDtos.VerifyResetOtpRequest;
import com.nearmefriends.api.auth.AuthDtos.VerifyResetOtpResponse;
import com.nearmefriends.api.auth.AuthService.AuthSessionResult;
import com.nearmefriends.api.security.AuthenticatedUser;
import com.nearmefriends.api.security.CookieService;
import com.nearmefriends.api.security.RateLimitService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;
    private final CookieService cookieService;
    private final RateLimitService rateLimitService;

    public AuthController(AuthService authService, CookieService cookieService, RateLimitService rateLimitService) {
        this.authService = authService;
        this.cookieService = cookieService;
        this.rateLimitService = rateLimitService;
    }

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken csrfToken) {
        return Map.of("status", "ok", "token", csrfToken != null ? csrfToken.getToken() : "");
    }

    @PostMapping("/register")
    public ResponseEntity<MessageResponse> register(
        @Valid @RequestBody RegisterRequest request,
        HttpServletRequest httpRequest
    ) {
        String ip = extractClientIp(httpRequest);
        rateLimitService.checkLimit("register", ip, 10, Duration.ofMinutes(15));
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request, ip));
    }

    @PostMapping("/verify-email")
    public MessageResponse verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
        return authService.verifyEmail(request);
    }

    @PostMapping("/login")
    public AuthUserResponse login(
        @Valid @RequestBody LoginRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        String ip = extractClientIp(httpRequest);
        rateLimitService.checkLimit("login", ip, 10, Duration.ofMinutes(5));
        AuthSessionResult session = authService.login(request, ip, httpRequest.getHeader(HttpHeaders.USER_AGENT));
        attachSessionCookies(httpResponse, session);
        return session.user();
    }

    @PostMapping("/refresh")
    public AuthUserResponse refresh(
        @CookieValue(name = CookieService.REFRESH_COOKIE, required = false) String refreshToken,
        @RequestHeader(name = "X-Refresh-Token", required = false) String refreshTokenHeader,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        String effectiveRefresh = (refreshToken != null && !refreshToken.isBlank())
            ? refreshToken : refreshTokenHeader;
        AuthSessionResult session = authService.refresh(
            effectiveRefresh, extractClientIp(httpRequest), httpRequest.getHeader(HttpHeaders.USER_AGENT));
        attachSessionCookies(httpResponse, session);
        return session.user();
    }

    @PostMapping("/logout")
    public MessageResponse logout(
        @CookieValue(name = CookieService.REFRESH_COOKIE, required = false) String refreshToken,
        @RequestHeader(name = "X-Refresh-Token", required = false) String refreshTokenHeader,
        HttpServletResponse httpResponse
    ) {
        String effectiveRefresh = (refreshToken != null && !refreshToken.isBlank())
            ? refreshToken : refreshTokenHeader;
        authService.logout(effectiveRefresh);
        clearSessionCookies(httpResponse);
        return new MessageResponse("Logged out successfully.");
    }

    /** Step 1 of forgot-password: submit username → OTP sent by email. */
    @PostMapping("/forgot-password")
    public MessageResponse forgotPassword(
        @Valid @RequestBody ForgotPasswordRequest request,
        HttpServletRequest httpRequest
    ) {
        rateLimitService.checkLimit("forgot-password", extractClientIp(httpRequest), 5, Duration.ofMinutes(15));
        return authService.forgotPassword(request);
    }

    /** Step 2 of forgot-password: submit username + OTP → returns a strong reset token. */
    @PostMapping("/verify-reset-otp")
    public VerifyResetOtpResponse verifyResetOtp(
        @Valid @RequestBody VerifyResetOtpRequest request,
        HttpServletRequest httpRequest
    ) {
        rateLimitService.checkLimit("verify-reset-otp", extractClientIp(httpRequest), 10, Duration.ofMinutes(15));
        return authService.verifyResetOtp(request);
    }

    /** Step 3 of forgot-password: submit reset token + new password. */
    @PostMapping("/reset-password")
    public MessageResponse resetPassword(
        @Valid @RequestBody ResetPasswordRequest request,
        HttpServletRequest httpRequest
    ) {
        rateLimitService.checkLimit("reset-password", extractClientIp(httpRequest), 5, Duration.ofMinutes(15));
        return authService.resetPassword(request);
    }

    /** Forgot username: submit email → all registered usernames emailed. */
    @PostMapping("/forgot-username")
    public MessageResponse forgotUsername(
        @Valid @RequestBody ForgotUsernameRequest request,
        HttpServletRequest httpRequest
    ) {
        rateLimitService.checkLimit("forgot-username", extractClientIp(httpRequest), 5, Duration.ofMinutes(15));
        return authService.forgotUsername(request);
    }

    @GetMapping("/me")
    public AuthUserResponse me(@AuthenticationPrincipal AuthenticatedUser principal) {
        return authService.getCurrentUser(principal.userId());
    }

    @PostMapping("/deactivate")
    public MessageResponse deactivate(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody PasswordConfirmRequest request,
        HttpServletResponse httpResponse
    ) {
        MessageResponse response = authService.deactivateAccount(principal.userId(), request.password());
        clearSessionCookies(httpResponse);
        return response;
    }

    @DeleteMapping("/account")
    public MessageResponse deleteAccount(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody PasswordConfirmRequest request,
        HttpServletResponse httpResponse
    ) {
        MessageResponse response = authService.deleteAccount(principal.userId(), request.password());
        clearSessionCookies(httpResponse);
        return response;
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    private void attachSessionCookies(HttpServletResponse response, AuthSessionResult session) {
        response.addHeader(HttpHeaders.SET_COOKIE, cookieService.createAccessCookie(session.accessToken()).toString());
        response.addHeader(HttpHeaders.SET_COOKIE, cookieService.createRefreshCookie(session.refreshToken()).toString());
        response.setHeader("X-Access-Token", session.accessToken());
        response.setHeader("X-Refresh-Token", session.refreshToken());
    }

    private void clearSessionCookies(HttpServletResponse response) {
        response.addHeader(HttpHeaders.SET_COOKIE, cookieService.clearAccessCookie().toString());
        response.addHeader(HttpHeaders.SET_COOKIE, cookieService.clearRefreshCookie().toString());
    }

    private String extractClientIp(HttpServletRequest request) {
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }
}
