package com.krikbuzz.live.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateCommentaryRequest(
        @NotBlank @Size(min = 1, max = 300) String commentary
) {}
