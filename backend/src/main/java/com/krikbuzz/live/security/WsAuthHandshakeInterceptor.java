package com.krikbuzz.live.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.Map;
import java.util.Optional;

@Component
public class WsAuthHandshakeInterceptor implements HandshakeInterceptor {
    public static final String USER_ID_ATTR = "userId";

    private final JwtService jwtService;
    private final boolean requireAuth;

    public WsAuthHandshakeInterceptor(
            JwtService jwtService,
            @Value("${ws.require-auth:false}") boolean requireAuth
    ) {
        this.jwtService = jwtService;
        this.requireAuth = requireAuth;
    }

    @Override
    public boolean beforeHandshake(
            ServerHttpRequest request,
            ServerHttpResponse response,
            WebSocketHandler wsHandler,
            Map<String, Object> attributes
    ) {
        String token = UriComponentsBuilder.fromUri(request.getURI())
                .build()
                .getQueryParams()
                .getFirst("token");

        if (token != null && !token.isBlank()) {
            // Never log the raw token
            Optional<AuthPrincipal> principal = jwtService.parseToken(token.trim());
            if (principal.isPresent()) {
                attributes.put(USER_ID_ATTR, principal.get().userId());
                return true;
            }
            if (requireAuth) {
                response.setStatusCode(HttpStatus.UNAUTHORIZED);
                return false;
            }
            return true;
        }

        if (requireAuth) {
            response.setStatusCode(HttpStatus.UNAUTHORIZED);
            return false;
        }
        return true;
    }

    @Override
    public void afterHandshake(
            ServerHttpRequest request,
            ServerHttpResponse response,
            WebSocketHandler wsHandler,
            Exception exception
    ) {
        // no-op
    }
}
