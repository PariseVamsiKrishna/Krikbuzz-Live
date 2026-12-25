package com.krikbuzz.live.service;

import com.krikbuzz.live.dto.AuthResponse;
import com.krikbuzz.live.dto.LoginRequest;
import com.krikbuzz.live.dto.SignupRequest;
import com.krikbuzz.live.dto.UserDto;
import com.krikbuzz.live.entity.User;
import com.krikbuzz.live.exception.AppException;
import com.krikbuzz.live.repository.UserRepository;
import com.krikbuzz.live.security.JwtService;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

@Service
public class AuthService {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public AuthResponse signup(SignupRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw AppException.conflict("An account with this email already exists");
        }
        // Always assign "fan" server-side, ignoring any role field sent by client
        try {
            User user = userRepository.saveAndFlush(new User(
                    UUID.randomUUID(),
                    email,
                    passwordEncoder.encode(request.password()),
                    request.name().trim(),
                    "fan",
                    Instant.now()
            ));
            return toAuthResponse(user);
        } catch (DataIntegrityViolationException ex) {
            throw AppException.conflict("An account with this email already exists");
        }
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> AppException.unauthorized("Invalid email or password"));
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw AppException.unauthorized("Invalid email or password");
        }
        return toAuthResponse(user);
    }

    private AuthResponse toAuthResponse(User user) {
        return new AuthResponse(
                jwtService.generateToken(user),
                new UserDto(user.getId().toString(), user.getEmail(), user.getName(), user.getRole())
        );
    }
}
