package com.krikbuzz.live.security;

import java.util.UUID;

public record AuthPrincipal(UUID userId, String email, String name, String role) {}
