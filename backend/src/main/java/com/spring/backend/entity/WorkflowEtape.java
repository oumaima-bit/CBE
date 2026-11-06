package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "workflow_etape")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WorkflowEtape {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "volet_id", nullable = false)
    private Volet volet;

    @Column(nullable = false)
    private Integer ordre;

    @Column(nullable = false, length = 255)
    private String nom;

    @Column(name = "role_autorise", nullable = false, length = 50)
    @Builder.Default
    private String roleAutorise = "ENTREPRISE"; // ENTREPRISE, CLIENT, PARTENAIRE

    @Column(name = "conditions_passage", columnDefinition = "TEXT")
    private String conditionsPassage;

    @Column(name = "actions_possibles", length = 100)
    @Builder.Default
    private String actionsPossibles = "APPROUVER,REJETER";

    @Column(nullable = false, length = 50)
    @Builder.Default
    private String statut = "EN_COURS"; // EN_COURS, EN_ATTENTE_VALIDATION, VALIDEE, EN_REVISION

    @Column(name = "decision_action", length = 50)
    private String decisionAction; // APPROUVER, REJETER, MODIFIER

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "decision_par")
    private Utilisateur decisionPar;

    @Column(name = "decision_at")
    private LocalDateTime decisionAt;

    @Column(name = "decision_commentaire", columnDefinition = "TEXT")
    private String decisionCommentaire;

    @Column(name = "valide_par_entreprise")
    @Builder.Default
    private Boolean valideParEntreprise = false;

    @Column(name = "entreprise_validateur_nom", length = 255)
    private String entrepriseValidateurNom;

    @Column(name = "entreprise_valide_at")
    private LocalDateTime entrepriseValideAt;

    @Column(name = "valide_par_tiers")
    @Builder.Default
    private Boolean valideParTiers = false;

    @Column(name = "tiers_validateur_nom", length = 255)
    private String tiersValidateurNom;

    @Column(name = "tiers_valide_at")
    private LocalDateTime tiersValideAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
