package com.spring.backend.dto.project;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SujetCreateRequest {
    @NotBlank(message = "Le titre de l'étape est obligatoire")
    private String nom;

    private String roleAutorise;
    private String description;
}
