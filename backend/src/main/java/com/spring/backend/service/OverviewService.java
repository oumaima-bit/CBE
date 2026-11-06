package com.spring.backend.service;

import com.spring.backend.dto.overview.OverviewProjectItem;
import com.spring.backend.dto.overview.OverviewResponse;
import com.spring.backend.dto.project.ProjectResponseDto;
import com.spring.backend.dto.reunion.ReunionResponse;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class OverviewService {

    private final ProjectService projectService;
    private final ClientService clientService;
    private final PartnerService partnerService;
    private final ReunionService reunionService;
    private final UtilisateurRepository utilisateurRepository;

    @Transactional(readOnly = true)
    public OverviewResponse getOverview(Utilisateur user) {
        if (user == null || user.getEntreprise() == null) {
            throw new IllegalArgumentException("Authentification requise.");
        }

        boolean isAdmin = "ADMIN".equalsIgnoreCase(user.getProfil());
        boolean isManager = "MANAGER".equalsIgnoreCase(user.getProfil());

        List<ProjectResponseDto> projects = projectService.getAllProjects(user);
        List<?> clients = clientService.getAllClients(user, false);
        List<?> partners = partnerService.getAllPartners(user, null, null, false);
        List<ReunionResponse> reunions = reunionService.getReunionsEntreprise(user);

        LocalDateTime now = LocalDateTime.now();
        List<ReunionResponse> upcoming = reunions.stream()
                .filter(r -> r.getDateDebut() != null
                        && !"ANNULEE".equalsIgnoreCase(r.getStatut())
                        && !r.getDateDebut().isBefore(now))
                .sorted(Comparator.comparing(ReunionResponse::getDateDebut))
                .toList();

        long enCours = projects.stream()
                .filter(p -> {
                    String s = p.getStatut() != null ? p.getStatut().toUpperCase(Locale.ROOT) : "";
                    return s.contains("ACTIF") || s.contains("COURS");
                })
                .count();

        List<String> alertes = new ArrayList<>();
        if (isManager && projects.isEmpty()) {
            alertes.add("Aucun projet ne vous est encore assigné.");
        }
        long aValider = projects.stream()
                .mapToLong(p -> p.getSujetsEnAttente() != null ? p.getSujetsEnAttente() : 0)
                .sum();
        if (aValider > 0) {
            alertes.add(aValider + " étape(s) en attente de validation.");
        }
        long soon = upcoming.stream()
                .filter(r -> r.getDateDebut() != null && r.getDateDebut().isBefore(now.plusHours(48)))
                .count();
        if (soon > 0) {
            alertes.add(soon + " réunion(s) dans les 48 prochaines heures.");
        }

        Long nbManagers = null;
        Long nbInvitations = null;
        if (isAdmin) {
            var managers = utilisateurRepository.findByEntrepriseIdAndProfilOrderByCreatedAtDesc(
                    user.getEntreprise().getId(), "MANAGER");
            nbManagers = (long) managers.size();
            nbInvitations = managers.stream().filter(m -> Boolean.TRUE.equals(m.getMustChangePassword())).count();
            if (nbInvitations > 0) {
                alertes.add(nbInvitations + " manager(s) n'ont pas encore activé leur compte.");
            }
            if (projects.isEmpty()) {
                alertes.add("Aucun projet n'a encore été créé pour l'entreprise.");
            }
        }

        List<OverviewProjectItem> recents = projects.stream()
                .limit(5)
                .map(p -> OverviewProjectItem.builder()
                        .id(p.getId())
                        .nom(p.getNom())
                        .code(p.getCode())
                        .statut(p.getStatut())
                        .clientNom(p.getClientNom())
                        .build())
                .toList();

        return OverviewResponse.builder()
                .profil(user.getProfil())
                .nbProjets(projects.size())
                .nbProjetsEnCours(enCours)
                .nbClients(clients.size())
                .nbPartenaires(partners.size())
                .nbReunionsAVenir(upcoming.size())
                .nbManagers(nbManagers)
                .nbInvitationsEnAttente(nbInvitations)
                .projetsRecents(recents)
                .prochainesReunions(upcoming.stream().limit(5).toList())
                .alertes(alertes)
                .build();
    }
}
