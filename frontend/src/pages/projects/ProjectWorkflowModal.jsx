// src/pages/projects/ProjectWorkflowModal.jsx
import { useState } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import './projects.css';

export default function ProjectWorkflowModal({
  project,
  isOpen,
  onClose,
  onProjectUpdated
}) {
  const [activeVoletIdx, setActiveVoletIdx] = useState(0);
  const [loadingStepId, setLoadingStepId] = useState(null);
  const [actionError, setActionError] = useState('');

  if (!isOpen || !project) return null;

  const volets = project.volets || [];
  const currentVolet = volets[activeVoletIdx] || volets[0];

  const handleDecision = async (stepId, action) => {
    try {
      setLoadingStepId(stepId);
      setActionError('');

      await api.patch(`/projects/steps/${stepId}/decision`, {
        action: action,
        commentaire: action === 'ROUVRIR'
          ? 'Réouverture demandée depuis le suivi du projet.'
          : 'Étape validée.'
      });

      // Rafraîchir les données complètes du projet
      const res = await api.get(`/projects/${project.id}`);
      if (onProjectUpdated) {
        onProjectUpdated(res.data);
      }
    } catch (err) {
      console.error('Erreur décision étape workflow:', err);
      setActionError(err.response?.data?.error || err.message || 'Impossible d’enregistrer la décision.');
    } finally {
      setLoadingStepId(null);
    }
  };

  const getStepStatusBadge = (statut) => {
    switch ((statut || '').toUpperCase()) {
      case 'VALIDEE':
      case 'APPROUVE':
        return { label: 'Approuvé', className: 'prj-step-status-validee', icon: 'check' };
      case 'EN_ATTENTE_VALIDATION':
        return { label: 'En attente de validation', className: 'prj-step-status-encours', icon: 'loader' };
      case 'EN_REVISION':
        return { label: 'En révision', className: 'prj-step-status-rejetee', icon: 'x' };
      case 'EN_COURS':
      default:
        return { label: 'En cours', className: 'prj-step-status-encours', icon: 'loader' };
    }
  };

  return (
    <div className="prj-modal-overlay" onClick={onClose}>
      <div
        className="prj-modal-container"
        style={{ maxWidth: '820px' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="prj-modal-header">
          <div className="prj-modal-title-group">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span className="prj-card-code" style={{ fontSize: '13px' }}>{project.code}</span>
              <span className={`prj-status-pill prj-status-${(project.statut || 'encours').toLowerCase().replace(/\s+/g, '')}`}>
                <span className="prj-status-dot" />
                <span>{project.statut}</span>
              </span>
            </div>
            <h2 className="prj-modal-title" style={{ marginTop: '4px' }}>{project.nom}</h2>
            <p className="prj-modal-subtitle">
              Client : <strong>{project.clientNom || 'Non renseigné'}</strong> • Manager : <strong>{project.managerNom || project.manager || 'Non assigné'}</strong>
            </p>
          </div>
          <button type="button" className="prj-modal-btn-close" onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="prj-modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
          {/* Status Alert Banner */}
          {(() => {
            const ps = (project.statut || '').toUpperCase();
            if (['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(ps)) {
              return (
                <div style={{ padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', marginBottom: '16px', fontSize: '13px', color: '#b91c1c' }}>
                  <strong>Projet archivé</strong> : Aucune modification ou validation d'étape n'est autorisée.
                </div>
              );
            }
            if (ps === 'EN_PAUSE') {
              return (
                <div style={{ padding: '10px 14px', background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '8px', marginBottom: '16px', fontSize: '13px', color: '#92400e' }}>
                  <strong>Projet en pause</strong> : Les validations et réouvertures sont suspendues.
                </div>
              );
            }
            return null;
          })()}

          {actionError && (
            <div className="prj-alert-error" style={{ marginBottom: '16px' }}>
              <Icon name="alertCircle" size={16} />
              <span>{actionError}</span>
            </div>
          )}

          {/* Description & Metas */}
          {project.description && (
            <div style={{ padding: '14px 16px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '20px', fontSize: '14px', color: '#475569' }}>
              {project.description}
            </div>
          )}

          {/* Avancement */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px', fontWeight: '600' }}>
              <span style={{ color: '#64748b' }}>Étapes validées</span>
              <span style={{ color: '#0f172a' }}>{project.avancement || 0}%</span>
            </div>
            <div className="prj-progress-bar-track" style={{ height: '8px' }}>
              <div
                className="prj-progress-bar-fill"
                style={{ width: `${Math.min(100, Math.max(0, project.avancement || 0))}%` }}
              />
            </div>
          </div>

          {/* Volets Navigation Tabs */}
          <div style={{ display: 'flex', gap: '10px', borderBottom: '2px solid #e2e8f0', marginBottom: '20px' }}>
            {volets.map((v, idx) => {
              const isClient = v.type === 'CLIENT';
              const label = isClient ? 'Volet Client' : `Volet Partenaire : ${v.partenaireNom || 'Partenaire'}`;
              const isActive = idx === activeVoletIdx;
              return (
                <button
                  key={v.id || idx}
                  type="button"
                  onClick={() => setActiveVoletIdx(idx)}
                  style={{
                    padding: '10px 16px',
                    border: 'none',
                    borderBottom: isActive ? '3px solid #2563eb' : '3px solid transparent',
                    background: 'transparent',
                    color: isActive ? '#2563eb' : '#64748b',
                    fontWeight: isActive ? '700' : '500',
                    fontSize: '14px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginBottom: '-2px'
                  }}
                >
                  <Icon name={isClient ? 'users' : 'partner'} size={15} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Workflow Steps Timeline */}
          {currentVolet ? (
            <div>
              <div style={{ fontSize: '13px', color: '#64748b', marginBottom: '16px' }}>
                Étapes du <strong>{currentVolet.type === 'CLIENT' ? 'Volet Client' : `Volet Partenaire (${currentVolet.partenaireNom || ''})`}</strong> :
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {(currentVolet.etapes || []).map((step, sIdx) => {
                  const badge = getStepStatusBadge(step.statut);
                  const st = (step.statut || '').toUpperCase();
                  const isDone = st === 'VALIDEE' || st === 'APPROUVE';
                  const isOpen = !isDone;

                  return (
                    <div
                      key={step.id || sIdx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '16px 20px',
                        borderRadius: '10px',
                        border: isOpen ? '2px solid #3b82f6' : '1px solid #e2e8f0',
                        background: isOpen ? '#eff6ff' : '#f8fafc',
                        boxShadow: isOpen ? '0 4px 12px rgba(59, 130, 246, 0.08)' : 'none'
                      }}
                    >
                      {/* Left: Step Info */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                        <div
                          style={{
                            width: '34px',
                            height: '34px',
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: '700',
                            fontSize: '13px',
                            background: isDone ? '#10b981' : '#3b82f6',
                            color: '#ffffff'
                          }}
                        >
                          {isDone ? '✓' : step.ordre}
                        </div>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span style={{ fontSize: '15px', fontWeight: '600', color: '#1e293b' }}>
                              {step.nom}
                            </span>
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: '600',
                                padding: '3px 8px',
                                borderRadius: '12px',
                                background: isDone ? '#dcfce7' : '#dbeafe',
                                color: isDone ? '#15803d' : '#1d4ed8'
                              }}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '3px' }}>
                            Validateur autorisé : <strong>
                              {(step.roleAutorise || '').includes('DOUBLE') || (step.validateur || '').includes('DOUBLE')
                                ? `Double validation (Entreprise & ${currentVolet.type === 'CLIENT' ? 'Client' : 'Partenaire'})`
                                : (step.validateur || step.roleAutorise || 'Entreprise')}
                            </strong>
                            {((step.roleAutorise || '').includes('DOUBLE') || (step.validateur || '').includes('DOUBLE')) && (
                              <div style={{ fontSize: '11px', marginTop: '2px', color: '#0284c7' }}>
                                • Signature Entreprise : {step.valideParEntreprise ? 'Validée' : 'En attente'} | Signature {currentVolet.type === 'CLIENT' ? 'Client' : 'Partenaire'} : {step.valideParTiers ? 'Validée' : 'En attente'}
                              </div>
                            )}
                            {step.decisionParNom && (
                              <span> • Dernier signataire : {step.decisionParNom}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Actions */}
                      <div>
                        {isOpen && (() => {
                          const isDouble = (step.roleAutorise || '').includes('DOUBLE') || (step.validateur || '').includes('DOUBLE');
                          const isLocked = ['ARCHIVE', 'CLOTURE', 'TERMINE', 'EN_PAUSE'].includes((project.statut || '').toUpperCase());
                          if (isDouble && step.valideParEntreprise && !step.valideParTiers) {
                            return (
                              <span style={{
                                padding: '6px 12px',
                                background: '#ecfdf5',
                                color: '#059669',
                                border: '1px solid #a7f3d0',
                                borderRadius: '6px',
                                fontSize: '12px',
                                fontWeight: 600
                              }}>
                                Signé Entreprise · En attente tiers
                              </span>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => handleDecision(step.id, 'APPROUVER')}
                              disabled={loadingStepId === step.id || isLocked}
                              style={{
                                padding: '8px 14px',
                                background: isLocked ? '#cbd5e1' : '#0070f2',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '6px',
                                fontWeight: '600',
                                fontSize: '13px',
                                cursor: isLocked ? 'not-allowed' : 'pointer'
                              }}
                            >
                              {loadingStepId === step.id
                                ? 'Validation...'
                                : isDouble
                                  ? 'Valider (CBE 1/2)'
                                  : ((step.roleAutorise === 'CLIENT' || step.roleAutorise === 'PARTENAIRE')
                                    ? 'Valider (Délégation)'
                                    : 'Approuver')}
                            </button>
                          );
                        })()}
                        {isDone && (
                          <button
                            type="button"
                            onClick={() => handleDecision(step.id, 'ROUVRIR')}
                            disabled={loadingStepId === step.id || ['ARCHIVE', 'CLOTURE', 'TERMINE', 'EN_PAUSE'].includes((project.statut || '').toUpperCase())}
                            style={{
                              padding: '8px 12px',
                              background: ['ARCHIVE', 'CLOTURE', 'TERMINE', 'EN_PAUSE'].includes((project.statut || '').toUpperCase()) ? '#f1f5f9' : '#ffedd5',
                              color: ['ARCHIVE', 'CLOTURE', 'TERMINE', 'EN_PAUSE'].includes((project.statut || '').toUpperCase()) ? '#94a3b8' : '#c2410c',
                              border: '1px solid',
                              borderColor: ['ARCHIVE', 'CLOTURE', 'TERMINE', 'EN_PAUSE'].includes((project.statut || '').toUpperCase()) ? '#e2e8f0' : '#fed7aa',
                              borderRadius: '6px',
                              fontWeight: '600',
                              fontSize: '13px',
                              cursor: ['ARCHIVE', 'CLOTURE', 'TERMINE', 'EN_PAUSE'].includes((project.statut || '').toUpperCase()) ? 'not-allowed' : 'pointer'
                            }}
                          >
                            Demander une révision
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
              Aucun volet configuré pour ce projet.
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="prj-modal-footer">
          <button type="button" className="prj-btn-cancel" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
