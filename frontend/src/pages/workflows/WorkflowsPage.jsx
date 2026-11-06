import Navbar from '../../components/Navbar';
// src/pages/workflows/WorkflowsPage.jsx
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import '../projects/projects.css';
import './WorkflowsPage.css';

export default function WorkflowsPage({ user, onLogout }) {
  const isAdmin = (user?.profil || '').toUpperCase() === 'ADMIN';
  const isManager = (user?.profil || '').toUpperCase() === 'MANAGER';

  // Données venant STRICTEMENT de la base de données
  const [modeles, setModeles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  // Dropdown menu pour une carte active
  const [activeMenuId, setActiveMenuId] = useState(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  // Modale Création / Modification
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create'); // 'create' | 'edit'
  const [currentModeleId, setCurrentModeleId] = useState(null);
  const [formData, setFormData] = useState({
    nom: '',
    description: '',
    etapes: []
  });
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modale Appliquer à un volet de projet
  const [applyModal, setApplyModal] = useState({
    isOpen: false,
    modele: null,
    projects: [],
    selectedVoletId: '',
    submitting: false,
    error: ''
  });

  // Modale Supprimer
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    modele: null,
    submitting: false
  });

  const [toastMessage, setToastMessage] = useState('');

  const menuRef = useRef(null);
  const userMenuRef = useRef(null);

  // ── Notification Toast ──────────────────────────────────────
  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  // ── Chargement depuis le Backend (Base de Données) ─────────
  const fetchModeles = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.get('/workflow-modeles');
      if (Array.isArray(res.data)) {
        setModeles(res.data);
      } else {
        setModeles([]);
      }
    } catch (err) {
      console.error('Erreur lors du chargement des modèles de workflow:', err);
      const msg = err.response?.data?.message || err.message || 'Impossible de charger les modèles de workflow.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchModeles();
  }, [fetchModeles]);

  // Fermer les menus lors d'un clic extérieur
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setActiveMenuId(null);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ── Données utilisateur pour la Topbar ──────────────────────
  const adminName = user ? `${user.prenom || ''} ${user.nom || ''}`.trim() || 'Nadia El Mansouri' : 'Nadia El Mansouri';
  const adminInitials = useMemo(() => {
    if (!user) return 'NE';
    const p = user.prenom?.[0] || '';
    const n = user.nom?.[0] || '';
    return (p + n).toUpperCase() || 'NE';
  }, [user]);

  // ── Filtrage selon la recherche ────────────────────────────
  const filteredModeles = useMemo(() => {
    if (!search.trim()) return modeles;
    const q = search.toLowerCase().trim();
    return modeles.filter((m) => {
      const matchNom = m.nom && m.nom.toLowerCase().includes(q);
      const matchDesc = m.description && m.description.toLowerCase().includes(q);
      const matchEtapes = (m.etapes || []).some(
        (e) => e.nom && e.nom.toLowerCase().includes(q)
      );
      return matchNom || matchDesc || matchEtapes;
    });
  }, [modeles, search]);

  // ── Handlers : Création / Modification de modèle ───────────
  const handleOpenCreate = () => {
    setModalMode('create');
    setCurrentModeleId(null);
    setFormData({
      nom: '',
      description: '',
      etapes: [
        { nom: 'Cadrage', roleAutorise: 'ENTREPRISE', actionsPossibles: 'APPROUVER,REJETER' },
        { nom: 'Production', roleAutorise: 'ENTREPRISE', actionsPossibles: 'APPROUVER,REJETER' },
        { nom: 'Recette', roleAutorise: 'CLIENT', actionsPossibles: 'APPROUVER,REJETER' },
        { nom: 'Validation', roleAutorise: 'CLIENT', actionsPossibles: 'APPROUVER' }
      ]
    });
    setFormError('');
    setIsModalOpen(true);
    setActiveMenuId(null);
  };

  const handleOpenEdit = (modele) => {
    setModalMode('edit');
    setCurrentModeleId(modele.id);
    const existingEtapes = (modele.etapes && modele.etapes.length > 0)
      ? modele.etapes.map(e => ({
        nom: e.nom || '',
        roleAutorise: e.roleAutorise || 'ENTREPRISE',
        actionsPossibles: e.actionsPossibles || 'APPROUVER,REJETER',
        conditionsPassage: e.conditionsPassage || ''
      }))
      : [{ nom: '', roleAutorise: 'ENTREPRISE', actionsPossibles: 'APPROUVER,REJETER' }];

    setFormData({
      nom: modele.nom || '',
      description: modele.description || '',
      etapes: existingEtapes
    });
    setFormError('');
    setIsModalOpen(true);
    setActiveMenuId(null);
  };

  const handleAddEtape = () => {
    setFormData(prev => ({
      ...prev,
      etapes: [...prev.etapes, { nom: '', roleAutorise: 'ENTREPRISE', actionsPossibles: 'APPROUVER,REJETER' }]
    }));
  };

  const handleRemoveEtape = (index) => {
    setFormData(prev => ({
      ...prev,
      etapes: prev.etapes.filter((_, i) => i !== index)
    }));
  };

  const handleEtapeChange = (index, field, val) => {
    setFormData(prev => {
      const updated = [...prev.etapes];
      updated[index] = { ...updated[index], [field]: val };
      return { ...prev, etapes: updated };
    });
  };

  const handleSubmitModal = async (e) => {
    e.preventDefault();
    if (!formData.nom.trim()) {
      setFormError('Le nom du workflow est requis.');
      return;
    }

    const cleanEtapes = formData.etapes
      .filter(et => et.nom && et.nom.trim())
      .map((et, idx) => ({
        ordre: idx + 1,
        nom: et.nom.trim(),
        roleAutorise: et.roleAutorise || 'ENTREPRISE',
        actionsPossibles: et.actionsPossibles || 'APPROUVER,REJETER',
        conditionsPassage: et.conditionsPassage || ''
      }));

    if (cleanEtapes.length === 0) {
      setFormError('Veuillez définir au moins une étape pour ce modèle.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      if (modalMode === 'create') {
        await api.post('/workflow-modeles', {
          nom: formData.nom.trim(),
          description: formData.description.trim(),
          etapes: cleanEtapes
        });
        showToast('Nouveau workflow enregistré en base de données.');
      } else {
        await api.put(`/workflow-modeles/${currentModeleId}`, {
          nom: formData.nom.trim(),
          description: formData.description.trim(),
          etapes: cleanEtapes
        });
        showToast('Workflow mis à jour avec succès.');
      }
      setIsModalOpen(false);
      fetchModeles();
    } catch (err) {
      console.error(err);
      setFormError(err.response?.data?.message || 'Erreur lors de l\'enregistrement.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Handlers : Application d'un modèle ─────────────────────
  const handleOpenApply = async (modele) => {
    setActiveMenuId(null);
    setApplyModal({
      isOpen: true,
      modele,
      projects: [],
      selectedVoletId: '',
      submitting: false,
      error: ''
    });
    try {
      const res = await api.get('/projects');
      setApplyModal(prev => ({ ...prev, projects: Array.isArray(res.data) ? res.data : [] }));
    } catch (err) {
      setApplyModal(prev => ({ ...prev, error: 'Impossible de charger vos projets.' }));
    }
  };

  const handleConfirmApply = async () => {
    if (!applyModal.selectedVoletId) {
      setApplyModal(prev => ({ ...prev, error: 'Veuillez sélectionner un volet.' }));
      return;
    }
    setApplyModal(prev => ({ ...prev, submitting: true, error: '' }));
    try {
      await api.post(`/workflow-modeles/${applyModal.modele.id}/apply`, {
        voletId: Number(applyModal.selectedVoletId)
      });
      showToast(`Le modèle « ${applyModal.modele.nom} » a été appliqué au volet.`);
      setApplyModal(prev => ({ ...prev, isOpen: false, submitting: false }));
      fetchModeles();
    } catch (err) {
      setApplyModal(prev => ({
        ...prev,
        submitting: false,
        error: err.response?.data?.message || 'Erreur lors de l\'application du modèle.'
      }));
    }
  };

  // ── Handlers : Suppression ──────────────────────────────────
  const handleOpenDelete = (modele) => {
    setActiveMenuId(null);
    setDeleteModal({ isOpen: true, modele, submitting: false });
  };

  const handleConfirmDelete = async () => {
    setDeleteModal(prev => ({ ...prev, submitting: true }));
    try {
      await api.delete(`/workflow-modeles/${deleteModal.modele.id}`);
      showToast(`Workflow « ${deleteModal.modele.nom} » supprimé.`);
      setDeleteModal({ isOpen: false, modele: null, submitting: false });
      fetchModeles();
    } catch (err) {
      showToast('Impossible de supprimer ce workflow.');
      setDeleteModal(prev => ({ ...prev, submitting: false }));
    }
  };

  return (
    <div className="projects-page-container">
      {/* ── Topbar (Strictement identique à la page Projets) ── */}
      <Navbar currentTitle="Workflows" user={user} onLogout={onLogout} />

      {/* ── Toast Alert ── */}
      {toastMessage && (
        <div className="workflows-toast">
          {toastMessage}
        </div>
      )}

      {/* ── Main Content (Strictement identique à la page Projets) ── */}
      <main className="projects-main-content">
        {/* Header section: Titles & New Button (Même structure et forme que Projets) */}
        <div className="projects-header-section">
          <div className="projects-header-titles">
            <h1>Workflows</h1>
            <p>
              {isAdmin
                ? 'Créez des modèles de workflows à appliquer sur un volet.'
                : 'Consultez les modèles et appliquez-les aux volets de vos projets.'}
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              className="projects-btn-new"
              onClick={handleOpenCreate}
            >
              <Icon name="plus" size={16} />
              <span>Nouveau workflow</span>
            </button>
          )}
        </div>

        {/* Toolbar avec champ de recherche identique à la page Projets */}
        <div className="projects-toolbar" >
          <div className="projects-search-box" >
            <span className="search-icon">
              <Icon name="search" size={15} />
            </span>
            <input
              type="text"
              placeholder="Rechercher..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Bandeau d'information « Des workflows indépendants » */}


        {/* Message d'erreur éventuel */}
        {error && (
          <div className="workflows-error-banner">
            <p>{error}</p>
            <button onClick={fetchModeles} className="btn-retry">Réessayer</button>
          </div>
        )}

        {/* Grille de modèles issus de la BDD */}
        {loading ? (
          <div className="workflows-loading-state">
            <div className="spinner" />
            <p>Chargement des modèles depuis la base de données...</p>
          </div>
        ) : filteredModeles.length === 0 ? (
          <div className="workflows-empty-state">
            <div className="empty-icon-wrap">
              <Icon name="workflow" size={36} />
            </div>
            <h3>Aucun modèle de workflow trouvé</h3>
            <p>
              {search
                ? `Aucun workflow ne correspond à la recherche « ${search} ».`
                : 'Aucun modèle de workflow n\'a encore été enregistré en base de données.'}
            </p>
            {isAdmin && !search && (
              <button
                type="button"
                className="projects-btn-new"
                style={{ marginTop: 12, margin: '12px auto 0' }}
                onClick={handleOpenCreate}
              >
                <Icon name="plus" size={16} />
                <span>Créer un premier workflow</span>
              </button>
            )}
          </div>
        ) : (
          <div className="workflows-cards-grid">
            {filteredModeles.map((modele) => {
              const etapes = Array.isArray(modele.etapes) ? modele.etapes : [];
              const projetsCount = modele.projetsCount || 0;

              return (
                <div key={modele.id} className="workflow-card">
                  {/* Haut de carte */}
                  <div className="workflow-card-top">
                    <div className="card-identity">
                      <div className="workflow-icon-badge">
                        <Icon name="filter" size={18} />
                      </div>
                      <div className="card-name-group">
                        <h3 className="card-title">{modele.nom}</h3>
                        <span className="card-subtitle">
                          Utilisé dans {projetsCount} projet{projetsCount > 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>

                    {/* Menu Options (trois points) */}
                    <div className="card-menu-container" onClick={(e) => e.stopPropagation()}>
                      <button
                        className="btn-dots-options"
                        onClick={() => setActiveMenuId(activeMenuId === modele.id ? null : modele.id)}
                        title="Options"
                        aria-label="Options"
                      >
                        <Icon name="more" size={16} />
                      </button>

                      {activeMenuId === modele.id && (
                        <div className="card-dropdown-menu" ref={menuRef}>
                          <button onClick={() => handleOpenApply(modele)}>
                            Appliquer au projet
                          </button>
                          {isAdmin && (
                            <>
                              <button onClick={() => handleOpenEdit(modele)}>
                                Modifier le modèle
                              </button>
                              <div className="dropdown-divider" />
                              <button className="text-danger" onClick={() => handleOpenDelete(modele)}>
                                Supprimer
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Liste verticale des étapes */}
                  <div className="workflow-card-steps">
                    {etapes.map((etape, idx) => {
                      const isChecked = idx < 2;
                      return (
                        <div key={idx} className="step-row-item">
                          <div className={`step-badge-indicator ${isChecked ? 'step-badge-green' : 'step-badge-gray'}`}>
                            {isChecked ? '✓' : idx + 1}
                          </div>
                          <span className="step-label-name">{etape.nom}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Bouton en bas de carte */}
                  <div className="workflow-card-bottom">
                    {isAdmin ? (
                      <button className="btn-card-bottom" onClick={() => handleOpenEdit(modele)}>
                        Modifier le modèle
                      </button>
                    ) : (
                      <button className="btn-card-bottom" onClick={() => handleOpenApply(modele)}>
                        Utiliser le modèle
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* ── MODALE CRÉATION / ÉDITION ── */}
      {isModalOpen && (
        <div className="workflows-modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="workflows-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="workflows-modal-header">
              <h2>{modalMode === 'create' ? 'Nouveau workflow' : 'Modifier le modèle'}</h2>
              <button className="modal-close-btn" onClick={() => setIsModalOpen(false)}>
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitModal}>
              <div className="workflows-modal-body">
                {formError && (
                  <div className="form-error-banner">{formError}</div>
                )}

                <div className="form-group">
                  <label htmlFor="wf-nom">Nom du modèle *</label>
                  <input
                    id="wf-nom"
                    type="text"
                    required
                    placeholder="Ex : Cycle de validation standard"
                    value={formData.nom}
                    onChange={(e) => setFormData(prev => ({ ...prev, nom: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="wf-desc">Description</label>
                  <textarea
                    id="wf-desc"
                    rows="2"
                    placeholder="Brève description de ce workflow..."
                    value={formData.description}
                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  />
                </div>

                <div className="steps-editor-section">
                  <div className="steps-editor-header">
                    <label>Étapes du workflow</label>
                    <button type="button" className="btn-add-step-inline" onClick={handleAddEtape}>
                      + Ajouter une étape
                    </button>
                  </div>

                  <div className="steps-list-builder">
                    {formData.etapes.map((etape, idx) => (
                      <div key={idx} className="step-builder-row">
                        <span className="step-number-tag">{idx + 1}</span>
                        <input
                          type="text"
                          placeholder="Nom de l'étape"
                          value={etape.nom}
                          onChange={(e) => handleEtapeChange(idx, 'nom', e.target.value)}
                          className="input-step-name"
                          required
                        />
                        <select
                          value={etape.roleAutorise}
                          onChange={(e) => handleEtapeChange(idx, 'roleAutorise', e.target.value)}
                          className="select-step-role"
                        >
                          <option value="ENTREPRISE">Entreprise</option>
                          <option value="CLIENT">Client</option>
                          <option value="PARTENAIRE">Partenaire</option>
                        </select>
                        {formData.etapes.length > 1 && (
                          <button
                            type="button"
                            className="btn-remove-step-row"
                            onClick={() => handleRemoveEtape(idx)}
                            title="Supprimer cette étape"
                          >
                            <Icon name="close" size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="workflows-modal-footer">
                <button
                  type="button"
                  className="btn-modal-cancel"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="btn-modal-submit"
                  disabled={submitting}
                >
                  {submitting ? 'Enregistrement...' : 'Enregistrer le modèle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODALE APPLIQUER UN MODÈLE ── */}
      {applyModal.isOpen && (
        <div className="workflows-modal-backdrop" onClick={() => setApplyModal(prev => ({ ...prev, isOpen: false }))}>
          <div className="workflows-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="workflows-modal-header">
              <h2>Appliquer le modèle</h2>
              <button className="modal-close-btn" onClick={() => setApplyModal(prev => ({ ...prev, isOpen: false }))}>
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="workflows-modal-body">
              <p className="apply-instruction-text">
                Appliquer <strong>« {applyModal.modele?.nom} »</strong> à un volet de projet.
                Les étapes du volet sélectionné seront synchronisées avec celles de ce modèle en base de données.
              </p>

              {applyModal.error && (
                <div className="form-error-banner">{applyModal.error}</div>
              )}

              <div className="form-group">
                <label>Sélectionner le volet concerné *</label>
                <select
                  value={applyModal.selectedVoletId}
                  onChange={(e) => setApplyModal(prev => ({ ...prev, selectedVoletId: e.target.value }))}
                >
                  <option value="">-- Choisir un volet parmi vos projets --</option>
                  {applyModal.projects.map((p) => (
                    <optgroup key={p.id} label={`${p.code || ''} ${p.nom}`}>
                      {(p.volets || []).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.type === 'CLIENT' ? 'Volet Client' : `Volet Partenaire (${v.partenaireNom || v.partenaire?.nom || 'Partenaire'})`}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>

            <div className="workflows-modal-footer">
              <button
                type="button"
                className="btn-modal-cancel"
                onClick={() => setApplyModal(prev => ({ ...prev, isOpen: false }))}
                disabled={applyModal.submitting}
              >
                Annuler
              </button>
              <button
                type="button"
                className="btn-modal-submit"
                onClick={handleConfirmApply}
                disabled={applyModal.submitting || !applyModal.selectedVoletId}
              >
                {applyModal.submitting ? 'Application...' : 'Appliquer ce modèle'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODALE SUPPRESSION ── */}
      {deleteModal.isOpen && (
        <div className="workflows-modal-backdrop" onClick={() => setDeleteModal(prev => ({ ...prev, isOpen: false }))}>
          <div className="workflows-modal-content modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="workflows-modal-header">
              <h2>Supprimer le workflow</h2>
              <button className="modal-close-btn" onClick={() => setDeleteModal(prev => ({ ...prev, isOpen: false }))}>
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="workflows-modal-body">
              <p>Êtes-vous sûr de vouloir supprimer définitivement le modèle <strong>« {deleteModal.modele?.nom} »</strong> ?</p>
              <p className="text-muted-warning">Cette action supprimera le modèle de la base de données.</p>
            </div>

            <div className="workflows-modal-footer">
              <button
                type="button"
                className="btn-modal-cancel"
                onClick={() => setDeleteModal(prev => ({ ...prev, isOpen: false }))}
                disabled={deleteModal.submitting}
              >
                Annuler
              </button>
              <button
                type="button"
                className="btn-modal-danger"
                onClick={handleConfirmDelete}
                disabled={deleteModal.submitting}
              >
                {deleteModal.submitting ? 'Suppression...' : 'Supprimer définitivement'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
