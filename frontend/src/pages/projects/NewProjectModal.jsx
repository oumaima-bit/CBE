import { useState, useEffect, useId } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';

const INITIAL_CLIENT_WORKFLOW = [
  { id: 1, nom: 'Cadrage', validateur: 'Entreprise' },
  { id: 2, nom: 'Production', validateur: 'Entreprise' },
  { id: 3, nom: 'Recette', validateur: 'Entreprise' },
  { id: 4, nom: 'Validation', validateur: 'Entreprise' }
];

const INITIAL_PARTNER_WORKFLOW = [
  { id: 1, nom: 'Brief', validateur: 'Entreprise' },
  { id: 2, nom: 'Préparation', validateur: 'Entreprise' },
  { id: 3, nom: 'Livraison', validateur: 'Entreprise' },
  { id: 4, nom: 'Approbation', validateur: 'Partenaire' }
];

const FALLBACK_MANAGERS = [
  { id: 1, nom: 'Sarah Amrani', email: 's.amrani@cbe.ma' },
  { id: 2, nom: 'Yassine Karim', email: 'y.karim@cbe.ma' },
  { id: 3, nom: 'Mehdi Larbi', email: 'm.larbi@cbe.ma' }
];

const CLIENT_VALIDATOR_OPTIONS = [
  { value: 'Entreprise', label: 'Entreprise' },
  { value: 'Client', label: 'Validation client' },
  { value: 'Double validation', label: 'Double validation' }
];

const PARTNER_VALIDATOR_OPTIONS = [
  { value: 'Entreprise', label: 'Entreprise' },
  { value: 'Partenaire', label: 'Validation partenaire' },
  { value: 'Double validation', label: 'Double validation' }
];

