package com.spring.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.spring.backend.dto.workflow.WorkflowModeleDto;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
@Slf4j
public class WorkflowModeleService {

    private final WorkflowModeleRepository workflowModeleRepository;
    private final VoletRepository voletRepository;
    private final WorkflowEtapeRepository workflowEtapeRepository;
    private final ProjetRepository projetRepository;
    private final JournalAuditService journalAuditService;
    private final ObjectMapper objectMapper;

    @Autowired
    public WorkflowModeleService(WorkflowModeleRepository workflowModeleRepository,
                                 VoletRepository voletRepository,
                                 WorkflowEtapeRepository workflowEtapeRepository,
                                 ProjetRepository projetRepository,
                                 JournalAuditService journalAuditService) {
        this.workflowModeleRepository = workflowModeleRepository;
        this.voletRepository = voletRepository;
        this.workflowEtapeRepository = workflowEtapeRepository;
        this.projetRepository = projetRepository;
        this.journalAuditService = journalAuditService;
        this.objectMapper = new ObjectMapper();
    }

    // ─── Contrôle d'accès ─────────────────────────────────────────────────────

    private void verifyEnterpriseAccess(Utilisateur user) {
        if (user == null || !"ENTREPRISE".equalsIgnoreCase(user.getRole())) {
            throw new SecurityException("Accès réservé aux collaborateurs de l'entreprise.");
        }
        if (user.getEntreprise() == null) {
            throw new IllegalStateException("L'utilisateur n'est rattaché à aucune entreprise.");
        }
    }

    private void verifyAdminAccess(Utilisateur user) {
        verifyEnterpriseAccess(user);
        if (!"ADMIN".equalsIgnoreCase(user.getProfil())) {
            throw new SecurityException("Seul l'Admin peut créer, modifier ou supprimer des modèles de workflow.");
        }
    }

    // ─── Sérialisation / Désérialisation JSON ──────────────────────────────────

    private List<WorkflowModeleDto.EtapeModele> parseEtapes(String json) {
        if (json == null || json.trim().isEmpty()) {
            return new ArrayList<>();
        }
        try {
            return objectMapper.readValue(json,
                    new TypeReference<List<WorkflowModeleDto.EtapeModele>>() {});
        } catch (Exception e) {
            log.warn("Impossible de parser les étapes du modèle : {}", e.getMessage());
            return new ArrayList<>();
        }
    }

    private String serializeEtapes(List<WorkflowModeleDto.EtapeModele> etapes) {
        if (etapes == null) {
            etapes = new ArrayList<>();
        }
        try {
            return objectMapper.writeValueAsString(etapes);
        } catch (Exception e) {
            throw new IllegalArgumentException("Impossible de convertir les étapes en JSON : " + e.getMessage());
        }
    }

    private WorkflowModeleDto.Response toResponse(WorkflowModele m) {
        long count = 0;
        if (m.getId() != null) {
            count = projetRepository.countByModeleId(m.getId());
        }
        return WorkflowModeleDto.Response.builder()
                .id(m.getId())
                .nom(m.getNom())
                .description(m.getDescription())
                .etapes(parseEtapes(m.getEtapes()))
                .entrepriseId(m.getEntreprise() != null ? m.getEntreprise().getId() : null)
                .projetsCount(count)
                .createdAt(m.getCreatedAt())
                .updatedAt(m.getUpdatedAt())
                .build();
    }

    // ─── Opérations CRUD ──────────────────────────────────────────────────────

