package com.spring.backend.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Assouplit les ENUM MySQL hérités pour le modèle "projet conteneur / sujets d'échange".
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class CollaborationSchemaMigrator implements ApplicationRunner {

    private final JdbcTemplate jdbcTemplate;

    @Override
    public void run(ApplicationArguments args) {
        runQuiet("ALTER TABLE projet MODIFY COLUMN statut VARCHAR(50) NOT NULL DEFAULT 'ACTIF'");
        runQuiet("ALTER TABLE workflow_etape MODIFY COLUMN statut VARCHAR(50) NOT NULL DEFAULT 'EN_COURS'");
        runQuiet("ALTER TABLE echange_evenement ADD INDEX idx_echange_sujet (sujet_id, created_at)");

        runQuiet("ALTER TABLE workflow_etape ADD COLUMN valide_par_entreprise BOOLEAN DEFAULT FALSE");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN entreprise_validateur_nom VARCHAR(255) NULL");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN entreprise_valide_at DATETIME NULL");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN valide_par_tiers BOOLEAN DEFAULT FALSE");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN tiers_validateur_nom VARCHAR(255) NULL");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN tiers_valide_at DATETIME NULL");

        runQuiet("UPDATE projet SET statut = 'ACTIF' WHERE UPPER(statut) IN ('EN_COURS','PLANIFIE','PLANIFIÉ','PLANIFIEE','A_VALIDER','EN_ATTENTE')");
        runQuiet("UPDATE projet SET statut = 'EN_PAUSE' WHERE UPPER(statut) IN ('EN PAUSE','EN-PAUSE')");
        runQuiet("UPDATE projet SET statut = 'ARCHIVE' WHERE UPPER(statut) IN ('CLOTURE','TERMINE','TERMINÉ','ARCHIVE')");
        runQuiet("UPDATE workflow_etape SET statut = 'EN_COURS' WHERE statut = 'A_VENIR'");
        runQuiet("UPDATE workflow_etape SET statut = 'EN_REVISION' WHERE statut = 'REJETEE'");

        // Espace client : marquage « lu » des notifications et dernière lecture du fil de messages.
        runQuiet("CREATE TABLE IF NOT EXISTS lu_marquage ("
                + "id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, "
                + "utilisateur_id BIGINT UNSIGNED NOT NULL, "
                + "type VARCHAR(50) NOT NULL, "
                + "ref VARCHAR(100) NOT NULL, "
                + "lu_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                + "PRIMARY KEY (id), "
                + "UNIQUE KEY uq_lu_marquage (utilisateur_id, type, ref), "
                + "CONSTRAINT fk_lu_marquage_utilisateur FOREIGN KEY (utilisateur_id) REFERENCES utilisateur (id)"
                + ") ENGINE=InnoDB");
        runQuiet("CREATE TABLE IF NOT EXISTS message_lecture ("
                + "id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, "
                + "utilisateur_id BIGINT UNSIGNED NOT NULL, "
                + "projet_id BIGINT UNSIGNED NOT NULL, "
                + "derniere_lecture_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                + "PRIMARY KEY (id), "
                + "UNIQUE KEY uq_message_lecture (utilisateur_id, projet_id), "
                + "CONSTRAINT fk_message_lecture_utilisateur FOREIGN KEY (utilisateur_id) REFERENCES utilisateur (id), "
                + "CONSTRAINT fk_message_lecture_projet FOREIGN KEY (projet_id) REFERENCES projet (id)"
                + ") ENGINE=InnoDB");

        // Espace client : typage des demandes (nouveau projet / évolution) et rattachement projet.
        runQuiet("ALTER TABLE demande_projet ADD COLUMN type VARCHAR(30) NULL DEFAULT 'NOUVEAU_PROJET'");
        runQuiet("ALTER TABLE demande_projet ADD COLUMN projet_id BIGINT UNSIGNED NULL");
        runQuiet("ALTER TABLE demande_projet ADD COLUMN projet_cree_id BIGINT UNSIGNED NULL");
        runQuiet("UPDATE demande_projet SET type = 'NOUVEAU_PROJET' WHERE type IS NULL OR type = ''");
        runQuiet("ALTER TABLE demande_projet MODIFY COLUMN type VARCHAR(30) NOT NULL DEFAULT 'NOUVEAU_PROJET'");

        log.info("Schéma collaboration (sujets d'échange) aligné.");
    }

    private void runQuiet(String sql) {
        try {
            jdbcTemplate.execute(sql);
        } catch (Exception e) {
            log.debug("Migration ignorée (déjà appliquée ou non applicable): {} — {}", sql, e.getMessage());
        }
    }
}
