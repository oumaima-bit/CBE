package com.spring.backend.service;

import com.spring.backend.dto.reunion.CreateReunionRequest;
import com.spring.backend.dto.reunion.ParticipantDto;
import com.spring.backend.dto.reunion.ReunionResponse;
import com.spring.backend.dto.reunion.UpdateReunionRequest;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ReunionService {

    private final ReunionRepository reunionRepository;
    private final ReunionParticipantRepository reunionParticipantRepository;
    private final ProjetRepository projetRepository;
    private final VoletRepository voletRepository;
    private final UtilisateurRepository utilisateurRepository;
    private final JournalAuditService journalAuditService;

    @Transactional
    public ReunionResponse createReunion(Utilisateur currentUser, CreateReunionRequest req) {
        requireEntrepriseTeam(currentUser, "La planification de réunion est réservée à l'équipe CBE.");

        Projet projet = projetRepository.findByIdAndEntrepriseId(req.getProjetId(), currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ou accès non autorisé."));

        if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())) {
            if (projet.getManager() == null || !projet.getManager().getId().equals(currentUser.getId())) {
                throw new SecurityException("Accès non autorisé : vous n'êtes pas assigné à ce projet.");
            }
        }

        Volet volet = null;
        if (req.getVoletId() != null) {
            volet = voletRepository.findById(req.getVoletId()).orElse(null);
            if (volet != null && (volet.getProjet() == null || !volet.getProjet().getId().equals(projet.getId()))) {
                throw new IllegalArgumentException("Le volet sélectionné n'appartient pas à ce projet.");
            }
        }
        if (volet == null) {
            String voletType = "PARTENAIRE".equalsIgnoreCase(req.getVoletType()) ? "PARTENAIRE" : "CLIENT";
            volet = voletRepository.findByProjetIdAndType(projet.getId(), voletType)
                    .orElse(voletRepository.findByProjetIdAndType(projet.getId(), "CLIENT").orElse(null));
        }

        // Calculate dateFin if not provided
        LocalDateTime dateFin = req.getDateFin();
        if (dateFin == null && req.getDateDebut() != null) {
            dateFin = req.getDateDebut().plusMinutes(60);
        }

        Reunion reunion = Reunion.builder()
                .projet(projet)
                .volet(volet)
                .titre(req.getTitre())
                .description(req.getDescription())
                .dateDebut(req.getDateDebut())
                .dateFin(dateFin)
                .lienVisio(req.getLienVisio())
                .type(req.getType() != null ? req.getType() : "CONFERENCE")
                .statut("PLANIFIEE")
                .auteur(currentUser)
                .participants(new ArrayList<>())
                .build();

        final Reunion savedReunion = reunionRepository.save(reunion);
        final Volet savedVolet = volet;

        java.util.LinkedHashSet<Long> inviteIds = new java.util.LinkedHashSet<>();
        if (req.getParticipantIds() != null) {
            inviteIds.addAll(req.getParticipantIds());
        }
        if (projet.getClient() != null) {
            inviteIds.add(projet.getClient().getId());
        }
        if (savedVolet != null && savedVolet.getPartenaire() != null) {
            inviteIds.add(savedVolet.getPartenaire().getId());
        }
        inviteIds.remove(currentUser.getId());

        for (Long userId : inviteIds) {
            utilisateurRepository.findById(userId).ifPresent(user -> {
                ReunionParticipant participant = ReunionParticipant.builder()
                        .id(new ReunionParticipantId(savedReunion.getId(), user.getId()))
                        .reunion(savedReunion)
                        .utilisateur(user)
                        .reponse("EN_ATTENTE")
                        .build();
                reunionParticipantRepository.save(participant);
            });
        }

        // Log action
        journalAuditService.logUserAction(currentUser, projet.getId(),
                volet != null ? volet.getId() : null,
                "REUNION_CREEE", "REUNION", savedReunion.getId(), req.getTitre());

        return toResponse(reunionRepository.findById(savedReunion.getId()).orElse(savedReunion));
    }

    @Transactional(readOnly = true)
    public List<ReunionResponse> getReunionsByProject(Utilisateur currentUser, Long projetId) {
        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            projetRepository.findById(projetId)
                    .filter(p -> p.getClient() != null && p.getClient().getId().equals(currentUser.getId()))
                    .orElseThrow(() -> new SecurityException("Accès non autorisé à ce projet."));
        } else {
            projetRepository.findByIdAndEntrepriseId(projetId, currentUser.getEntreprise().getId())
                    .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ou accès non autorisé."));
        }

        return reunionRepository.findByProjetIdOrderByDateDebutAsc(projetId)
                .stream().map(this::toResponse).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public ReunionResponse getReunionById(Utilisateur currentUser, Long reunionId) {
        Reunion reunion = reunionRepository.findById(reunionId)
                .orElseThrow(() -> new IllegalArgumentException("Réunion introuvable."));

        // Verify access via company or client
        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            boolean isClientOfProject = reunion.getProjet().getClient() != null &&
                    reunion.getProjet().getClient().getId().equals(currentUser.getId());
            boolean isParticipant = reunion.getParticipants() != null &&
                    reunion.getParticipants().stream().anyMatch(p -> p.getUtilisateur().getId().equals(currentUser.getId()));
            if (!isClientOfProject && !isParticipant) {
                throw new SecurityException("Accès non autorisé.");
            }
        } else if (!reunion.getProjet().getEntreprise().getId().equals(currentUser.getEntreprise().getId())) {
            throw new SecurityException("Accès non autorisé.");
        }

        return toResponse(reunion);
    }

    @Transactional
    public ReunionResponse updateReunion(Utilisateur currentUser, Long reunionId, UpdateReunionRequest req) {
        requireEntrepriseTeam(currentUser, "La modification de réunion est réservée à l'équipe CBE.");

        Reunion reunion = reunionRepository.findById(reunionId)
                .orElseThrow(() -> new IllegalArgumentException("Réunion introuvable."));

        if (!reunion.getProjet().getEntreprise().getId().equals(currentUser.getEntreprise().getId())) {
            throw new SecurityException("Accès non autorisé.");
        }

        if (req.getTitre() != null) reunion.setTitre(req.getTitre());
        if (req.getDescription() != null) reunion.setDescription(req.getDescription());
        if (req.getDateDebut() != null) reunion.setDateDebut(req.getDateDebut());
        if (req.getDateFin() != null) reunion.setDateFin(req.getDateFin());
        if (req.getLienVisio() != null) reunion.setLienVisio(req.getLienVisio());
        if (req.getType() != null) reunion.setType(req.getType());
        if (req.getStatut() != null) reunion.setStatut(req.getStatut());
        if (req.getCompteRendu() != null) reunion.setCompteRendu(req.getCompteRendu());

        // If dateDebut updated and dateFin not, recalculate
        if (req.getDateDebut() != null && req.getDateFin() == null) {
            reunion.setDateFin(req.getDateDebut().plusMinutes(60));
        }

        // Update participants if provided
        final Reunion currentReunion = reunion;
        if (req.getParticipantIds() != null) {
            // Remove old participants
            reunionParticipantRepository.deleteAll(
                    reunionParticipantRepository.findByReunionId(reunionId)
            );

            // Add new participants
            for (Long userId : req.getParticipantIds()) {
                utilisateurRepository.findById(userId).ifPresent(user -> {
                    ReunionParticipant participant = ReunionParticipant.builder()
                            .id(new ReunionParticipantId(reunionId, user.getId()))
                            .reunion(currentReunion)
                            .utilisateur(user)
                            .reponse("EN_ATTENTE")
                            .build();
                    reunionParticipantRepository.save(participant);
                });
            }
        }

        Reunion saved = reunionRepository.save(reunion);
        journalAuditService.logUserAction(currentUser, reunion.getProjet().getId(), null,
                "REUNION_MODIFIEE", "REUNION", saved.getId(), saved.getTitre());
        return toResponse(saved);
    }

    @Transactional
    public void deleteReunion(Utilisateur currentUser, Long reunionId) {
        requireEntrepriseTeam(currentUser, "L'annulation de réunion est réservée à l'équipe CBE.");

        Reunion reunion = reunionRepository.findById(reunionId)
                .orElseThrow(() -> new IllegalArgumentException("Réunion introuvable."));

        Long entrepriseId = reunion.getProjet() != null && reunion.getProjet().getEntreprise() != null
                ? reunion.getProjet().getEntreprise().getId()
                : (reunion.getEntreprise() != null ? reunion.getEntreprise().getId() : null);

        if (entrepriseId != null && !entrepriseId.equals(currentUser.getEntreprise().getId())) {
            throw new SecurityException("Accès non autorisé.");
        }

        reunion.setStatut("ANNULEE");
        reunionRepository.save(reunion);
        journalAuditService.logUserAction(currentUser, reunion.getProjet().getId(), null,
                "REUNION_MODIFIEE", "REUNION", reunion.getId(), reunion.getTitre() + " → annulée");
    }

    @Transactional
    public ReunionResponse repondreInvitation(Utilisateur currentUser, Long reunionId, String reponse) {
        Reunion reunion = reunionRepository.findById(reunionId)
                .orElseThrow(() -> new IllegalArgumentException("Réunion introuvable."));

        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())
                && reunion.getProjet() != null && isProjetCloture(reunion.getProjet())) {
            throw new SecurityException("Le projet est clôturé, aucune réponse possible.");
        }

        ReunionParticipant participant = reunionParticipantRepository
                .findByReunionIdAndUtilisateurId(reunionId, currentUser.getId())
                .orElseGet(() -> {
                    boolean isLegit = (reunion.getProjet().getClient() != null && reunion.getProjet().getClient().getId().equals(currentUser.getId()))
                            || (reunion.getVolet() != null && reunion.getVolet().getPartenaire() != null && reunion.getVolet().getPartenaire().getId().equals(currentUser.getId()))
                            || (reunion.getProjet().getEntreprise() != null && currentUser.getEntreprise() != null && reunion.getProjet().getEntreprise().getId().equals(currentUser.getEntreprise().getId()));
                    if (!isLegit) {
                        throw new IllegalArgumentException("Vous n'êtes pas participant à cette réunion.");
                    }
                    ReunionParticipant newP = ReunionParticipant.builder()
                            .id(new ReunionParticipantId(reunion.getId(), currentUser.getId()))
                            .reunion(reunion)
                            .utilisateur(currentUser)
                            .reponse("EN_ATTENTE")
                            .build();
                    return reunionParticipantRepository.save(newP);
                });

        participant.setReponse(reponse);
        reunionParticipantRepository.save(participant);
        journalAuditService.logUserAction(currentUser, reunion.getProjet().getId(), null,
                "REUNION_REPONSE", "REUNION", reunion.getId(), reunion.getTitre() + " → " + reponse);

        return toResponse(reunion);
    }

    @Transactional(readOnly = true)
    public List<ReunionResponse> getReunionsEntreprise(Utilisateur currentUser) {
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";
        if ("CLIENT".equals(role)) {
            return reunionRepository.findByClientIdOrParticipant(currentUser.getId())
                    .stream().map(this::toResponse).collect(Collectors.toList());
        }
        if ("MANAGER".equalsIgnoreCase(currentUser.getProfil()) || "MANAGER".equalsIgnoreCase(role)) {
            return reunionRepository.findByEntrepriseId(currentUser.getEntreprise().getId())
                    .stream()
                    .filter(reunion -> (reunion.getProjet() != null && reunion.getProjet().getManager() != null && reunion.getProjet().getManager().getId().equals(currentUser.getId()))
                            || (reunion.getAuteur() != null && reunion.getAuteur().getId().equals(currentUser.getId()))
                            || (reunion.getParticipants() != null && reunion.getParticipants().stream().anyMatch(p -> p.getUtilisateur().getId().equals(currentUser.getId()))))
                    .map(this::toResponse)
                    .collect(Collectors.toList());
        }
        return reunionRepository.findByEntrepriseId(currentUser.getEntreprise().getId())
                .stream().map(this::toResponse).collect(Collectors.toList());
    }

    private void requireEntrepriseTeam(Utilisateur currentUser, String message) {
        if (currentUser == null || currentUser.getEntreprise() == null
                || "CLIENT".equalsIgnoreCase(currentUser.getRole())
                || "PARTENAIRE".equalsIgnoreCase(currentUser.getRole())) {
            throw new SecurityException(message);
        }
    }

    private boolean isProjetCloture(Projet projet) {
        if (projet == null || projet.getStatut() == null) return false;
        String statut = projet.getStatut();
        return "CLOTURE".equalsIgnoreCase(statut) || "TERMINE".equalsIgnoreCase(statut);
    }

    private ReunionResponse toResponse(Reunion reunion) {
        List<ParticipantDto> participantDtos = reunionParticipantRepository
                .findByReunionId(reunion.getId())
                .stream()
                .map(p -> ParticipantDto.builder()
                        .userId(p.getUtilisateur().getId())
                        .nom(p.getUtilisateur().getNom())
                        .prenom(p.getUtilisateur().getPrenom())
                        .email(p.getUtilisateur().getEmail())
                        .reponse(p.getReponse())
                        .build())
                .collect(Collectors.toList());

        Long projetId = reunion.getProjet() != null ? reunion.getProjet().getId() : null;
        String projetNom = reunion.getProjet() != null
                ? reunion.getProjet().getNom()
                : (reunion.getDemande() != null ? ("Demande: " + reunion.getDemande().getTitre()) : "Général");

        Volet volet = reunion.getVolet();
        String voletType = volet != null && volet.getType() != null ? volet.getType() : "CLIENT";
        String voletNom = "PARTENAIRE".equalsIgnoreCase(voletType) ? "Volet partenaire" : "Volet client";
        String clientNom = (reunion.getProjet() != null && reunion.getProjet().getClient() != null)
                ? (reunion.getProjet().getClient().getRaisonSociale() != null
                    ? reunion.getProjet().getClient().getRaisonSociale()
                    : (reunion.getProjet().getClient().getPrenom() + " " + reunion.getProjet().getClient().getNom()).trim())
                : null;
        String partenaireNom = (volet != null && volet.getPartenaire() != null)
                ? (volet.getPartenaire().getRaisonSociale() != null
                    ? volet.getPartenaire().getRaisonSociale()
                    : (volet.getPartenaire().getPrenom() + " " + volet.getPartenaire().getNom()).trim())
                : null;
        String avecNom = "PARTENAIRE".equalsIgnoreCase(voletType) ? partenaireNom : clientNom;

        return ReunionResponse.builder()
                .id(reunion.getId())
                .projetId(projetId)
                .projetNom(projetNom)
                .demandeId(reunion.getDemande() != null ? reunion.getDemande().getId() : null)
                .voletId(volet != null ? volet.getId() : null)
                .voletType(voletType)
                .voletNom(voletNom)
                .avecNom(avecNom)
                .clientNom(clientNom)
                .partenaireNom(partenaireNom)
                .titre(reunion.getTitre())
                .description(reunion.getDescription())
                .dateDebut(reunion.getDateDebut())
                .dateFin(reunion.getDateFin())
                .lienVisio(reunion.getLienVisio())
                .statut(reunion.getStatut())
                .type(reunion.getType())
                .compteRendu(reunion.getCompteRendu())
                .auteurId(reunion.getAuteur() != null ? reunion.getAuteur().getId() : null)
                .auteurNom(reunion.getAuteur() != null ? (reunion.getAuteur().getPrenom() + " " + reunion.getAuteur().getNom()) : null)
                .participants(participantDtos)
                .createdAt(reunion.getCreatedAt())
                .build();
    }
}
