package com.krikbuzz.live.auth.dto;

import java.util.UUID;

public record AuthPrincipal(UUID userId, String email, String name, String role) {}
