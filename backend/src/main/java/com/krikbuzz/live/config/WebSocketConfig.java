package com.krikbuzz.live.config;

import com.krikbuzz.live.realtime.MatchWebSocketHandler;
import com.krikbuzz.live.security.WsAuthHandshakeInterceptor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {
    private final MatchWebSocketHandler matchWebSocketHandler;
    private final WsAuthHandshakeInterceptor wsAuthHandshakeInterceptor;
    private final String allowedOrigins;

    public WebSocketConfig(
            MatchWebSocketHandler matchWebSocketHandler,
            WsAuthHandshakeInterceptor wsAuthHandshakeInterceptor,
            @Value("${app.cors.allowed-origins:}") String allowedOrigins
    ) {
        this.matchWebSocketHandler = matchWebSocketHandler;
        this.wsAuthHandshakeInterceptor = wsAuthHandshakeInterceptor;
        this.allowedOrigins = allowedOrigins;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        String[] origins = CorsConfig.resolveAllowedOrigins(allowedOrigins).toArray(String[]::new);
        registry.addHandler(matchWebSocketHandler, "/ws")
                .addInterceptors(wsAuthHandshakeInterceptor)
                .setAllowedOriginPatterns(origins);
    }
}
