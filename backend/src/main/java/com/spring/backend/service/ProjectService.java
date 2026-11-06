package com.spring.backend.service;

import com.spring.backend.dto.project.*;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ProjectService {

    private final ProjetRepository projetRepository;
    private final VoletRepository voletRepository;
    private final WorkflowEtapeRepository workflowEtapeRepository;
    private final UtilisateurRepository utilisateurRepository;
    private final TacheRepository tacheRepository;
    private final EchangeEvenementRepository echangeEvenementRepository;
    private final PasswordEncoder passwordEncoder;
    private final JournalAuditService journalAuditService;

    private static final DateTimeFormatter DISPLAY_DATE_FORMAT = DateTimeFormatter.ofPattern("dd MMMM yyyy",
            Locale.FRENCH);

    /**
     * Crée un nouveau projet avec ses volets (Client et Partenaires) et ses étapes
     * de workflow.
     */
    @Transactional
    public ProjectResponseDto createProject(ProjectCreateRequest request, Utilisateur currentUser) {
        if (!"ENTREPRISE".equalsIgnoreCase(currentUser.getRole())) {
            throw new SecurityException(
                    "Seuls les collaborateurs de l'entreprise (Admin ou Manager) peuvent créer un projet.");
        }

        Entreprise entreprise = currentUser.getEntreprise();
        if (entreprise == null) {
            throw new IllegalArgumentException("Entreprise introuvable pour l'utilisateur courant.");
        }

        // 1. Validation du Client
        Utilisateur client = utilisateurRepository.findByIdAndEntrepriseIdAndRole(
                request.getClientId(), entreprise.getId(), "CLIENT")
                .orElseThrow(() -> new IllegalArgumentException(
                        "Client introuvable ou n'appartient pas à votre entreprise."));

        // 2. Validation du Manager
        Utilisateur manager = null;
        if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())) {
            // Par défaut, le Manager créateur est assigné à son projet
            manager = currentUser;
        } else if (request.getManagerId() != null) {
            manager = utilisateurRepository.findByIdAndEntrepriseId(request.getManagerId(), entreprise.getId())
                    .orElse(null);
        }
        if (manager == null) {
            if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())) {
                manager = currentUser;
            } else {
                List<Utilisateur> managers = utilisateurRepository.findByEntrepriseIdAndProfil(entreprise.getId(),
                        "MANAGER");
                manager = managers.isEmpty() ? currentUser : managers.get(0);
            }
        }

        String code = resolveUniqueProjectCode(entreprise.getId(), request.getCode());

        // 4. Dates
        LocalDate dateDebut = request.getDateDebut() != null ? request.getDateDebut() : LocalDate.now();
        LocalDate dateFin = request.getDateFin() != null ? request.getDateFin() : request.getDateEcheance();

        // 5. Instanciation du Projet
        Projet projet = Projet.builder()
                .entreprise(entreprise)
                .manager(manager)
                .client(client)
                .nom(request.getNom().trim())
                .code(code)
                .description(request.getDescription())
                .statut(normalizeProjectStatut(request.getStatut()))
                .dateDebut(dateDebut)
                .dateFin(dateFin)
                .createdBy(currentUser)
                .build();

        // 6. Volet CLIENT (Obligatoire, RG-01)
        Volet voletClient = Volet.builder()
                .type("CLIENT")
                .statut("ACTIF")
                .build();

        List<StepDto> clientStepsInput = request.getClientWorkflow();
        if (clientStepsInput != null && !clientStepsInput.isEmpty()) {
            for (int i = 0; i < clientStepsInput.size(); i++) {
                StepDto stepDto = clientStepsInput.get(i);
                int order = i + 1;
                String role = normalizeRole(stepDto.getValidateur(), stepDto.getRoleAutorise(), "ENTREPRISE");
                WorkflowEtape etape = WorkflowEtape.builder()
                        .ordre(order)
                        .nom(stepDto.getNom() != null ? stepDto.getNom().trim() : "Étape " + order)
                        .roleAutorise(role)
                        .actionsPossibles(stepDto.getActionsPossibles() != null ? stepDto.getActionsPossibles()
                                : "APPROUVER,REJETER")
                        .statut("EN_COURS")
                        .conditionsPassage(stepDto.getConditionsPassage())
                        .build();
                voletClient.addEtape(etape);
            }
        } else {
            String[] defaultClientSujets = { "Cadrage", "Validation des livrables", "Recette",
                    "Clôture et recette finale" };
            String[] defaultClientRoles = { "ENTREPRISE", "CLIENT", "CLIENT", "CLIENT" };
            for (int i = 0; i < defaultClientSujets.length; i++) {
                int order = i + 1;
                WorkflowEtape etape = WorkflowEtape.builder()
                        .ordre(order)
                        .nom(defaultClientSujets[i])
                        .roleAutorise(defaultClientRoles[i])
                        .actionsPossibles("APPROUVER,ROUVRIR")
                        .statut("EN_COURS")
                        .build();
                voletClient.addEtape(etape);
            }
        }
        projet.addVolet(voletClient);

        // 7. Volets PARTENAIRE (Optionnels)
        if (request.getPartnerIds() != null && !request.getPartnerIds().isEmpty()) {
            for (Long partnerId : request.getPartnerIds()) {
                Utilisateur partner = utilisateurRepository.findByIdAndEntrepriseIdAndRole(
                        partnerId, entreprise.getId(), "PARTENAIRE").orElse(null);

                if (partner != null) {
                    Volet voletPartenaire = Volet.builder()
                            .type("PARTENAIRE")
                            .partenaire(partner)
                            .statut("ACTIF")
                            .build();

                    List<StepDto> partnerStepsInput = request.getPartnerWorkflows() != null
                            ? request.getPartnerWorkflows().get(partnerId)
                            : null;

                    if (partnerStepsInput != null && !partnerStepsInput.isEmpty()) {
                        for (int i = 0; i < partnerStepsInput.size(); i++) {
                            StepDto stepDto = partnerStepsInput.get(i);
                            int order = i + 1;
                            String role = normalizeRole(stepDto.getValidateur(), stepDto.getRoleAutorise(),
                                    "ENTREPRISE");
                            WorkflowEtape etape = WorkflowEtape.builder()
                                    .ordre(order)
                                    .nom(stepDto.getNom() != null ? stepDto.getNom().trim() : "Étape " + order)
                                    .roleAutorise(role)
                                    .actionsPossibles(
                                            stepDto.getActionsPossibles() != null ? stepDto.getActionsPossibles()
                                                    : "APPROUVER,REJETER")
                                    .statut("EN_COURS")
                                    .conditionsPassage(stepDto.getConditionsPassage())
                                    .build();
                            voletPartenaire.addEtape(etape);
                        }
                    } else {
                        String[] defaultPartnerSujets = { "Brief technique", "Livraison", "Approbation" };
                        String[] defaultPartnerRoles = { "ENTREPRISE", "ENTREPRISE", "PARTENAIRE" };
                        for (int i = 0; i < defaultPartnerSujets.length; i++) {
                            int order = i + 1;
                            WorkflowEtape etape = WorkflowEtape.builder()
                                    .ordre(order)
                                    .nom(defaultPartnerSujets[i])
                                    .roleAutorise(defaultPartnerRoles[i])
                                    .actionsPossibles("APPROUVER,ROUVRIR")
                                    .statut("EN_COURS")
                                    .build();
                            voletPartenaire.addEtape(etape);
                        }
                    }
                    projet.addVolet(voletPartenaire);
                }
            }
        }

        // 8. Sauvegarde en cascade
        Projet saved = projetRepository.save(projet);
        seedSujetCreationEvents(saved, currentUser);
        log.info("Projet créé avec succès: ID={}, Code={}", saved.getId(), saved.getCode());
        journalAuditService.logUserAction(currentUser, saved.getId(), null, "PROJET_CREE", "PROJET",
                saved.getId(), saved.getNom());

        return mapToDto(saved, currentUser);
    }

    /**
     * Récupère la liste de tous les projets accessibles par l'utilisateur connecté.
     */
    @Transactional(readOnly = true)
    public List<ProjectResponseDto> getAllProjects(Utilisateur currentUser) {
        List<Projet> list;
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";

        if ("CLIENT".equals(role)) {
            list = projetRepository.findByClientIdOrderByCreatedAtDesc(currentUser.getId());
        } else if ("PARTENAIRE".equals(role)) {
            list = projetRepository.findByPartenaireId(currentUser.getId());
        } else {
            // Entreprise (Admin ou Manager)
            Long entrepriseId = currentUser.getEntreprise() != null ? currentUser.getEntreprise().getId() : null;
            if (entrepriseId == null)
                return Collections.emptyList();
            if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())) {
                list = projetRepository.findByManagerIdOrderByCreatedAtDesc(currentUser.getId());
            } else {
                list = projetRepository.findByEntrepriseIdOrderByCreatedAtDesc(entrepriseId);
            }
        }

        return list.stream().map(p -> mapToDto(p, currentUser)).collect(Collectors.toList());
    }

    /**
     * Récupère un projet par son ID avec vérification des droits.
     */
    @Transactional(readOnly = true)
    public ProjectResponseDto getProjectById(Long id, Utilisateur currentUser) {
        Projet projet = projetRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable avec l'ID: " + id));

        verifyAccess(projet, currentUser);
        return mapToDto(projet, currentUser);
    }

    /**
     * Met à jour le statut d'un projet.
     */
    @Transactional
    public ProjectResponseDto updateProjectStatus(Long id, String newStatus, Utilisateur currentUser) {
        Projet projet = projetRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable avec l'ID: " + id));

        verifyEnterpriseOnly(currentUser);
        verifyAccess(projet, currentUser);
        String normalized = normalizeProjectStatut(newStatus);
        projet.setStatut(normalized);
        Projet saved = projetRepository.save(projet);
        journalAuditService.logUserAction(currentUser, saved.getId(), null, "PROJET_STATUT", "PROJET",
                saved.getId(), saved.getNom() + " -> " + normalized);
        return mapToDto(saved, currentUser);
    }

    /**
     * Action sur un sujet d'échange (message, soumission, validation, réouverture).
     * Le projet ne recule pas : seul le sujet change de statut, l'historique reste
     * linéaire.
     */
    @Transactional
    public StepDto makeStepDecision(Long stepId, StepDecisionRequest request, Utilisateur currentUser) {
        WorkflowEtape etape = workflowEtapeRepository.findById(stepId)
                .orElseThrow(() -> new IllegalArgumentException("Étape introuvable avec l'ID: " + stepId));

        Volet volet = etape.getVolet();
        Projet projet = volet.getProjet();
        verifyAccess(projet, currentUser);
        if ("CLOTURE".equalsIgnoreCase(projet.getStatut()) || "TERMINE".equalsIgnoreCase(projet.getStatut())) {
            throw new IllegalStateException("Le projet est clôturé, aucune validation autorisée.");
        }
        verifyVoletParticipant(volet, currentUser);

        String action = request.getAction() != null ? request.getAction().trim().toUpperCase() : "";
        String commentaire = request.getCommentaire() != null ? request.getCommentaire().trim() : "";

        // Bloquer les modifications si le projet est archivé ou en pause
        String projetStatut = (projet.getStatut() != null) ? projet.getStatut().toUpperCase() : "";
        if ("ARCHIVE".equals(projetStatut) || "CLOTURE".equals(projetStatut) || "TERMINE".equals(projetStatut)) {
            throw new IllegalStateException("Ce projet est archivé. Aucune modification du workflow n'est autorisée.");
        }
        if ("EN_PAUSE".equals(projetStatut)) {
            if (!"MESSAGE".equalsIgnoreCase(action)) {
                throw new IllegalStateException(
                        "Ce projet est en pause. Les validations et renvois sont suspendus. Seuls les messages sont autorisés.");
            }
        }

        String current = normalizeSujetStatut(etape.getStatut());

        String eventType;
        String statutApres = current;

        switch (action) {
            case "MESSAGE" -> {
                if (isClosed(current)) {
                    throw new IllegalArgumentException(
                            "Cette étape est validée. Rouvrez-la avec un motif pour continuer l'échange.");
                }
                if (commentaire.isBlank()) {
                    throw new IllegalArgumentException("Le message ne peut pas être vide.");
                }
                eventType = "MESSAGE";
            }
            case "SOUMETTRE_VALIDATION" -> {
                if (!isEntreprise(currentUser)) {
                    throw new SecurityException("Seule l'entreprise peut soumettre une étape à validation.");
                }
                if (isClosed(current)) {
                    throw new IllegalArgumentException("Cette étape est déjà validée. Rouvrez-la pour la modifier.");
                }
                statutApres = "EN_ATTENTE_VALIDATION";
                eventType = "SOUMIS_VALIDATION";
            }
            case "APPROUVER" -> {
                if (!canValidateSujet(etape, currentUser)) {
                    throw new SecurityException(
                            "Vous n'êtes pas habilité à valider cette étape ou vous avez déjà validé votre composante.");
                }
                if (isClosed(current)) {
                    throw new IllegalArgumentException("Cette étape est déjà clôturée.");
                }

                String roleAut = etape.getRoleAutorise() != null ? etape.getRoleAutorise().toUpperCase() : "ENTREPRISE";
                boolean isEnt = isEntreprise(currentUser);
                String userFullName = (currentUser.getPrenom() + " " + currentUser.getNom()).trim();

                if (roleAut.contains("DOUBLE")) {
                    if (isEnt) {
                        etape.setValideParEntreprise(true);
                        etape.setEntrepriseValidateurNom(userFullName);
                        etape.setEntrepriseValideAt(LocalDateTime.now());
                    } else {
                        etape.setValideParTiers(true);
                        etape.setTiersValidateurNom(userFullName);
                        etape.setTiersValideAt(LocalDateTime.now());
                    }

                    boolean entOk = Boolean.TRUE.equals(etape.getValideParEntreprise());
                    boolean tiersOk = Boolean.TRUE.equals(etape.getValideParTiers());

                    if (entOk && tiersOk) {
                        statutApres = "VALIDEE";
                        eventType = "VALIDE";
                        etape.setDecisionAction("APPROUVER");
                        etape.setDecisionPar(currentUser);
                        etape.setDecisionAt(LocalDateTime.now());
                        etape.setDecisionCommentaire(commentaire.isBlank()
                                ? "Double validation finalisée (Entreprise & "
                                        + (volet.getType().equals("CLIENT") ? "Client" : "Partenaire") + ")."
                                : commentaire);
                        unlockNextStep(volet, etape);
                    } else {
                        statutApres = "EN_ATTENTE_VALIDATION";
                        eventType = "VALIDATION_PARTIELLE";
                        etape.setDecisionAction("APPROUVER_PARTIEL");
                        etape.setDecisionPar(currentUser);
                        etape.setDecisionAt(LocalDateTime.now());
                        String signataire = isEnt ? "l'Entreprise (" + userFullName + ")"
                                : (volet.getType().equals("CLIENT") ? "le Client" : "le Partenaire") + " ("
                                        + userFullName + ")";
                        String enAttenteDe = isEnt ? (volet.getType().equals("CLIENT") ? "du Client" : "du Partenaire")
                                : "de l'Entreprise";
                        etape.setDecisionCommentaire("Validé par " + signataire
                                + ". En attente de la seconde validation " + enAttenteDe + ".");
                    }
                } else {
                    statutApres = "VALIDEE";
                    eventType = "VALIDE";
                    etape.setDecisionAction("APPROUVER");
                    etape.setDecisionPar(currentUser);
                    etape.setDecisionAt(LocalDateTime.now());
                    etape.setDecisionCommentaire(commentaire.isBlank() ? null : commentaire);

                    if (isEnt) {
                        etape.setValideParEntreprise(true);
                        etape.setEntrepriseValidateurNom(userFullName);
                        etape.setEntrepriseValideAt(LocalDateTime.now());
                    } else {
                        etape.setValideParTiers(true);
                        etape.setTiersValidateurNom(userFullName);
                        etape.setTiersValideAt(LocalDateTime.now());
                    }

                    unlockNextStep(volet, etape);
                }
            }
            case "REFUSER", "REJETER" -> {
                if (!canValidateSujet(etape, currentUser)) {
                    throw new SecurityException("Vous n'êtes pas habilité à refuser cette étape.");
                }
                if (isClosed(current)) {
                    throw new IllegalArgumentException("Cette étape est déjà clôturée.");
                }
                if (commentaire.isBlank()) {
                    throw new IllegalArgumentException("Un motif de refus est obligatoire.");
                }
                statutApres = "REFUSEE";
                eventType = "REFUS";
                etape.setDecisionAction("REFUSER");
                etape.setDecisionPar(currentUser);
                etape.setDecisionAt(LocalDateTime.now());
                etape.setDecisionCommentaire(commentaire);
                etape.setValideParEntreprise(false);
                etape.setValideParTiers(false);
            }
            case "RENVOYER" -> {
                if (!canValidateSujet(etape, currentUser)) {
                    throw new SecurityException("Vous n'êtes pas habilité à renvoyer cette étape.");
                }
                if (commentaire.isBlank()) {
                    throw new IllegalArgumentException("Un motif de renvoi est obligatoire.");
                }
                if (request.getCibleStepId() == null) {
                    throw new IllegalArgumentException("L'étape cible du renvoi est obligatoire.");
                }
                WorkflowEtape cible = workflowEtapeRepository.findById(request.getCibleStepId())
                        .orElseThrow(() -> new IllegalArgumentException("Étape cible introuvable."));
                if (!cible.getVolet().getId().equals(volet.getId())) {
                    throw new IllegalArgumentException("L'étape cible doit appartenir au même volet.");
                }

                // 1. L'étape courante est refusée/renvoyée avec motif
                statutApres = "REFUSEE";
                eventType = "RENVOI_PRECEDENT";
                etape.setDecisionAction("REFUSER");
                etape.setDecisionPar(currentUser);
                etape.setDecisionAt(LocalDateTime.now());
                etape.setDecisionCommentaire("Renvoi vers « " + cible.getNom() + " » : " + commentaire);
                etape.setValideParEntreprise(false);
                etape.setValideParTiers(false);

                // 2. Création immuable de la nouvelle ligne de réouverture sous l'étape cible
                List<WorkflowEtape> stepsInVolet = workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(volet.getId());
                long countReopenings = stepsInVolet.stream()
                        .filter(s -> s.getNom().contains(cible.getNom()))
                        .count();
                int maxOrdre = stepsInVolet.stream().mapToInt(WorkflowEtape::getOrdre).max().orElse(0);

                String nouveauNom = cible.getNom() + " [Réouverture #" + countReopenings + "]";
                WorkflowEtape reopenedStep = WorkflowEtape.builder()
                        .volet(volet)
                        .ordre(maxOrdre + 1)
                        .nom(nouveauNom)
                        .roleAutorise(cible.getRoleAutorise())
                        .conditionsPassage("Suite au refus de l'étape « " + etape.getNom() + " » : " + commentaire)
                        .actionsPossibles("APPROUVER,REFUSER,RENVOYER")
                        .statut("EN_COURS")
                        .build();
                WorkflowEtape savedReopened = workflowEtapeRepository.save(reopenedStep);

                appendEvenement(savedReopened, volet, projet, currentUser, "REOUVERTURE",
                        "Étape rouverte suite au refus de l'étape « " + etape.getNom() + " » : " + commentaire,
                        "EN_COURS", null);
            }
            case "ROUVRIR" -> {
                if (!isClosed(current)) {
                    throw new IllegalArgumentException("Seules les étapes closes peuvent être rouvertes.");
                }
                if (commentaire.isBlank()) {
                    throw new IllegalArgumentException("Un motif est obligatoire pour rouvrir une étape validée.");
                }

                // Pour respecter l'immuabilité : on crée une nouvelle occurrence [Réouverture
                // #N]
                List<WorkflowEtape> stepsInVolet = workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(volet.getId());
                long countReopenings = stepsInVolet.stream()
                        .filter(s -> s.getNom().contains(etape.getNom()))
                        .count();
                int maxOrdre = stepsInVolet.stream().mapToInt(WorkflowEtape::getOrdre).max().orElse(0);

                String nouveauNom = etape.getNom() + " [Réouverture #" + countReopenings + "]";
                WorkflowEtape reopenedStep = WorkflowEtape.builder()
                        .volet(volet)
                        .ordre(maxOrdre + 1)
                        .nom(nouveauNom)
                        .roleAutorise(etape.getRoleAutorise())
                        .conditionsPassage("Réouverture demandée : " + commentaire)
                        .actionsPossibles("APPROUVER,REFUSER,RENVOYER")
                        .statut("EN_COURS")
                        .build();
                WorkflowEtape savedReopened = workflowEtapeRepository.save(reopenedStep);

                appendEvenement(savedReopened, volet, projet, currentUser, "REOUVERTURE",
                        "Réouverture : " + commentaire, "EN_COURS", null);

                journalAuditService.logUserAction(currentUser, projet.getId(), volet.getId(), "REOUVERTURE",
                        "ECHANGE_SUJET",
                        savedReopened.getId(), savedReopened.getNom() + " créé");

                return mapStepToDto(savedReopened,
                        echangeEvenementRepository.findBySujetIdOrderByCreatedAtAsc(savedReopened.getId()));
            }
            case "MODIFIER" -> {
                if (isClosed(current)) {
                    throw new IllegalArgumentException(
                            "Utilisez « Rouvrir l'étape » avec un motif pour revenir sur un accord.");
                }
                statutApres = "EN_COURS";
                eventType = "MESSAGE";
            }
            default -> throw new IllegalArgumentException("Action inconnue: " + action);
        }

        etape.setStatut(statutApres);
        WorkflowEtape saved = workflowEtapeRepository.save(etape);
        appendEvenement(saved, volet, projet, currentUser, eventType,
                commentaire.isBlank() ? defaultEventMessage(eventType, saved.getNom()) : commentaire,
                statutApres, null);
        journalAuditService.logUserAction(currentUser, projet.getId(), volet.getId(), eventType, "ECHANGE_SUJET",
                saved.getId(), saved.getNom() + " → " + statutApres);
        return mapStepToDto(saved, echangeEvenementRepository.findBySujetIdOrderByCreatedAtAsc(saved.getId()));
    }

    @Transactional
    public StepDto createSujet(Long projectId, Long voletId, SujetCreateRequest request, Utilisateur currentUser) {
        Projet projet = projetRepository.findById(projectId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ID: " + projectId));
        verifyAccess(projet, currentUser);
        if (!isEntreprise(currentUser)) {
            throw new SecurityException("Seule l'entreprise peut ouvrir une nouvelle étape.");
        }

        String projetStatut = (projet.getStatut() != null) ? projet.getStatut().toUpperCase() : "";
        if ("ARCHIVE".equals(projetStatut) || "CLOTURE".equals(projetStatut) || "TERMINE".equals(projetStatut)) {
            throw new IllegalStateException("Ce projet est archivé. Aucune création d'étape n'est autorisée.");
        }
        if ("EN_PAUSE".equals(projetStatut)) {
            throw new IllegalStateException("Ce projet est en pause. La création de nouvelles étapes est suspendue.");
        }

        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable ID: " + voletId));
        if (!volet.getProjet().getId().equals(projectId)) {
            throw new IllegalArgumentException("Ce volet n'appartient pas à ce projet.");
        }

        int nextOrdre = workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(voletId).stream()
                .mapToInt(e -> e.getOrdre() != null ? e.getOrdre() : 0)
                .max()
                .orElse(0) + 1;

        String role = normalizeRole(request.getRoleAutorise(), request.getRoleAutorise(),
                "PARTENAIRE".equalsIgnoreCase(volet.getType()) ? "PARTENAIRE" : "CLIENT");

        WorkflowEtape sujet = WorkflowEtape.builder()
                .volet(volet)
                .ordre(nextOrdre)
                .nom(request.getNom().trim())
                .roleAutorise(role)
                .conditionsPassage(request.getDescription())
                .actionsPossibles("APPROUVER,ROUVRIR")
                .statut("EN_COURS")
                .build();
        WorkflowEtape saved = workflowEtapeRepository.save(sujet);
        appendEvenement(saved, volet, projet, currentUser, "SUJET_CREE",
                "Création de l'étape « " + saved.getNom() + " »", "EN_COURS", null);
        journalAuditService.logUserAction(currentUser, projet.getId(), volet.getId(), "SUJET_CREE", "ECHANGE_SUJET",
                saved.getId(), saved.getNom());
        return mapStepToDto(saved, echangeEvenementRepository.findBySujetIdOrderByCreatedAtAsc(saved.getId()));
    }

    @Transactional(readOnly = true)
    public List<EchangeEvenementDto> getSujetFil(Long sujetId, Utilisateur currentUser) {
        WorkflowEtape etape = workflowEtapeRepository.findById(sujetId)
                .orElseThrow(() -> new IllegalArgumentException("Étape introuvable."));
        verifyAccess(etape.getVolet().getProjet(), currentUser);
        verifyVoletParticipant(etape.getVolet(), currentUser);
        return echangeEvenementRepository.findBySujetIdOrderByCreatedAtAsc(sujetId).stream()
                .map(this::mapEvenementToDto)
                .collect(Collectors.toList());
    }

    /**
     * Récupère la liste des managers disponibles dans l'entreprise pour
     * assignation.
     * Uniquement les utilisateurs ayant le profil MANAGER (et non ADMIN).
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAvailableManagers(Utilisateur currentUser) {
        if (currentUser.getEntreprise() == null)
            return Collections.emptyList();
        Long entId = currentUser.getEntreprise().getId();

        List<Utilisateur> managers = utilisateurRepository.findByEntrepriseIdAndProfil(entId, "MANAGER");
        return managers.stream()
                .filter(u -> Boolean.TRUE.equals(u.getActif()))
                .map(u -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("id", u.getId());
                    map.put("nom", (u.getPrenom() + " " + u.getNom()).trim());
                    map.put("email", u.getEmail());
                    map.put("profil", u.getProfil());
                    return map;
                })
                .collect(Collectors.toList());
    }

    /**
     * Permet à l'administrateur de créer un compte Manager au sein de son
     * entreprise.
     */
    @Transactional
    public Map<String, Object> createManager(CreateManagerRequest request, Utilisateur currentUser) {
        if (!"ENTREPRISE".equalsIgnoreCase(currentUser.getRole())
                || !"ADMIN".equalsIgnoreCase(currentUser.getProfil())) {
            throw new SecurityException("Seul l'administrateur de l'entreprise peut ajouter un manager.");
        }
        Entreprise entreprise = currentUser.getEntreprise();
        if (entreprise == null) {
            throw new IllegalArgumentException("Entreprise introuvable pour l'administrateur connecté.");
        }

        String email = request.getEmail().trim().toLowerCase();
        if (utilisateurRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("Cet email est déjà utilisé par un autre compte.");
        }

        String rawPassword = request.getMotDePasse();
        if (rawPassword == null || rawPassword.isBlank()) {
            rawPassword = "Password123!";
        }

        Utilisateur manager = Utilisateur.builder()
                .entreprise(entreprise)
                .email(email)
                .motDePasseHash(passwordEncoder.encode(rawPassword))
                .nom(request.getNom().trim())
                .prenom(request.getPrenom().trim())
                .telephone(request.getTelephone())
                .role("ENTREPRISE")
                .profil("MANAGER")
                .actif(true)
                .createdBy(currentUser.getId())
                .build();

        Utilisateur saved = utilisateurRepository.save(manager);
        journalAuditService.logUserAction(currentUser, null, null, "MANAGER_CREE", "MANAGER",
                saved.getId(), saved.getPrenom() + " " + saved.getNom() + " — " + saved.getEmail());

        Map<String, Object> map = new HashMap<>();
        map.put("id", saved.getId());
        map.put("nom", (saved.getPrenom() + " " + saved.getNom()).trim());
        map.put("email", saved.getEmail());
        map.put("profil", saved.getProfil());
        return map;
    }

    /**
     * Crée une tâche rattachée à un volet spécifique du projet.
     */
    @Transactional
    public TaskResponseDto createTask(Long projectId, Long voletId, TaskCreateRequest request,
            Utilisateur currentUser) {
        Projet projet = projetRepository.findById(projectId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ID: " + projectId));
        verifyAccess(projet, currentUser);
        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            throw new SecurityException("Les clients ne sont pas autorisés à créer des tâches directes.");
        }

        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable ID: " + voletId));
        if (!volet.getProjet().getId().equals(projectId)) {
            throw new IllegalArgumentException("Ce volet n'appartient pas à ce projet.");
        }

        Utilisateur responsable = currentUser;
        if (request.getResponsableId() != null) {
            responsable = utilisateurRepository.findById(request.getResponsableId()).orElse(currentUser);
        }

        Tache tache = Tache.builder()
                .projet(projet)
                .volet(volet)
                .titre(request.getTitre().trim())
                .description(request.getDescription())
                .statut(request.getStatut() != null ? request.getStatut() : "A_FAIRE")
                .priorite(request.getPriorite() != null ? request.getPriorite() : "NORMALE")
                .dateEcheance(request.getDateEcheance())
                .auteur(currentUser)
                .responsable(responsable)
                .build();

        Tache saved = tacheRepository.save(tache);
        journalAuditService.logUserAction(currentUser, projet.getId(), volet.getId(), "TACHE_CREEE", "TACHE",
                saved.getId(), saved.getTitre());
        return mapTaskToDto(saved);
    }

    /**
     * Récupère les tâches d'un volet donné.
     */
    @Transactional(readOnly = true)
    public List<TaskResponseDto> getTasksForVolet(Long voletId, Utilisateur currentUser) {
        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable ID: " + voletId));
        verifyAccess(volet.getProjet(), currentUser);

        List<Tache> taches = tacheRepository.findByVoletIdOrderByCreatedAtDesc(voletId);
        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            // Le client ne voit que les tâches qui lui sont assignées.
            taches = taches.stream()
                    .filter(t -> t.getResponsable() != null && t.getResponsable().getId().equals(currentUser.getId()))
                    .collect(Collectors.toList());
        }

        return taches.stream()
                .map(this::mapTaskToDto)
                .collect(Collectors.toList());
    }

    /**
     * Met à jour le statut d'une tâche (A_FAIRE, EN_COURS, TERMINEE).
     */
    @Transactional
    public TaskResponseDto updateTaskStatus(Long taskId, String newStatus, Utilisateur currentUser) {
        Tache tache = tacheRepository.findById(taskId)
                .orElseThrow(() -> new IllegalArgumentException("Tâche introuvable ID: " + taskId));
        verifyAccess(tache.getProjet(), currentUser);

        boolean projetCloture = "CLOTURE".equalsIgnoreCase(tache.getProjet().getStatut())
                || "TERMINE".equalsIgnoreCase(tache.getProjet().getStatut());

        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            // Le client ne peut modifier que le statut de ses propres tâches, et jamais sur
            // un projet clôturé.
            if (projetCloture) {
                throw new SecurityException("Le projet est clôturé, modification impossible.");
            }
            if (tache.getResponsable() == null || !tache.getResponsable().getId().equals(currentUser.getId())) {
                throw new SecurityException("Vous ne pouvez modifier que le statut de vos propres tâches.");
            }
        }

        if (projetCloture) {
            throw new IllegalStateException("Le projet est clôturé, modification impossible.");
        }

        tache.setStatut(newStatus);
        Tache saved = tacheRepository.save(tache);
        journalAuditService.logUserAction(currentUser,
                tache.getProjet() != null ? tache.getProjet().getId() : null, null,
                "TACHE_STATUT", "TACHE", saved.getId(), saved.getTitre() + " → " + newStatus);
        return mapTaskToDto(saved);
    }

    // ────────────────────── Helpers de Mapping ──────────────────────

    private ProjectResponseDto mapToDto(Projet projet) {
        return mapToDto(projet, null);
    }

    private ProjectResponseDto mapToDto(Projet projet, Utilisateur currentUser) {
        Utilisateur client = projet.getClient();
        Utilisateur manager = projet.getManager();

        String role = currentUser != null && currentUser.getRole() != null ? currentUser.getRole().toUpperCase()
                : "ENTREPRISE";

        String clientNom = "";
        String clientEntreprise = "";
        if ("PARTENAIRE".equals(role)) {
            clientNom = "Client Confidentiel";
            clientEntreprise = "Confidentiel";
        } else if (client != null) {
            clientEntreprise = client.getRaisonSociale() != null ? client.getRaisonSociale() : "";
            clientNom = (client.getPrenom() != null ? client.getPrenom() : "") + " " +
                    (client.getNom() != null ? client.getNom() : "");
            clientNom = clientNom.trim();
            if (clientNom.isEmpty())
                clientNom = clientEntreprise;
        }

        String managerNom = "";
        if (manager != null) {
            managerNom = ((manager.getPrenom() != null ? manager.getPrenom() : "") + " " +
                    (manager.getNom() != null ? manager.getNom() : "")).trim();
        }

        String formattedEcheance = "";
        if (projet.getDateFin() != null) {
            try {
                formattedEcheance = projet.getDateFin().format(DISPLAY_DATE_FORMAT);
            } catch (Exception e) {
                formattedEcheance = projet.getDateFin().toString();
            }
        }

        // Volets & Partenaires
        List<VoletDto> voletDtos = new ArrayList<>();
        List<PartnerSummaryDto> partners = new ArrayList<>();
        int totalSteps = 0;
        int validatedSteps = 0;
        int waitingSteps = 0;
        int totalProjectTasks = 0;

        if (projet.getVolets() != null) {
            for (Volet volet : projet.getVolets()) {
                // RG-06 Cloisonnement étanche inter-volets
                if ("PARTENAIRE".equals(role)) {
                    if (!"PARTENAIRE".equalsIgnoreCase(volet.getType()))
                        continue;
                    if (volet.getPartenaire() == null || !volet.getPartenaire().getId().equals(currentUser.getId()))
                        continue;
                } else if ("CLIENT".equals(role)) {
                    if (!"CLIENT".equalsIgnoreCase(volet.getType()))
                        continue;
                }
                VoletDto vDto = VoletDto.builder()
                        .id(volet.getId())
                        .type(volet.getType())
                        .statut(volet.getStatut())
                        .build();

                if ("PARTENAIRE".equals(volet.getType()) && volet.getPartenaire() != null) {
                    Utilisateur p = volet.getPartenaire();
                    vDto.setPartenaireId(p.getId());
                    String pNom = p.getRaisonSociale() != null ? p.getRaisonSociale()
                            : (p.getPrenom() + " " + p.getNom()).trim();
                    vDto.setPartenaireNom(pNom);

                    partners.add(PartnerSummaryDto.builder()
                            .id(p.getId())
                            .nom(pNom)
                            .raisonSociale(p.getRaisonSociale())
                            .email(p.getEmail())
                            .code(pNom.length() >= 2 ? pNom.substring(0, 2).toUpperCase() : "PA")
                            .build());
                }

                List<EchangeEvenement> voletEvents = echangeEvenementRepository
                        .findByVoletIdOrderByCreatedAtAsc(volet.getId());
                Map<Long, List<EchangeEvenement>> eventsBySujet = voletEvents.stream()
                        .filter(ev -> ev.getSujet() != null)
                        .collect(Collectors.groupingBy(ev -> ev.getSujet().getId()));

                List<StepDto> sDtos = new ArrayList<>();
                if (volet.getEtapes() != null) {
                    for (WorkflowEtape e : volet.getEtapes()) {
                        totalSteps++;
                        String st = normalizeSujetStatut(e.getStatut());
                        if ("VALIDEE".equals(st)) {
                            validatedSteps++;
                        } else if ("EN_ATTENTE_VALIDATION".equals(st)) {
                            waitingSteps++;
                        }
                        sDtos.add(mapStepToDto(e, eventsBySujet.getOrDefault(e.getId(), Collections.emptyList())));
                    }
                }
                vDto.setEtapes(sDtos);

                // Tâches du volet
                List<Tache> tasks = tacheRepository.findByVoletIdOrderByCreatedAtDesc(volet.getId());
                List<TaskResponseDto> taskDtos = tasks.stream().map(this::mapTaskToDto).collect(Collectors.toList());
                vDto.setTaches(taskDtos);
                vDto.setTotalTasks(tasks.size());
                vDto.setCompletedTasks(
                        (int) tasks.stream().filter(t -> "TERMINEE".equalsIgnoreCase(t.getStatut())).count());
                vDto.setDocumentCount(0);
                totalProjectTasks += tasks.size();

                voletDtos.add(vDto);
            }
        }

        int avancement = totalSteps > 0 ? (int) Math.round(((double) validatedSteps / totalSteps) * 100) : 0;

        return ProjectResponseDto.builder()
                .id(projet.getId())
                .code(projet.getCode() != null ? projet.getCode() : "PRJ-" + projet.getId())
                .nom(projet.getNom())
                .description(projet.getDescription())
                .statut(projet.getStatut())
                .dateDebut(projet.getDateDebut())
                .dateFin(projet.getDateFin())
                .dateEcheance(formattedEcheance)
                .avancement(avancement)
                .clientId(client != null ? client.getId() : null)
                .clientNom(clientEntreprise.isEmpty() ? clientNom : clientEntreprise)
                .clientEntreprise(clientEntreprise)
                .clientEmail(client != null ? client.getEmail() : null)
                .managerId(manager != null ? manager.getId() : null)
                .managerNom(managerNom)
                .managerEmail(manager != null ? manager.getEmail() : null)
                .managers(managerNom.isEmpty() ? Collections.emptyList() : List.of(managerNom))
                .tachesCount(totalProjectTasks)
                .messagesCount(0)
                .sujetsTotal(totalSteps)
                .sujetsApprouves(validatedSteps)
                .sujetsEnAttente(waitingSteps)
                .volets(voletDtos)
                .partenaires(currentUser != null && "CLIENT".equalsIgnoreCase(currentUser.getRole())
                        ? Collections.emptyList()
                        : partners)
                .createdAt(projet.getCreatedAt())
                .updatedAt(projet.getUpdatedAt())
                .build();
    }

    private TaskResponseDto mapTaskToDto(Tache t) {
        String auteurNom = t.getAuteur() != null ? (t.getAuteur().getPrenom() + " " + t.getAuteur().getNom()).trim()
                : "";
        String respNom = t.getResponsable() != null
                ? (t.getResponsable().getPrenom() + " " + t.getResponsable().getNom()).trim()
                : "";
        String formattedEcheance = "";
        if (t.getDateEcheance() != null) {
            try {
                formattedEcheance = t.getDateEcheance().format(DISPLAY_DATE_FORMAT);
            } catch (Exception e) {
                formattedEcheance = t.getDateEcheance().toString();
            }
        }

        return TaskResponseDto.builder()
                .id(t.getId())
                .projetId(t.getProjet() != null ? t.getProjet().getId() : null)
                .voletId(t.getVolet() != null ? t.getVolet().getId() : null)
                .titre(t.getTitre())
                .description(t.getDescription())
                .statut(t.getStatut())
                .priorite(t.getPriorite())
                .dateEcheance(t.getDateEcheance())
                .formattedEcheance(formattedEcheance)
                .auteurId(t.getAuteur() != null ? t.getAuteur().getId() : null)
                .auteurNom(auteurNom)
                .responsableId(t.getResponsable() != null ? t.getResponsable().getId() : null)
                .responsableNom(respNom)
                .createdAt(t.getCreatedAt())
                .updatedAt(t.getUpdatedAt())
                .build();
    }

    private StepDto mapStepToDto(WorkflowEtape e) {
        return mapStepToDto(e, Collections.emptyList());
    }

    private StepDto mapStepToDto(WorkflowEtape e, List<EchangeEvenement> evenements) {
        String validator = "Entreprise";
        if ("CLIENT".equalsIgnoreCase(e.getRoleAutorise()))
            validator = "Client";
        else if ("PARTENAIRE".equalsIgnoreCase(e.getRoleAutorise()))
            validator = "Partenaire";
        else if ("DOUBLE_VALIDATION".equalsIgnoreCase(e.getRoleAutorise()))
            validator = "Double validation";

        String decisionParNom = "";
        if (e.getDecisionPar() != null) {
            decisionParNom = (e.getDecisionPar().getPrenom() + " " + e.getDecisionPar().getNom()).trim();
        }

        return StepDto.builder()
                .id(e.getId())
                .ordre(e.getOrdre())
                .nom(e.getNom())
                .roleAutorise(e.getRoleAutorise())
                .validateur(validator)
                .conditionsPassage(e.getConditionsPassage())
                .actionsPossibles(e.getActionsPossibles())
                .statut(normalizeSujetStatut(e.getStatut()))
                .decisionAction(e.getDecisionAction())
                .decisionCommentaire(e.getDecisionCommentaire())
                .decisionParNom(decisionParNom)
                .decisionAt(e.getDecisionAt() != null ? e.getDecisionAt().toString() : null)
                .valideParEntreprise(Boolean.TRUE.equals(e.getValideParEntreprise()))
                .entrepriseValidateurNom(e.getEntrepriseValidateurNom())
                .entrepriseValideAt(e.getEntrepriseValideAt() != null ? e.getEntrepriseValideAt().toString() : null)
                .valideParTiers(Boolean.TRUE.equals(e.getValideParTiers()))
                .tiersValidateurNom(e.getTiersValidateurNom())
                .tiersValideAt(e.getTiersValideAt() != null ? e.getTiersValideAt().toString() : null)
                .evenements(evenements.stream().map(this::mapEvenementToDto).collect(Collectors.toList()))
                .build();
    }

    private EchangeEvenementDto mapEvenementToDto(EchangeEvenement ev) {
        Utilisateur auteur = ev.getAuteur();
        String auteurNom = auteur != null
                ? ((auteur.getPrenom() != null ? auteur.getPrenom() : "") + " "
                        + (auteur.getNom() != null ? auteur.getNom() : "")).trim()
                : "";
        String role = "ENTREPRISE";
        if (auteur != null && auteur.getRole() != null) {
            role = auteur.getRole().toUpperCase();
        }
        return EchangeEvenementDto.builder()
                .id(ev.getId())
                .sujetId(ev.getSujet() != null ? ev.getSujet().getId() : null)
                .type(ev.getType())
                .contenu(ev.getContenu())
                .statutApres(ev.getStatutApres())
                .documentId(ev.getDocumentId())
                .auteurId(auteur != null ? auteur.getId() : null)
                .auteurNom(auteurNom)
                .auteurRole(role)
                .createdAt(ev.getCreatedAt() != null ? ev.getCreatedAt().toString() : null)
                .build();
    }

    private void seedSujetCreationEvents(Projet projet, Utilisateur auteur) {
        if (projet.getVolets() == null)
            return;
        for (Volet volet : projet.getVolets()) {
            if (volet.getEtapes() == null)
                continue;
            for (WorkflowEtape sujet : volet.getEtapes()) {
                appendEvenement(sujet, volet, projet, auteur, "SUJET_CREE",
                        "Création de l'étape « " + sujet.getNom() + " »", "EN_COURS", null);
            }
        }
    }

    public void appendEvenement(WorkflowEtape sujet, Volet volet, Projet projet, Utilisateur auteur,
            String type, String contenu, String statutApres, Long documentId) {
        EchangeEvenement event = EchangeEvenement.builder()
                .sujet(sujet)
                .volet(volet)
                .projet(projet)
                .auteur(auteur)
                .type(type)
                .contenu(contenu)
                .statutApres(statutApres)
                .documentId(documentId)
                .build();
        echangeEvenementRepository.save(event);
    }

    private String defaultEventMessage(String type, String sujetNom) {
        return switch (type) {
            case "SOUMIS_VALIDATION" -> "L'étape « " + sujetNom + " » a été soumise à validation.";
            case "VALIDE" -> "L'étape « " + sujetNom + " » a été validée.";
            case "REOUVERTURE" -> "L'étape « " + sujetNom + " » a été rouverte.";
            default -> "Mise à jour de l'étape « " + sujetNom + " ».";
        };
    }

    private String normalizeProjectStatut(String raw) {
        if (raw == null || raw.isBlank())
            return "ACTIF";
        String s = raw.trim().toUpperCase()
                .replace("É", "E")
                .replace(" ", "_")
                .replace("-", "_");
        if (s.contains("PAUSE"))
            return "EN_PAUSE";
        if (s.contains("ARCHIV") || s.contains("CLOTUR") || s.contains("TERMIN"))
            return "ARCHIVE";
        return "ACTIF";
    }

    private String normalizeSujetStatut(String raw) {
        if (raw == null || raw.isBlank())
            return "EN_COURS";
        String s = raw.trim().toUpperCase();
        if ("APPROUVE".equals(s) || "CLOTURE".equals(s))
            return "VALIDEE";
        if ("A_VENIR".equals(s))
            return "EN_COURS";
        if ("REFUSE".equals(s) || "REFUSEE".equals(s) || "REJETEE".equals(s))
            return "REFUSEE";
        return s;
    }

    private boolean isClosed(String statut) {
        String s = normalizeSujetStatut(statut);
        return "VALIDEE".equals(s) || "REFUSEE".equals(s);
    }

    private boolean isEntreprise(Utilisateur user) {
        return user != null && "ENTREPRISE".equalsIgnoreCase(user.getRole());
    }

    private void verifyEnterpriseOnly(Utilisateur currentUser) {
        if (!isEntreprise(currentUser)) {
            throw new SecurityException("Seul l'entreprise peut modifier le statut global du projet.");
        }
    }

    private void unlockNextStep(Volet volet, WorkflowEtape etape) {
        List<WorkflowEtape> allVoletSteps = workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(volet.getId());
        for (WorkflowEtape nextCandidate : allVoletSteps) {
            if (nextCandidate.getOrdre() > etape.getOrdre() && !"VALIDEE".equalsIgnoreCase(nextCandidate.getStatut())) {
                if ("EN_ATTENTE".equalsIgnoreCase(nextCandidate.getStatut())
                        || "A_VENIR".equalsIgnoreCase(nextCandidate.getStatut())) {
                    nextCandidate.setStatut("EN_COURS");
                    workflowEtapeRepository.save(nextCandidate);
                }
                break;
            }
        }
    }

    private boolean canValidateSujet(WorkflowEtape etape, Utilisateur user) {
        if (user == null)
            return false;
        String roleAut = etape.getRoleAutorise() != null ? etape.getRoleAutorise().toUpperCase() : "ENTREPRISE";
        String userRole = user.getRole() != null ? user.getRole().toUpperCase() : "ENTREPRISE";

        if (roleAut.contains("DOUBLE")) {
            // Entreprise valide la composante Entreprise (si pas déjà fait)
            if (isEntreprise(user)) {
                return !Boolean.TRUE.equals(etape.getValideParEntreprise());
            }
            // Client valide la composante Client sur le volet Client (si pas déjà fait)
            if ("CLIENT".equals(userRole) && "CLIENT".equalsIgnoreCase(etape.getVolet().getType())) {
                return !Boolean.TRUE.equals(etape.getValideParTiers());
            }
            // Partenaire valide la composante Partenaire sur le volet Partenaire (si pas
            // déjà fait)
            if ("PARTENAIRE".equals(userRole) && "PARTENAIRE".equalsIgnoreCase(etape.getVolet().getType())) {
                return !Boolean.TRUE.equals(etape.getValideParTiers());
            }
            return false;
        }

        if (isEntreprise(user)) {
            return roleAut.contains("ENTREPRISE") || (!roleAut.contains("CLIENT") && !roleAut.contains("PARTENAIRE"));
        }
        if ("CLIENT".equals(userRole)) {
            return roleAut.contains("CLIENT");
        }
        if ("PARTENAIRE".equals(userRole)) {
            return roleAut.contains("PARTENAIRE");
        }
        return roleAut.equalsIgnoreCase(userRole);
    }

    private void verifyVoletParticipant(Volet volet, Utilisateur currentUser) {
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";
        if ("CLIENT".equals(role) && !"CLIENT".equalsIgnoreCase(volet.getType())) {
            throw new SecurityException("Vous n'avez pas accès à ce volet.");
        }
        if ("PARTENAIRE".equals(role)) {
            if (!"PARTENAIRE".equalsIgnoreCase(volet.getType())
                    || volet.getPartenaire() == null
                    || !volet.getPartenaire().getId().equals(currentUser.getId())) {
                throw new SecurityException("Vous n'avez pas accès à ce volet.");
            }
        }
    }

    public String suggestNextCode(Utilisateur currentUser) {
        if (currentUser == null || currentUser.getEntreprise() == null) {
            throw new IllegalStateException("Entreprise introuvable pour l'utilisateur courant.");
        }
        return generateNextCode(currentUser.getEntreprise().getId());
    }

    private String resolveUniqueProjectCode(Long entrepriseId, String requested) {
        if (requested != null && !requested.isBlank()) {
            String code = requested.trim();
            if (projetRepository.existsByEntrepriseIdAndCode(entrepriseId, code)) {
                throw new IllegalArgumentException("Ce code projet est déjà utilisé : " + code);
            }
            return code;
        }
        return generateNextCode(entrepriseId);
    }

    private String generateNextCode(Long entrepriseId) {
        List<String> codes = projetRepository.findCodesByEntrepriseId(entrepriseId);
        int max = 0;
        Pattern pattern = Pattern.compile("(?i)^PRJ-(\\d+)$");
        for (String existing : codes) {
            if (existing == null)
                continue;
            Matcher matcher = pattern.matcher(existing.trim());
            if (matcher.matches()) {
                try {
                    max = Math.max(max, Integer.parseInt(matcher.group(1)));
                } catch (NumberFormatException ignored) {
                    // ignore codes that are not numeric suffixes
                }
            }
        }
        int next = max + 1;
        String candidate;
        do {
            candidate = String.format("PRJ-%03d", next++);
        } while (projetRepository.existsByEntrepriseIdAndCode(entrepriseId, candidate));
        return candidate;
    }

    private String normalizeRole(String validateur, String roleAutorise, String defaultRole) {
        String combined = ((validateur != null ? validateur : "") + " " + (roleAutorise != null ? roleAutorise : ""))
                .trim().toUpperCase();
        if (combined.contains("DOUBLE"))
            return "DOUBLE_VALIDATION";
        if (combined.contains("CLIENT"))
            return "CLIENT";
        if (combined.contains("PARTENAIRE"))
            return "PARTENAIRE";
        if (combined.contains("ENTREPRISE"))
            return "ENTREPRISE";
        return defaultRole;
    }

    public void verifyAccess(Projet projet, Utilisateur currentUser) {
        if (currentUser == null) {
            throw new SecurityException("Utilisateur non authentifié.");
        }
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";

        if ("CLIENT".equals(role)) {
            if (projet.getClient() == null || !projet.getClient().getId().equals(currentUser.getId())) {
                throw new SecurityException("Accès non autorisé à ce projet.");
            }
        } else if ("PARTENAIRE".equals(role)) {
            boolean isPartnerInProject = projet.getVolets() != null && projet.getVolets().stream()
                    .anyMatch(v -> v.getPartenaire() != null && v.getPartenaire().getId().equals(currentUser.getId()));
            if (!isPartnerInProject) {
                throw new SecurityException("Accès non autorisé à ce projet.");
            }
        } else {
            // Entreprise
            if (projet.getEntreprise() != null && currentUser.getEntreprise() != null
                    && !projet.getEntreprise().getId().equals(currentUser.getEntreprise().getId())) {
                throw new SecurityException("Ce projet n'appartient pas à votre entreprise.");
            }
            if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())) {
                if (projet.getManager() == null || !projet.getManager().getId().equals(currentUser.getId())) {
                    throw new SecurityException("Accès non autorisé à ce projet (vous n'êtes pas assigné).");
                }
            }
        }
    }
}
