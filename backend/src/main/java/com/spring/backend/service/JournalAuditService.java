package com.spring.backend.service;

import com.spring.backend.dto.audit.AuditResponse;
import com.spring.backend.entity.JournalAudit;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.JournalAuditRepository;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class JournalAuditService {

    private final JournalAuditRepository journalAuditRepository;
    private final ProjetRepository projetRepository;
    private final UtilisateurRepository utilisateurRepository;

    @Transactional(readOnly = true)
    public List<AuditResponse> getHistoriqueByProject(Utilisateur currentUser, Long projetId) {
        if (currentUser == null || currentUser.getEntreprise() == null) {
            throw new SecurityException("Authentification requise.");
        }
        if (!"ENTREPRISE".equalsIgnoreCase(currentUser.getRole())) {
            throw new SecurityException("L'historique du projet est réservé à l'équipe entreprise.");
        }

        var projet = projetRepository.findByIdAndEntrepriseId(projetId, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ou accès non autorisé."));

        if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())
                && (projet.getManager() == null || !projet.getManager().getId().equals(currentUser.getId()))) {
            throw new SecurityException("Accès refusé : ce projet ne vous est pas assigné.");
        }

        return journalAuditRepository.findByProjetIdOrderByCreatedAtDesc(projetId)
                .stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<AuditResponse> getHistoriqueEntreprise(Utilisateur currentUser) {
        verifyAdmin(currentUser);
        return journalAuditRepository.findByEntrepriseIdOrderByCreatedAtDesc(currentUser.getEntreprise().getId())
                .stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public void logUserAction(Utilisateur user, Long projetId, Long voletId,
                              String action, String entiteType, Long entiteId, String details) {
        if (user == null || user.getEntreprise() == null) {
            return;
        }
        logAction(user.getEntreprise().getId(), user.getId(), projetId, voletId, action, entiteType, entiteId, details, null);
    }

    @Transactional
    public void logAction(Long entrepriseId, Long userId, Long projetId, Long voletId,
                          String action, String entiteType, Long entiteId, String details, String ip) {
        JournalAudit audit = JournalAudit.builder()
                .entrepriseId(entrepriseId)
                .utilisateurId(userId)
                .projetId(projetId)
                .voletId(voletId)
                .action(action)
                .entiteType(entiteType)
                .entiteId(entiteId)
                .details(details)
                .ip(ip)
                .build();
        journalAuditRepository.save(audit);
    }

    private void verifyAdmin(Utilisateur user) {
        if (user == null || user.getEntreprise() == null) {
            throw new SecurityException("Authentification requise.");
        }
        if (!"ADMIN".equalsIgnoreCase(user.getProfil())) {
            throw new SecurityException("Le journal d'audit est réservé à l'administrateur.");
        }
    }

    private AuditResponse toResponse(JournalAudit audit) {
        Utilisateur actor = audit.getUtilisateurId() != null
                ? utilisateurRepository.findById(audit.getUtilisateurId()).orElse(null)
                : null;

        String utilisateurNom = actor != null
                ? ((actor.getPrenom() != null ? actor.getPrenom() : "") + " " + (actor.getNom() != null ? actor.getNom() : "")).trim()
                : null;
        String utilisateurEmail = actor != null ? actor.getEmail() : null;

        String projetNom = null;
        if (audit.getProjetId() != null) {
            projetNom = projetRepository.findById(audit.getProjetId())
                    .map(p -> p.getNom())
                    .orElse(null);
        }

        return AuditResponse.builder()
                .id(audit.getId())
                .action(audit.getAction())
                .entiteType(audit.getEntiteType())
                .entiteId(audit.getEntiteId())
                .details(audit.getDetails())
                .utilisateurNom(utilisateurNom)
                .utilisateurEmail(utilisateurEmail)
                .utilisateurRoleLabel(roleLabel(actor))
                .resume(buildResume(audit.getAction(), utilisateurNom, projetNom, audit.getDetails()))
                .projetNom(projetNom)
                .createdAt(audit.getCreatedAt())
                .ip(audit.getIp())
                .build();
    }

    private String roleLabel(Utilisateur u) {
        if (u == null) return null;
        if ("CLIENT".equalsIgnoreCase(u.getRole())) return "Client";
        if ("PARTENAIRE".equalsIgnoreCase(u.getRole())) return "Partenaire";
        if ("ADMIN".equalsIgnoreCase(u.getProfil())) return "Administrateur";
        if ("MANAGER".equalsIgnoreCase(u.getProfil())) return "Manager";
        return "Collaborateur";
    }

    private String buildResume(String action, String who, String projetNom, String details) {
        String actor = (who != null && !who.isBlank()) ? who : "Un utilisateur";
        String cible = (details != null && !details.isBlank()) ? details : null;
        String projet = (projetNom != null && !projetNom.isBlank()) ? " (projet « " + projetNom + " »)" : "";

        if (action == null) {
            return actor + " a effectué une action.";
        }

        return switch (action) {
            case "CONNEXION" -> actor + " s'est connecté(e).";
            case "INSCRIPTION" -> actor + " a créé le compte entreprise" + (cible != null ? " « " + cible + " »" : "") + ".";
            case "CLIENT_CREE" -> actor + " a créé le compte client" + suffix(cible) + ".";
            case "CLIENT_MODIFIE" -> actor + " a modifié le compte client" + suffix(cible) + ".";
            case "CLIENT_STATUT" -> actor + " a changé le statut du client" + suffix(cible) + ".";
            case "CLIENT_MDP_REINITIALISE" -> actor + " a réinitialisé le mot de passe du client" + suffix(cible) + ".";
            case "PARTENAIRE_CREE" -> actor + " a créé le compte partenaire" + suffix(cible) + ".";
            case "PARTENAIRE_MODIFIE" -> actor + " a modifié le compte partenaire" + suffix(cible) + ".";
            case "PARTENAIRE_STATUT" -> actor + " a changé le statut du partenaire" + suffix(cible) + ".";
            case "PARTENAIRE_MDP_REINITIALISE" -> actor + " a réinitialisé le mot de passe du partenaire" + suffix(cible) + ".";
            case "MANAGER_CREE" -> actor + " a créé le compte manager" + suffix(cible) + ".";
            case "MANAGER_MODIFIE" -> actor + " a modifié le compte manager" + suffix(cible) + ".";
            case "MANAGER_STATUT" -> actor + " a changé le statut du manager" + suffix(cible) + ".";
            case "MANAGER_MDP_REINITIALISE" -> actor + " a réinitialisé le mot de passe du manager" + suffix(cible) + ".";
            case "MANAGER_SUPPRIME" -> actor + " a supprimé ou désactivé le manager" + suffix(cible) + ".";
            case "PROJET_CREE" -> actor + " a créé le projet" + suffix(cible) + ".";
            case "DEMANDE_CONVERTIE" -> actor + " a converti la demande" + suffix(cible) + " en projet.";
            case "PROJET_STATUT" -> actor + " a changé le statut du projet" + suffix(cible != null ? cible : projetNom) + ".";
            case "WORKFLOW_DECISION" -> actor + " a pris une décision de workflow" + suffix(cible) + projet + ".";
            case "SUJET_CREE" -> actor + " a créé l'étape" + suffix(cible) + projet + ".";
            case "SOUMIS_VALIDATION" -> actor + " a soumis une étape à validation" + suffix(cible) + projet + ".";
            case "VALIDE" -> actor + " a validé l'étape" + suffix(cible) + projet + ".";
            case "VALIDATION_PARTIELLE" -> actor + " a signé la validation partielle (1/2) de l'étape" + suffix(cible) + projet + ".";
            case "REOUVERTURE" -> actor + " a demandé une révision de l'étape" + suffix(cible) + projet + ".";
            case "MESSAGE" -> actor + " a envoyé un message sur l'étape" + suffix(cible) + projet + ".";
            case "WORKFLOW_MODELE_CREE" -> actor + " a créé le modèle de workflow" + suffix(cible) + ".";
            case "WORKFLOW_MODELE_MODIFIE" -> actor + " a modifié le modèle de workflow" + suffix(cible) + ".";
            case "WORKFLOW_MODELE_SUPPRIME" -> actor + " a supprimé le modèle de workflow" + suffix(cible) + ".";
            case "WORKFLOW_APPLIQUE" -> actor + " a appliqué un modèle de workflow" + suffix(cible) + projet + ".";
            case "TACHE_CREEE" -> actor + " a créé la tâche" + suffix(cible) + projet + ".";
            case "TACHE_STATUT" -> actor + " a changé le statut de la tâche" + suffix(cible) + ".";
            case "REUNION_CREEE" -> actor + " a créé la réunion" + suffix(cible) + projet + ".";
            case "REUNION_MODIFIEE" -> actor + " a modifié la réunion" + suffix(cible) + projet + ".";
            case "REUNION_REPONSE" -> actor + " a répondu à une invitation de réunion" + suffix(cible) + ".";
            case "UPLOAD" -> actor + " a déposé un document" + suffix(cible) + projet + ".";
            case "SUPPRESSION" -> actor + " a supprimé un document" + suffix(cible) + projet + ".";
            default -> actor + " a effectué l'action « " + action + " »" + suffix(cible) + ".";
        };
    }

    private String suffix(String cible) {
        return cible != null ? " « " + cible + " »" : "";
    }
}