export default function NewProjectModal({
  isOpen,
  onClose,
  onProjectCreated,
  clients = [],
  partners = [],
  availableManagers = [],
  nextCode = 'PRJ-025',
  currentUser = null
}) {
  const isManager = (currentUser?.profil || '').toUpperCase() === 'MANAGER';
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [managersList, setManagersList] = useState([]);
  const [showAddManagerForm, setShowAddManagerForm] = useState(false);
  const [newManagerData, setNewManagerData] = useState({ prenom: '', nom: '', email: '', password: 'Password123!' });
  const [isCreatingManager, setIsCreatingManager] = useState(false);

  // Strictly filter out any user with profil === 'ADMIN' or role === 'ADMIN'
  useEffect(() => {
    const strictlyManagers = (availableManagers || []).filter(
      (m) => m.profil === 'MANAGER' || (m.profil !== 'ADMIN' && m.role !== 'ADMIN')
    );
    if (strictlyManagers.length > 0) {
      setManagersList(strictlyManagers);
    } else {
      setManagersList(FALLBACK_MANAGERS);
    }
  }, [availableManagers]);

  useEffect(() => {
    if (!isOpen) return;
    api.get('/projects/next-code')
      .then((res) => {
        const suggested = res.data?.code;
        if (suggested) {
          setFormData((prev) => ({ ...prev, code: suggested }));
        }
      })
      .catch(() => {
        if (nextCode) {
          setFormData((prev) => ({ ...prev, code: prev.code || nextCode }));
        }
      });
  }, [isOpen, nextCode]);

  const displayManagers = managersList.length > 0 ? managersList : FALLBACK_MANAGERS;

  // Form State
  const [formData, setFormData] = useState({
    nom: '',
    code: nextCode,
    statut: 'ACTIF',
    description: '',
    dateDebut: '',
    dateEcheance: '',
    clientId: clients.length > 0 ? String(clients[0].id) : '',
    clientNom: clients.length > 0 ? (clients[0].nomEntreprise || `${clients[0].prenom} ${clients[0].nom}`) : '',
    selectedManagers: [displayManagers[0]?.nom || 'Sarah Amrani'],
    selectedPartners: []
  });

  // Workflows state
  const [clientWorkflow, setClientWorkflow] = useState(INITIAL_CLIENT_WORKFLOW);
  const [partnerWorkflows, setPartnerWorkflows] = useState({});

  // Partner associate dropdown toggle
  const [showPartnerPicker, setShowPartnerPicker] = useState(false);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleClientSelect = (e) => {
    const selectedId = e.target.value;
    const clientObj = clients.find((c) => String(c.id) === String(selectedId));
    setFormData((prev) => ({
      ...prev,
      clientId: selectedId,
      clientNom: clientObj ? (clientObj.nomEntreprise || `${clientObj.prenom} ${clientObj.nom}`) : 'Atlas Industries'
    }));
  };

  const toggleManager = (managerNom) => {
    setFormData((prev) => {
      const exists = prev.selectedManagers.includes(managerNom);
      return {
        ...prev,
        selectedManagers: exists
          ? prev.selectedManagers.filter((m) => m !== managerNom)
          : [...prev.selectedManagers, managerNom]
      };
    });
  };

  const handleCreateNewManager = async (e) => {
    e.preventDefault();
    if (!newManagerData.prenom.trim() || !newManagerData.nom.trim() || !newManagerData.email.trim()) return;
    try {
      setIsCreatingManager(true);
      const res = await api.post('/projects/managers', newManagerData);
      if (res.data) {
        const createdNom = `${res.data.prenom} ${res.data.nom}`;
        setManagersList((prev) => [...prev, res.data]);
        setFormData((prev) => ({
          ...prev,
          selectedManagers: [...prev.selectedManagers, createdNom]
        }));
        setShowAddManagerForm(false);
        setNewManagerData({ prenom: '', nom: '', email: '', password: 'Password123!' });
      }
    } catch (err) {
      console.error('Erreur création manager:', err);
      alert(err.response?.data?.error || 'Erreur lors de la création du manager');
    } finally {
      setIsCreatingManager(false);
    }
  };

  const handleAddPartner = (partner) => {
    if (formData.selectedPartners.some((p) => p.id === partner.id)) {
      setShowPartnerPicker(false);
      return;
    }
    const partnerName = partner.raisonSociale || `${partner.prenom || ''} ${partner.nom || ''}`.trim() || 'Partenaire';
    const initials = (partner.raisonSociale
      ? partner.raisonSociale.slice(0, 2)
      : (partner.prenom?.[0] || 'P') + (partner.nom?.[0] || 'A')
    ).toUpperCase();

    const partnerItem = {
      id: partner.id,
      nom: partnerName,
      raisonSociale: partnerName,
      code: initials
    };

    setFormData((prev) => ({
      ...prev,
      selectedPartners: [...prev.selectedPartners, partnerItem]
    }));

    // Initialize partner workflow
    setPartnerWorkflows((prev) => ({
      ...prev,
      [partner.id]: [...INITIAL_PARTNER_WORKFLOW]
    }));

    setShowPartnerPicker(false);
  };

  const handleRemovePartner = (partnerId) => {
    setFormData((prev) => ({
      ...prev,
      selectedPartners: prev.selectedPartners.filter((p) => p.id !== partnerId)
    }));
    setPartnerWorkflows((prev) => {
      const next = { ...prev };
      delete next[partnerId];
      return next;
    });
  };

  // Workflow steps manipulation
  const updateClientStep = (idx, field, value) => {
    setClientWorkflow((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: value };
      return copy;
    });
  };

  const removeClientStep = (idx) => {
    if (clientWorkflow.length <= 1) return;
    setClientWorkflow((prev) => prev.filter((_, i) => i !== idx));
  };

  const addClientStep = () => {
    setClientWorkflow((prev) => [
      ...prev,
      { id: Date.now(), nom: `Étape ${prev.length + 1}`, validateur: 'Entreprise' }
    ]);
  };

  const updatePartnerStep = (partnerId, idx, field, value) => {
    setPartnerWorkflows((prev) => {
      const steps = prev[partnerId] ? [...prev[partnerId]] : [...INITIAL_PARTNER_WORKFLOW];
      steps[idx] = { ...steps[idx], [field]: value };
      return { ...prev, [partnerId]: steps };
    });
  };

  const removePartnerStep = (partnerId, idx) => {
    setPartnerWorkflows((prev) => {
      const steps = prev[partnerId] || [];
      if (steps.length <= 1) return prev;
      return { ...prev, [partnerId]: steps.filter((_, i) => i !== idx) };
    });
  };

  const addPartnerStep = (partnerId) => {
    setPartnerWorkflows((prev) => {
      const steps = prev[partnerId] || [];
      return {
        ...prev,
        [partnerId]: [
          ...steps,
          { id: Date.now(), nom: `Étape ${steps.length + 1}`, validateur: 'Entreprise' }
        ]
      };
    });
  };

  // Step validation and transition
  const handleNext = async () => {
    setError('');
    if (step === 1) {
      if (!formData.nom.trim()) {
        setError('Veuillez renseigner le nom du projet.');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (clients.length === 0) {
        setError("Aucun client n'est encore enregistré. Veuillez créer au moins un client dans l'onglet Clients avant de créer un projet.");
        return;
      }
      if (!formData.clientId) {
        setError('Le client principal est obligatoire.');
        return;
      }
      setStep(3);
    } else if (step === 3) {
      setStep(4);
    } else if (step === 4) {
      if (isSubmitting) return;
      try {
        setIsSubmitting(true);
        setError('');

        const selectedPartnerIds = (formData.selectedPartners || [])
          .map((p) => Number(p.id))
          .filter((id) => !isNaN(id) && id > 0);

        const clientStepsPayload = clientWorkflow.map((s, idx) => {
          let role = 'ENTREPRISE';
          const v = (s.validateur || '').toUpperCase();
          if (v.includes('DOUBLE')) role = 'DOUBLE_VALIDATION';
          else if (v.includes('CLIENT')) role = 'CLIENT';
          else if (v.includes('PARTENAIRE')) role = 'PARTENAIRE';
          return {
            ordre: idx + 1,
            nom: s.nom,
            validateur: s.validateur,
            roleAutorise: role,
            actionsPossibles: 'APPROUVER,REJETER'
          };
        });

        const partnerWorkflowsPayload = {};
        (formData.selectedPartners || []).forEach((p) => {
          const steps = partnerWorkflows[p.id] || INITIAL_PARTNER_WORKFLOW;
          partnerWorkflowsPayload[p.id] = steps.map((s, idx) => {
            let role = 'ENTREPRISE';
            const v = (s.validateur || '').toUpperCase();
            if (v.includes('DOUBLE')) role = 'DOUBLE_VALIDATION';
            else if (v.includes('PARTENAIRE')) role = 'PARTENAIRE';
            else if (v.includes('CLIENT')) role = 'CLIENT';
            return {
              ordre: idx + 1,
              nom: s.nom,
              validateur: s.validateur,
              roleAutorise: role,
              actionsPossibles: 'APPROUVER,REJETER'
            };
          });
        });

        // Résolution du manager
        let chosenManagerId = null;
        if (isManager && currentUser?.id) {
          chosenManagerId = currentUser.id;
        } else if (formData.selectedManagers && formData.selectedManagers.length > 0) {
          const mgr = displayManagers.find((m) => m.nom === formData.selectedManagers[0]);
          if (mgr && mgr.id) chosenManagerId = mgr.id;
        }

        const payload = {
          nom: formData.nom.trim(),
          code: formData.code?.trim() || undefined,
          statut: formData.statut || 'ACTIF',
          description: formData.description || '',
          dateDebut: formData.dateDebut || null,
          dateFin: formData.dateEcheance || null,
          dateEcheance: formData.dateEcheance || null,
          clientId: Number(formData.clientId),
          managerId: chosenManagerId,
          partnerIds: selectedPartnerIds,
          clientWorkflow: clientStepsPayload,
          partnerWorkflows: partnerWorkflowsPayload
        };

        const res = await api.post('/projects', payload);
        onProjectCreated(res.data);
        onClose();
      } catch (err) {
        console.error('Erreur création projet:', err);
        setError(err.response?.data?.error || err.message || 'Erreur lors de la création du projet sur le serveur.');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handlePrev = () => {
    setError('');
    if (step > 1) {
      setStep((prev) => prev - 1);
    }
  };

  const displayClients = clients;
  const displayPartners = partners;

  return (
    <div className="prj-modal-overlay" onClick={onClose}>
      <div className="prj-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* ── Modal Header ── */}
        <div className="prj-modal-header">
          <div className="prj-modal-header-titles">
            <span className="prj-modal-eyebrow">NOUVEAU PROJET</span>
            <h2>Créer un espace projet</h2>
          </div>
          <button
            type="button"
            className="prj-modal-close-btn"
            onClick={onClose}
            aria-label="Fermer"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* ── Stepper (4 steps) ── */}
        <div className="prj-stepper-container">
          <div className="prj-stepper">
            {/* Step 1: Informations */}
            <div className={`prj-step-item ${step === 1 ? 'active' : step > 1 ? 'completed' : ''}`}>
              <div className="prj-step-circle">
                {step > 1 ? <Icon name="check" size={14} /> : '1'}
              </div>
              <span className="prj-step-label">Informations</span>
            </div>

            <div className={`prj-step-line ${step > 1 ? 'completed' : ''}`} />

            {/* Step 2: Intervenants */}
            <div className={`prj-step-item ${step === 2 ? 'active' : step > 2 ? 'completed' : ''}`}>
              <div className="prj-step-circle">
                {step > 2 ? <Icon name="check" size={14} /> : '2'}
              </div>
              <span className="prj-step-label">Intervenants</span>
            </div>

            <div className={`prj-step-line ${step > 2 ? 'completed' : ''}`} />

            {/* Step 3: Workflows */}
            <div className={`prj-step-item ${step === 3 ? 'active' : step > 3 ? 'completed' : ''}`}>
              <div className="prj-step-circle">
                {step > 3 ? <Icon name="check" size={14} /> : '3'}
              </div>
              <span className="prj-step-label">Workflow</span>
            </div>

            <div className={`prj-step-line ${step > 3 ? 'completed' : ''}`} />

            {/* Step 4: Confirmation */}
            <div className={`prj-step-item ${step === 4 ? 'active' : ''}`}>
              <div className="prj-step-circle">4</div>
              <span className="prj-step-label">Confirmation</span>
            </div>
          </div>
        </div>

        {/* ── Error Banner ── */}
        {error && (
          <div className="prj-modal-error-banner">
            <Icon name="shield" size={15} />
            <span>{error}</span>
          </div>
        )}

        {/* ── Modal Body Content by Step ── */}
        <div className="prj-modal-body">
          {/* ═══════════════ ÉTAPE 1: INFORMATIONS ═══════════════ */}
          {step === 1 && (
            <div className="prj-step-content">
              {/* Section Header */}
              <div className="prj-section-header">
                <div className="prj-section-icon prj-icon-blue">
                  <Icon name="folder" size={20} />
                </div>
                <div>
                  <h3>Informations générales</h3>
                  <p>Définissez l'identité et le calendrier du projet.</p>
                </div>
              </div>

              {/* Form Fields */}
              <div className="prj-form-group">
                <label>Nom du projet</label>
                <input
                  type="text"
                  name="nom"
                  value={formData.nom}
                  onChange={handleChange}
                  placeholder="Ex. Migration Cloud"
                  autoFocus
                />
              </div>

              <div className="prj-form-row">
                <div className="prj-form-group">
                  <label>Code projet</label>
                  <input
                    type="text"
                    name="code"
                    value={formData.code}
                    onChange={handleChange}
                    placeholder="PRJ-025"
                  />
                </div>

                <div className="prj-form-group">
                  <label>Statut initial</label>
                  <select
                    name="statut"
                    value={formData.statut}
                    onChange={handleChange}
                  >
                    <option value="ACTIF">Actif</option>
                    <option value="EN_PAUSE">En pause</option>
                  </select>
                </div>
              </div>

              <div className="prj-form-group">
                <label>Description</label>
                <textarea
                  name="description"
                  rows={3}
                  value={formData.description}
                  onChange={handleChange}
                  placeholder="Objectifs et contexte du projet..."
                />
              </div>

              <div className="prj-form-row">
                <div className="prj-form-group">
                  <label>Date de début</label>
                  <input
                    type="date"
                    name="dateDebut"
                    value={formData.dateDebut}
                    onChange={handleChange}
                  />
                </div>

                <div className="prj-form-group">
                  <label>Date d'échéance</label>
                  <input
                    type="date"
                    name="dateEcheance"
                    value={formData.dateEcheance}
                    onChange={handleChange}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ═══════════════ ÉTAPE 2: INTERVENANTS ═══════════════ */}
          {step === 2 && (
            <div className="prj-step-content">
              {/* Section Header */}
              <div className="prj-section-header">
                <div className="prj-section-icon prj-icon-blue">
                  <Icon name="users" size={20} />
                </div>
                <div>
                  <h3>Client et équipe projet</h3>
                  <p>Le volet client est créé automatiquement. Les partenaires restent strictement isolés.</p>
                </div>
              </div>

              {/* Client principal */}
              <div className="prj-form-group">
                <div className="prj-label-with-tag">
                  <label>Client principal</label>
                  <span className="prj-tag-required">Obligatoire</span>
                </div>
                <select
                  value={formData.clientId}
                  onChange={handleClientSelect}
                >
                  <option value="">Sélectionner un client</option>
                  {displayClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nomEntreprise ? `${c.nomEntreprise} (${c.prenom} ${c.nom})` : `${c.prenom} ${c.nom}`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Managers assignés */}
              <div className="prj-form-group">
                <label>Managers assignés</label>
                <div className="prj-managers-box">
                  {displayManagers.map((m) => {
                    const isSelected = formData.selectedManagers.includes(m.nom);
                    return (
                      <div
                        key={m.id}
                        className={`prj-manager-row ${isSelected ? 'selected' : ''}`}
                        onClick={() => toggleManager(m.nom)}
                      >
                        <span className="prj-manager-name">{m.nom}</span>
                        {isSelected && (
                          <span className="prj-manager-check">
                            <Icon name="check" size={14} />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                  <small className="prj-field-hint" style={{ margin: 0 }}>
                    Les managers sélectionnés auront accès à tous les volets du projet.
                  </small>
                  <button
                    type="button"
                    onClick={() => setShowAddManagerForm(!showAddManagerForm)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#0284c7',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: '2px 6px'
                    }}
                  >
                    {showAddManagerForm ? 'Annuler' : '+ Ajouter un manager'}
                  </button>
                </div>

                {showAddManagerForm && (
                  <div style={{
                    marginTop: '10px',
                    padding: '12px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px'
                  }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                      <input
                        type="text"
                        placeholder="Prénom"
                        value={newManagerData.prenom}
                        onChange={(e) => setNewManagerData({ ...newManagerData, prenom: e.target.value })}
                        style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                      />
                      <input
                        type="text"
                        placeholder="Nom"
                        value={newManagerData.nom}
                        onChange={(e) => setNewManagerData({ ...newManagerData, nom: e.target.value })}
                        style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px' }}>
                      <input
                        type="email"
                        placeholder="Email (ex: s.amrani@cbe.ma)"
                        value={newManagerData.email}
                        onChange={(e) => setNewManagerData({ ...newManagerData, email: e.target.value })}
                        style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                      />
                      <button
                        type="button"
                        onClick={handleCreateNewManager}
                        disabled={isCreatingManager}
                        style={{
                          backgroundColor: '#0284c7',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '4px',
                          padding: '6px 14px',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        {isCreatingManager ? '...' : 'Enregistrer'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Partenaires associés */}
              <div className="prj-form-group">
                <div className="prj-partner-section-header">
                  <div>
                    <label>Partenaires associés</label>
                    <small className="prj-field-hint">
                      Un volet indépendant sera créé pour chaque partenaire.
                    </small>
                  </div>
                  <div className="prj-associate-btn-wrapper">
                    <button
                      type="button"
                      className="prj-btn-associate"
                      onClick={() => setShowPartnerPicker(!showPartnerPicker)}
                    >
                      <Icon name="plus" size={14} />
                      <span>Associer</span>
                    </button>

                    {showPartnerPicker && (
                      <div className="prj-partner-dropdown-picker">
                        <div className="prj-picker-title">Sélectionner un partenaire</div>
                        <div className="prj-picker-list">
                          {displayPartners.map((p) => {
                            const name = p.raisonSociale || `${p.prenom} ${p.nom}`;
                            const isAssoc = formData.selectedPartners.some((sp) => sp.id === p.id);
                            return (
                              <button
                                key={p.id}
                                type="button"
                                className={`prj-picker-item ${isAssoc ? 'disabled' : ''}`}
                                onClick={() => handleAddPartner(p)}
                                disabled={isAssoc}
                              >
                                <span>{name}</span>
                                {isAssoc && <small>(Déjà associé)</small>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* List of Associated Partners */}
                <div className="prj-associated-partners-list">
                  {formData.selectedPartners.map((p) => (
                    <div key={p.id} className="prj-partner-card-pill">
                      <div className="prj-partner-pill-badge">{p.code || 'CI'}</div>
                      <div className="prj-partner-pill-info">
                        <strong>{p.nom}</strong>
                        <small>Volet partenaire indépendant</small>
                      </div>
                      <button
                        type="button"
                        className="prj-partner-pill-remove"
                        onClick={() => handleRemovePartner(p.id)}
                        title="Retirer ce partenaire"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                  ))}

                  {formData.selectedPartners.length === 0 && (
                    <div className="prj-partners-empty">
                      Aucun partenaire associé. Cliquez sur « + Associer » pour ajouter un sous-traitant.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ═══════════════ ÉTAPE 3: WORKFLOWS ═══════════════ */}
          {step === 3 && (
            <div className="prj-step-content">
              {/* Section Header */}
              <div className="prj-section-header">
                <div className="prj-section-icon prj-icon-blue">
                  <Icon name="workflow" size={20} />
                </div>
                <div>
                  <h3>Configuration des workflows</h3>
                  <p>Chaque volet dispose d'étapes de validation et de suivi indépendantes.</p>
                </div>
              </div>

              {/* 1. Workflow du volet client */}
              <div className="prj-workflow-card">
                <div className="prj-wf-card-header">
                  <div className="prj-wf-title-group">
                    <span className="prj-wf-icon-client">
                      <Icon name="users" size={17} />
                    </span>
                    <div>
                      <h4>Étapes du volet client</h4>
                      <small>Visible par le client et l'équipe entreprise</small>
                    </div>
                  </div>
                  <span className="prj-badge-independent">Indépendant</span>
                </div>

                {/* Vertical Steps List */}
                <div className="prj-wf-steps-list">
                  {clientWorkflow.map((st, idx) => (
                    <div key={st.id || idx} className="prj-wf-step-row">
                      <div className="prj-wf-step-indicator">
                        <span className="prj-wf-step-num">{idx + 1}</span>
                        {idx < clientWorkflow.length - 1 && <span className="prj-wf-connector-line" />}
                      </div>

                      <div className="prj-wf-step-input-wrap">
                        <input
                          type="text"
                          value={st.nom}
                          onChange={(e) => updateClientStep(idx, 'nom', e.target.value)}
                          placeholder="Nom de l'étape"
                        />
                      </div>

                      <div className="prj-wf-step-validator-select">
                        <select
                          value={st.validateur || 'Entreprise'}
                          onChange={(e) => updateClientStep(idx, 'validateur', e.target.value)}
                        >
                          {CLIENT_VALIDATOR_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        className="prj-wf-step-remove"
                        onClick={() => removeClientStep(idx)}
                        disabled={clientWorkflow.length <= 1}
                        title="Supprimer cette étape"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="prj-wf-card-footer">
                  <button
                    type="button"
                    className="prj-btn-add-step"
                    onClick={addClientStep}
                  >
                    <Icon name="plus" size={14} />
                    <span>Ajouter une étape</span>
                  </button>
                </div>
              </div>

              {/* 2. Workflows partenaires (Un par partenaire associé) */}
              {formData.selectedPartners.map((p) => {
                const steps = partnerWorkflows[p.id] || INITIAL_PARTNER_WORKFLOW;
                return (
                  <div key={p.id} className="prj-workflow-card">
                    <div className="prj-wf-card-header">
                      <div className="prj-wf-title-group">
                        <span className="prj-wf-icon-partner">
                          <Icon name="partner" size={17} />
                        </span>
                        <div>
                          <h4>Étapes partenaire · {p.nom}</h4>
                          <small>Visible uniquement par {p.nom} et l'équipe entreprise</small>
                        </div>
                      </div>
                      <span className="prj-badge-independent">Indépendant</span>
                    </div>

                    {/* Vertical Steps List */}
                    <div className="prj-wf-steps-list">
                      {steps.map((st, idx) => (
                        <div key={st.id || idx} className="prj-wf-step-row">
                          <div className="prj-wf-step-indicator">
                            <span className="prj-wf-step-num">{idx + 1}</span>
                            {idx < steps.length - 1 && <span className="prj-wf-connector-line" />}
                          </div>

                          <div className="prj-wf-step-input-wrap">
                            <input
                              type="text"
                              value={st.nom}
                              onChange={(e) => updatePartnerStep(p.id, idx, 'nom', e.target.value)}
                              placeholder="Nom de l'étape"
                            />
                          </div>

                          <div className="prj-wf-step-validator-select">
                            <select
                              value={st.validateur || 'Entreprise'}
                              onChange={(e) => updatePartnerStep(p.id, idx, 'validateur', e.target.value)}
                            >
                              {PARTNER_VALIDATOR_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <button
                            type="button"
                            className="prj-wf-step-remove"
                            onClick={() => removePartnerStep(p.id, idx)}
                            disabled={steps.length <= 1}
                            title="Supprimer cette étape"
                          >
                            <Icon name="close" size={14} />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="prj-wf-card-footer">
                      <button
                        type="button"
                        className="prj-btn-add-step"
                        onClick={() => addPartnerStep(p.id)}
                      >
                        <Icon name="plus" size={14} />
                        <span>Ajouter une étape</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ═══════════════ ÉTAPE 4: CONFIRMATION ═══════════════ */}
          {step === 4 && (
            <div className="prj-step-content">
              {/* Section Header */}
              <div className="prj-section-header">
                <div className="prj-section-icon prj-icon-blue">
                  <Icon name="check" size={20} />
                </div>
                <div>
                  <h3>Vérification avant création</h3>
                  <p>Le projet sera créé avec des espaces totalement cloisonnés.</p>
                </div>
              </div>

              {/* Summary Cards */}
              <div className="prj-summary-cards-container">
                {/* 1. Projet Card */}
                <div className="prj-summary-card">
                  <div className="prj-summary-icon prj-icon-blue">
                    <Icon name="folder" size={18} />
                  </div>
                  <div className="prj-summary-details">
                    <span className="prj-summary-label">
                      PROJET · {formData.clientNom || 'Client'}
                    </span>
                    <strong className="prj-summary-title">
                      {formData.nom || 'Sans nom'} · {formData.code || nextCode}
                    </strong>
                  </div>
                  <div className="prj-summary-badge-status">
                    <span className="prj-status-dot" />
                    <span>{formData.statut === 'EN_PAUSE' ? 'En pause' : formData.statut === 'ARCHIVE' ? 'Archivé' : 'Actif'}</span>
                  </div>
                </div>

                {/* 2. Volet Client Card */}
                <div className="prj-summary-card">
                  <div className="prj-summary-icon prj-icon-blue">
                    <Icon name="users" size={18} />
                  </div>
                  <div className="prj-summary-details">
                    <span className="prj-summary-label">VOLET CLIENT</span>
                    <strong className="prj-summary-title">
                      {clientWorkflow.length} étapes
                    </strong>
                  </div>
                  <span className="prj-summary-tag-success">
                    Créé automatiquement
                  </span>
                </div>

                {/* 3. Volets Partenaires Cards */}
                {formData.selectedPartners.map((p) => {
                  const partnerSteps = partnerWorkflows[p.id] || INITIAL_PARTNER_WORKFLOW;
                  return (
                    <div key={p.id} className="prj-summary-card">
                      <div className="prj-summary-icon prj-icon-blue">
                        <Icon name="partner" size={18} />
                      </div>
                      <div className="prj-summary-details">
                        <span className="prj-summary-label">VOLET PARTENAIRE</span>
                        <strong className="prj-summary-title">
                          {p.nom} · {partnerSteps.length} étapes
                        </strong>
                      </div>
                      <span className="prj-summary-tag-success">
                        Accès isolé
                      </span>
                    </div>
                  );
                })}

                {/* 4. Cloisonnement Garanti Banner */}
                <div className="prj-security-banner">
                  <div className="prj-security-icon">
                    <Icon name="shield" size={20} />
                  </div>
                  <div className="prj-security-text">
                    <strong>Cloisonnement garanti</strong>
                    <p>
                      Le client ne verra jamais les volets partenaires. Chaque partenaire ne verra que son propre volet.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── Modal Footer ── */}
        <div className="prj-modal-footer">
          {step === 1 ? (
            <button
              type="button"
              className="prj-btn-cancel"
              onClick={onClose}
            >
              Annuler
            </button>
          ) : (
            <button
              type="button"
              className="prj-btn-cancel"
              onClick={handlePrev}
            >
              Précédent
            </button>
          )}

          <div className="prj-footer-right">
            <span className="prj-step-indicator-text">
              Étape {step} sur 4
            </span>
            <button
              type="button"
              className="prj-btn-primary"
              onClick={handleNext}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Création en cours...' : (step === 4 ? 'Créer le projet' : 'Continuer')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