    /**
     * Retourne tous les modèles de workflow créés en base de données pour l'entreprise connectée.
     * Accessible à l'Admin et au Manager.
     */
    @Transactional(readOnly = true)
    public List<WorkflowModeleDto.Response> getAll(Utilisateur currentUser) {
        verifyEnterpriseAccess(currentUser);
        Long entrepriseId = currentUser.getEntreprise().getId();
        List<WorkflowModele> modeles = workflowModeleRepository.findByEntrepriseIdOrderByCreatedAtDesc(entrepriseId);

        return modeles.stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    /**
     * Crée un nouveau modèle en base de données (réservé à l'Admin).
     */
    @Transactional
    public WorkflowModeleDto.Response create(Utilisateur currentUser, WorkflowModeleDto.Request request) {
        verifyAdminAccess(currentUser);

        if (request.getNom() == null || request.getNom().trim().isEmpty()) {
            throw new IllegalArgumentException("Le nom du modèle est obligatoire.");
        }

        List<WorkflowModeleDto.EtapeModele> etapes = request.getEtapes() != null
                ? request.getEtapes()
                : new ArrayList<>();

        WorkflowModele modele = WorkflowModele.builder()
                .entreprise(currentUser.getEntreprise())
                .nom(request.getNom().trim())
                .description(request.getDescription() != null ? request.getDescription().trim() : null)
                .etapes(serializeEtapes(etapes))
                .build();

        WorkflowModele saved = workflowModeleRepository.save(modele);
        log.info("Nouveau modèle de workflow créé : ID={}, Nom='{}'", saved.getId(), saved.getNom());
        journalAuditService.logUserAction(currentUser, null, null, "WORKFLOW_MODELE_CREE", "WORKFLOW_MODELE",
                saved.getId(), saved.getNom());
        return toResponse(saved);
    }

    /**
     * Met à jour un modèle existant en base de données (réservé à l'Admin).
     */
    @Transactional
    public WorkflowModeleDto.Response update(Utilisateur currentUser, Long id,
                                             WorkflowModeleDto.Request request) {
        verifyAdminAccess(currentUser);
        Long entrepriseId = currentUser.getEntreprise().getId();

        WorkflowModele modele = workflowModeleRepository
                .findByIdAndEntrepriseId(id, entrepriseId)
                .orElseThrow(() -> new IllegalArgumentException("Modèle de workflow introuvable (ID: " + id + ")."));

        if (request.getNom() != null && !request.getNom().trim().isEmpty()) {
            modele.setNom(request.getNom().trim());
        }
        if (request.getDescription() != null) {
            modele.setDescription(request.getDescription().trim());
        }
        if (request.getEtapes() != null) {
            modele.setEtapes(serializeEtapes(request.getEtapes()));
        }

        WorkflowModele updated = workflowModeleRepository.save(modele);
        log.info("Modèle de workflow mis à jour : ID={}", updated.getId());
        journalAuditService.logUserAction(currentUser, null, null, "WORKFLOW_MODELE_MODIFIE", "WORKFLOW_MODELE",
                updated.getId(), updated.getNom());
        return toResponse(updated);
    }

    /**
     * Supprime un modèle de workflow (réservé à l'Admin).
     */
    @Transactional
    public void delete(Utilisateur currentUser, Long id) {
        verifyAdminAccess(currentUser);
        Long entrepriseId = currentUser.getEntreprise().getId();

        WorkflowModele modele = workflowModeleRepository
                .findByIdAndEntrepriseId(id, entrepriseId)
                .orElseThrow(() -> new IllegalArgumentException("Modèle de workflow introuvable (ID: " + id + ")."));

        String nom = modele.getNom();
        workflowModeleRepository.delete(modele);
        log.info("Modèle de workflow supprimé : ID={}", id);
        journalAuditService.logUserAction(currentUser, null, null, "WORKFLOW_MODELE_SUPPRIME", "WORKFLOW_MODELE",
                id, nom);
    }

    /**
     * Applique un modèle de workflow à un volet de projet.
     * Copie les étapes du modèle dans le volet cible en BDD.
     */
    @Transactional
    public void applyToVolet(Utilisateur currentUser, Long modeleId, Long voletId) {
        verifyEnterpriseAccess(currentUser);
        Long entrepriseId = currentUser.getEntreprise().getId();

        WorkflowModele modele = workflowModeleRepository
                .findByIdAndEntrepriseId(modeleId, entrepriseId)
                .orElseThrow(() -> new IllegalArgumentException("Modèle de workflow introuvable."));

        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable."));

        if (!volet.getProjet().getEntreprise().getId().equals(entrepriseId)) {
            throw new SecurityException("Accès non autorisé à ce volet de projet.");
        }

        int nextOrdre = workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(voletId).stream()
                .mapToInt(e -> e.getOrdre() != null ? e.getOrdre() : 0)
                .max()
                .orElse(0);

        List<WorkflowModeleDto.EtapeModele> etapesModele = parseEtapes(modele.getEtapes());
        for (int i = 0; i < etapesModele.size(); i++) {
            WorkflowModeleDto.EtapeModele em = etapesModele.get(i);
            WorkflowEtape etape = WorkflowEtape.builder()
                    .volet(volet)
                    .ordre(nextOrdre + i + 1)
                    .nom(em.getNom() != null ? em.getNom() : ("Étape " + (nextOrdre + i + 1)))
                    .roleAutorise(em.getRoleAutorise() != null ? em.getRoleAutorise() : "ENTREPRISE")
                    .actionsPossibles(em.getActionsPossibles() != null ? em.getActionsPossibles() : "APPROUVER,ROUVRIR")
                    .conditionsPassage(em.getConditionsPassage())
                    .statut("EN_COURS")
                    .build();
            workflowEtapeRepository.save(etape);
        }

        // Met à jour la référence modeleId sur le projet si c'est le volet client
        if ("CLIENT".equalsIgnoreCase(volet.getType())) {
            Projet projet = volet.getProjet();
            projet.setModeleId(modele.getId());
            projetRepository.save(projet);
        }

        log.info("Modèle '{}' (ID={}) appliqué avec succès au volet ID={} par {}",
                modele.getNom(), modeleId, voletId, currentUser.getEmail());
        journalAuditService.logUserAction(currentUser, volet.getProjet().getId(), voletId, "WORKFLOW_APPLIQUE",
                "WORKFLOW_MODELE", modele.getId(), modele.getNom());
    }
}
