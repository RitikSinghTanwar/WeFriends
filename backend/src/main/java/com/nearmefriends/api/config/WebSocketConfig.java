package com.nearmefriends.api.config;

import com.nearmefriends.api.security.AuthenticatedUser;
import com.nearmefriends.api.security.WebSocketAuthChannelInterceptor;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.security.core.Authentication;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import org.springframework.web.socket.server.support.DefaultHandshakeHandler;

@Configuration
@Profile("!dev-no-db")
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final CorsProperties corsProperties;
    private final WebSocketAuthChannelInterceptor authChannelInterceptor;

    public WebSocketConfig(
        CorsProperties corsProperties,
        WebSocketAuthChannelInterceptor authChannelInterceptor
    ) {
        this.corsProperties = corsProperties;
        this.authChannelInterceptor = authChannelInterceptor;
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic", "/queue");
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        List<String> origins = corsProperties.allowedOrigins() != null
            ? corsProperties.allowedOrigins().stream()
                .map(o -> o == null ? "" : o.trim().replaceAll("/+$", ""))
                .filter(o -> !o.isBlank())
                .toList()
            : List.of("http://localhost:3000");
        List<String> resolvedOrigins = origins.isEmpty() ? List.of("http://localhost:3000") : origins;

        registry.addEndpoint("/ws")
            .setAllowedOrigins(resolvedOrigins.toArray(String[]::new))
            .setHandshakeHandler(new DefaultHandshakeHandler() {
                @Override
                protected Principal determineUser(
                    ServerHttpRequest request,
                    WebSocketHandler wsHandler,
                    Map<String, Object> attributes
                ) {
                    Principal principal = request.getPrincipal();
                    if (principal instanceof Authentication auth
                        && auth.getPrincipal() instanceof AuthenticatedUser authUser) {
                        return authUser;
                    }
                    return principal;
                }
            });
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(authChannelInterceptor);
    }
}
