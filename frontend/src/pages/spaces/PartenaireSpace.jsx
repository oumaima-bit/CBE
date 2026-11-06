// src/pages/spaces/PartenaireSpace.jsx
import { useState, useEffect, useCallback } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import ProjectDetailPage from '../projects/ProjectDetailPage';
import './PartenaireSpace.css';

export default function PartenaireSpace({ user, onLogout }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);

  const fetchPartnerProjects = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/projects');
      if (Array.isArray(res.data)) {
        setProjects(res.data);
      }
    } catch (err) {
      console.error('Erreur chargement projets partenaire:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPartnerProjects();
  }, [fetchPartnerProjects]);

  if (selectedProject) {
    return (
      <ProjectDetailPage
        project={selectedProject}
        onBack={() => {
          setSelectedProject(null);
          fetchPartnerProjects();
        }}
        onProjectUpdated={(updated) => {
          setSelectedProject(updated);
          setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }}
        currentUser={user}
      />
    );
  }

  const partnerFullName = user ? `${user.prenom || ''} ${user.nom || ''}`.trim() : 'Partenaire CBE';
  const enterpriseName = user?.nomEntreprise || user?.raisonSociale || 'Espace Partenaire';

  return (
    <div className="partner-space-container">
      {/* ── Top Header ────────────────────────────────────────── */}
      <header className="partner-header">
        <div className="partner-header-brand">
          <div className="partner-logo-badge">CBE</div>
          <div>
            <h1 className="partner-header-title">Espace Partenaire</h1>
            <p className="partner-header-subtitle">
              {enterpriseName} · Volets techniques isolés et collaboration sécurisée
            </p>
          </div>
        </div>

        <div className="partner-header-user">
          <div className="partner-avatar">
            {(user?.prenom?.[0] || 'P') + (user?.nom?.[0] || 'A')}
          </div>
          <div className="partner-user-meta">
            <span className="partner-user-name">{partnerFullName}</span>
            <span className="partner-user-role">Partenaire certifié</span>
          </div>
          <button
            type="button"
            className="partner-btn-logout"
            onClick={onLogout}
            title="Se déconnecter"
          >
            <Icon name="logout" size={15} />
            <span>Déconnexion</span>
          </button>
        </div>
      </header>

      {/* ── Main Dashboard ────────────────────────────────────── */}
      <main className="partner-main">
        {/* Welcome Banner */}
        <div className="partner-welcome-card">
          <div className="partner-welcome-text">
            <h2>Bienvenue, {user?.prenom || 'Cher Partenaire'}</h2>
            <p>
              Consultez vos volets techniques, suivez vos étapes de livraison,
              et collaborez en toute étanchéité avec l'équipe CBE (RG-06 Cloisonnement strict).
            </p>
          </div>
          <div className="partner-welcome-privacy-tag">
            <Icon name="shield" size={15} />
            <span>Accès cloisonné et confidentiel</span>
          </div>
        </div>

        {/* Projects Section Header */}
        <div className="partner-section-header">
          <div>
            <h3>Mes Volets Partenaires ({projects.length})</h3>
            <p>Sélectionnez un projet pour ouvrir votre volet dédié, suivre les étapes et demander une révision si besoin</p>
          </div>
        </div>

        {/* Projects Grid */}
        {loading ? (
          <div className="partner-loading-box">
            <p>Chargement de vos volets partenaires...</p>
          </div>
        ) : projects.length > 0 ? (
          <div className="partner-projects-grid">
            {projects.map((p) => {
              const initial = (p.nom?.[0] || 'P').toUpperCase();
              const partnerVolet = (p.volets || []).find((v) => v.type === 'PARTENAIRE');
              const hasPendingValidation = (partnerVolet?.etapes || []).some((e) => {
                const st = (e.statut || '').toUpperCase();
                if (st === 'VALIDEE' || st === 'REFUSEE') return false;
                const r = (e.roleAutorise || '').toUpperCase();
                const val = (e.validateur || '').toUpperCase();
                if (r.includes('DOUBLE') || val.includes('DOUBLE')) return !e.valideParTiers;
                return r === 'PARTENAIRE' || val.includes('PARTENAIRE');
              });

              return (
                <div
                  key={p.id}
                  className="partner-project-card"
                  onClick={() => setSelectedProject(p)}
                >
                  <div className="partner-prj-header">
                    <div className="partner-prj-avatar">{initial}</div>
                    <div className="partner-prj-titles">
                      <span className="partner-prj-code">{p.code || `PRJ-0${p.id}`}</span>
                      <h4 className="partner-prj-title">{p.nom}</h4>
                    </div>
                    <span className="partner-prj-status-pill">
                      {p.statut === 'EN_PAUSE' ? 'En pause' : (p.statut === 'ARCHIVE' || p.statut === 'CLOTURE') ? 'Archivé' : 'Actif'}
                    </span>
                  </div>

                  {hasPendingValidation && (
                    <div style={{
                      margin: '10px 0 6px 0',
                      padding: '6px 10px',
                      background: '#fff8ea',
                      border: '1px solid #fef08a',
                      borderRadius: '6px',
                      fontSize: '11.5px',
                      color: '#b25900',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}>
                      <Icon name="alertCircle" size={13} />
                      <span>Validation requise sur vos étapes</span>
                    </div>
                  )}

                  <p className="partner-prj-desc">
                    {p.description || 'Prestations techniques et coordination opérationnelle.'}
                  </p>

                  <div className="partner-prj-meta-grid">
                    <div>
                      <span className="partner-meta-label">Manager CBE</span>
                      <span className="partner-meta-value">{p.managerNom || 'Sarah Amrani'}</span>
                    </div>
                    <div>
                      <span className="partner-meta-label">Échéance</span>
                      <span className="partner-meta-value">{p.dateEcheance || '04 juin 2027'}</span>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="partner-prj-progress">
                    <div className="partner-prj-progress-head">
                      <span>Étapes validées</span>
                      <strong>{p.avancement || 0}%</strong>
                    </div>
                    <div className="partner-progress-track">
                      <div
                        className="partner-progress-fill"
                        style={{ width: `${Math.min(100, Math.max(0, p.avancement || 0))}%` }}
                      />
                    </div>
                  </div>

                  <div className="partner-prj-footer">
                    <span>
                      {(partnerVolet?.etapes || []).length} étape(s) de workflow
                    </span>
                    <span className="partner-prj-arrow">
                      Consulter votre volet →
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="partner-empty-box">
            <div className="partner-empty-icon">
              <Icon name="folder" size={32} />
            </div>
            <h4>Aucun volet partenaire assigné</h4>
            <p>
              Aucun volet de projet ne vous est actuellement assigné.
              L'entreprise CBE vous notifiera dès qu'une mission sera planifiée.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
