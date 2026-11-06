// src/pages/projects/ProjectDetailPage.jsx
import { useState, useEffect, useMemo, useCallback } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import './ProjectDetail.css';

function projectStatusLabel(statut) {
  const s = (statut || '').toUpperCase();
  if (s === 'EN_PAUSE') return 'En pause';
  if (s === 'ARCHIVE' || s === 'CLOTURE' || s === 'TERMINE') return 'Archivé';
  return 'Actif';
}

function sujetStatusMeta(statut) {
  const s = (statut || '').toUpperCase();
  if (s === 'EN_ATTENTE_VALIDATION') return { label: 'En attente', cls: 'attente', iconName: 'clock' };
  if (s === 'VALIDEE' || s === 'APPROUVE') return { label: 'Validé', cls: 'approuve', iconName: 'checkCircle' };
  if (s === 'REFUSEE' || s === 'REFUSE') return { label: 'Refusé', cls: 'refuse', iconName: 'xCircle' };
  if (s === 'EN_REVISION') return { label: 'En révision', cls: 'revision', iconName: 'refresh' };
  return { label: 'En cours', cls: 'encours', iconName: 'alertCircle' };
}

function formatFilDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function ProjectDetailPage({
  project: initialProject,
  projectId: propProjectId,
  onBack,
  onProjectUpdated,
  currentUser
}) {
  const canSeeProjectHistory = ['ADMIN', 'MANAGER'].includes(
    (currentUser?.profil || '').toUpperCase()
  );
  const userRole = (currentUser?.role || '').toUpperCase();
  const userProfil = (currentUser?.profil || '').toUpperCase();
  const isClient = userRole === 'CLIENT';
  const isPartenaire = userRole === 'PARTENAIRE';
  const isEntreprise = ['ENTREPRISE', 'ADMIN', 'MANAGER'].includes(userRole) || ['ADMIN', 'MANAGER'].includes(userProfil);

  function canUserValidate(step) {
    if (!step) return false;
    const r = (step.roleAutorise || '').toUpperCase();
    if (r === 'ENTREPRISE') return isEntreprise;
    if (r === 'CLIENT') return isClient;
    if (r === 'PARTENAIRE') return isPartenaire;
    if (r === 'DOUBLE_VALIDATION') {
      if (isEntreprise) return !step.valideParEntreprise;
      if (isClient || isPartenaire) return !step.valideParTiers;
    }
    return isEntreprise; // défaut
  }
  const defaultTab = isClient ? 'volet-client' : (isPartenaire ? 'volet-partenaire' : 'overview');

  const [project, setProject] = useState(initialProject || null);
  const [loading, setLoading] = useState(!initialProject);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState(defaultTab); // 'overview' | 'volet-client' | 'volet-{id}' | 'meetings' | 'documents' | 'history'

  // Modals state
  const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
  const [selectedStepForDecision, setSelectedStepForDecision] = useState(null);
  const [decisionAction, setDecisionAction] = useState('APPROUVER');
  const [decisionComment, setDecisionComment] = useState('');
  const [targetStepIdForRenvoi, setTargetStepIdForRenvoi] = useState('');
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);
  const [selectedSujetId, setSelectedSujetId] = useState(null);
  const [messageDraft, setMessageDraft] = useState('');
  const [isSujetModalOpen, setIsSujetModalOpen] = useState(false);
  const [newSujetNom, setNewSujetNom] = useState('');
  const [newSujetRole, setNewSujetRole] = useState('CLIENT');
  const [isSubmittingSujet, setIsSubmittingSujet] = useState(false);
  const [isUpdatingProjectStatus, setIsUpdatingProjectStatus] = useState(false);


  // Meetings state
  const [meetings, setMeetings] = useState([]);
  const [loadingMeetings, setLoadingMeetings] = useState(false);
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [newMeetingData, setNewMeetingData] = useState({
    titre: '',
    description: '',
    dateDebut: '',
    dateFin: '',
    lienVisio: '',
    type: 'CONFERENCE'
  });
  const [isSubmittingMeeting, setIsSubmittingMeeting] = useState(false);

  // Documents state
  const [documents, setDocuments] = useState([]);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [selectedDocFile, setSelectedDocFile] = useState(null);
  const [docVoletId, setDocVoletId] = useState('');
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);

  // History state
  const [historyList, setHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const effectiveProjectId = initialProject?.id || propProjectId;

  // Fetch full project data from backend
  const fetchProjectDetails = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoading(true);
      const res = await api.get(`/projects/${effectiveProjectId}`);
      if (res.data) {
        setProject(res.data);
      }
    } catch (err) {
      console.error('Erreur chargement détails du projet:', err);
      if (!initialProject) { setError(err.response?.data?.error || 'Impossible de charger les détails du projet.'); }
    } finally {
      setLoading(false);
    }
  }, [effectiveProjectId]);

  useEffect(() => {
    fetchProjectDetails();
  }, [fetchProjectDetails]);

  const fetchMeetings = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoadingMeetings(true);
      const res = await api.get(`/reunions/projet/${effectiveProjectId}`);
      setMeetings(res.data || []);
    } catch (err) {
      console.error('Erreur chargement réunions:', err);
    } finally {
      setLoadingMeetings(false);
    }
  }, [effectiveProjectId]);

  const fetchDocuments = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoadingDocuments(true);
      const res = await api.get(`/documents/projet/${effectiveProjectId}`);
      setDocuments(res.data || []);
    } catch (err) {
      console.error('Erreur chargement documents:', err);
    } finally {
      setLoadingDocuments(false);
    }
  }, [effectiveProjectId]);

  const fetchHistory = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoadingHistory(true);
      const res = await api.get(`/historique/projet/${effectiveProjectId}`);
      setHistoryList(res.data || []);
    } catch (err) {
      console.error('Erreur chargement historique:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [effectiveProjectId]);

  useEffect(() => {
    if (activeTab === 'meetings') fetchMeetings();
    if (activeTab === 'documents') fetchDocuments();
    if (activeTab === 'history') fetchHistory();
  }, [activeTab, fetchMeetings, fetchDocuments, fetchHistory]);

  const handleCreateMeeting = async (e) => {
    e.preventDefault();
    if (!newMeetingData.titre.trim() || !newMeetingData.dateDebut) return;
    try {
      setIsSubmittingMeeting(true);
      await api.post('/reunions', {
        projetId: Number(effectiveProjectId),
        titre: newMeetingData.titre.trim(),
        description: newMeetingData.description.trim(),
        dateDebut: newMeetingData.dateDebut,
        dateFin: newMeetingData.dateFin || null,
        lienVisio: newMeetingData.lienVisio.trim(),
        type: newMeetingData.type
      });
      setIsMeetingModalOpen(false);
      setNewMeetingData({
        titre: '',
        description: '',
        dateDebut: '',
        dateFin: '',
        lienVisio: '',
        type: 'CONFERENCE'
      });
      fetchMeetings();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la création de la réunion.');
    } finally {
      setIsSubmittingMeeting(false);
    }
  };

  const handleRespondMeeting = async (meetingId, reponse) => {
    try {
      await api.patch(`/reunions/${meetingId}/repondre`, { reponse });
      fetchMeetings();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la réponse.');
    }
  };

  const handleDeleteMeeting = async (meetingId) => {
    if (!window.confirm('Voulez-vous annuler cette réunion ?')) return;
    try {
      await api.delete(`/reunions/${meetingId}`);
      fetchMeetings();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de l’annulation.');
    }
  };

  const handleUploadDoc = async (e) => {
    e.preventDefault();
    if (!selectedDocFile) return;
    try {
      setIsUploadingDoc(true);
      const form = new FormData();
      form.append('file', selectedDocFile);
      form.append('projetId', effectiveProjectId);
      if (docVoletId) form.append('voletId', docVoletId);
      if (selectedSujetId) form.append('sujetId', selectedSujetId);
      await api.post('/documents/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setIsDocModalOpen(false);
      setSelectedDocFile(null);
      fetchDocuments();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors du dépôt du document.');
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleDownloadDoc = async (doc) => {
    try {
      const res = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', doc.nom);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert('Erreur lors du téléchargement.');
    }
  };

  const handleDeleteDoc = async (docId) => {
    if (!window.confirm('Voulez-vous supprimer ce document ?')) return;
    try {
      await api.delete(`/documents/${docId}`);
      fetchDocuments();
    } catch (err) {
      alert('Erreur lors de la suppression.');
    }
  };

  // Volets extraction
  const voletClient = useMemo(() => {
    if (!project?.volets) return null;
    return project.volets.find((v) => v.type === 'CLIENT') || project.volets[0] || null;
  }, [project]);

  const voletsPartenaire = useMemo(() => {
    if (!project?.volets) return [];
    return project.volets.filter((v) => v.type === 'PARTENAIRE');
  }, [project]);

  // Current active volet based on tab
  const activeVolet = useMemo(() => {
    if (activeTab === 'volet-client') return voletClient;
    if (activeTab === 'volet-partenaire') return voletsPartenaire[0] || null;
    if (activeTab.startsWith('volet-partenaire-')) {
      const pId = parseInt(activeTab.replace('volet-partenaire-', ''), 10);
      return voletsPartenaire.find((v) => v.id === pId) || voletsPartenaire[0] || null;
    }
    return isPartenaire ? (voletsPartenaire[0] || null) : voletClient;
  }, [activeTab, voletClient, voletsPartenaire, isPartenaire]);


  const handleOpenDecision = (step, action) => {
    setSelectedStepForDecision(step);
    setDecisionAction(action);
    setDecisionComment('');
    setTargetStepIdForRenvoi('');
    setIsDecisionModalOpen(true);
  };

  const handleSubmitDecision = async () => {
    if (!selectedStepForDecision) return;
    if ((decisionAction === 'ROUVRIR' || decisionAction === 'REFUSER') && !decisionComment.trim()) {
      alert('Un motif est obligatoire pour cette action.');
      return;
    }
    if (decisionAction === 'RENVOYER') {
      if (!targetStepIdForRenvoi) {
        alert('Veuillez sélectionner l’étape précédente cible.');
        return;
      }
      if (!decisionComment.trim()) {
        alert('Un motif de renvoi est obligatoire.');
        return;
      }
    }
    try {
      setIsSubmittingDecision(true);
      await api.patch(`/projects/steps/${selectedStepForDecision.id}/decision`, {
        action: decisionAction,
        commentaire: decisionComment.trim(),
        cibleStepId: targetStepIdForRenvoi ? Number(targetStepIdForRenvoi) : null
      });
      setIsDecisionModalOpen(false);
      setSelectedStepForDecision(null);
      await fetchProjectDetails();
    } catch (err) {
      console.error('Erreur action sujet:', err);
      alert(err.response?.data?.error || 'Erreur lors de l’action sur l’étape.');
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  const handleSendMessage = async (sujetIdArg) => {
    const sujetId = sujetIdArg || selectedSujetId;
    if (!sujetId || !messageDraft.trim()) return;
    try {
      await api.patch(`/projects/steps/${sujetId}/decision`, {
        action: 'MESSAGE',
        commentaire: messageDraft.trim()
      });
      setMessageDraft('');
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible d’envoyer le message.');
    }
  };

  const handleCreateSujet = async (e) => {
    e.preventDefault();
    if (!newSujetNom.trim() || !activeVolet) return;
    try {
      setIsSubmittingSujet(true);
      const created = await api.post(`/projects/${project.id}/volets/${activeVolet.id}/sujets`, {
        nom: newSujetNom.trim(),
        roleAutorise: newSujetRole
      });
      setIsSujetModalOpen(false);
      setNewSujetNom('');
      setSelectedSujetId(created.data?.id || null);
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible de créer l’étape.');
    } finally {
      setIsSubmittingSujet(false);
    }
  };

  const handleProjectStatusChange = async (statut) => {
    try {
      setIsUpdatingProjectStatus(true);
      const res = await api.patch(`/projects/${project.id}/status`, { statut });
      setProject(res.data);
      if (onProjectUpdated) onProjectUpdated(res.data);
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible de changer le statut du projet.');
    } finally {
      setIsUpdatingProjectStatus(false);
    }
  };


  const voletSteps = activeVolet?.etapes || [];
  const totalSteps = voletSteps.length;
  const approvedSujets = voletSteps.filter((s) => ['VALIDEE', 'APPROUVE'].includes((s.statut || '').toUpperCase())).length;
  const waitingSujets = voletSteps.filter((s) => (s.statut || '').toUpperCase() === 'EN_ATTENTE_VALIDATION').length;
  const selectedSujet = voletSteps.find((s) => s.id === selectedSujetId) || voletSteps[0] || null;
  const selectedFil = selectedSujet?.evenements || [];
  const selectedStatut = (selectedSujet?.statut || '').toUpperCase();
  const selectedIsApproved = selectedStatut === 'VALIDEE' || selectedStatut === 'APPROUVE';
  const selectedIsRefused = selectedStatut === 'REFUSEE' || selectedStatut === 'REFUSE';
  const selectedIsClosed = selectedIsApproved || selectedIsRefused;
  const projectStatut = (project?.statut || '').toUpperCase();
  const isProjectFrozen = ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(projectStatut);
  const isProjectPaused = projectStatut === 'EN_PAUSE';
  const isProjectLocked = isProjectFrozen || isProjectPaused;

  // Documents rattachés à ce volet / cette étape
  const documentsForCurrentStep = useMemo(() => {
    return documents.filter((d) => {
      if (selectedSujet && d.sujetId && String(d.sujetId) === String(selectedSujet.id)) return true;
      if (activeVolet && d.voletId && String(d.voletId) === String(activeVolet.id)) return true;
      return false;
    });
  }, [documents, selectedSujet, activeVolet]);

  // Étapes précédentes pour le renvoi
  const previousStepsForRenvoi = useMemo(() => {
    if (!selectedSujet) return [];
    return voletSteps.filter((s) => (s.ordre || 0) < (selectedSujet.ordre || 0));
  }, [voletSteps, selectedSujet]);

  const voletProgress = totalSteps > 0
    ? Math.round((approvedSujets / totalSteps) * 100)
    : 0;

  const isSelectedDouble = useMemo(() => {
    if (!selectedSujet) return false;
    const r = (selectedSujet.roleAutorise || '').toUpperCase();
    const v = (selectedSujet.validateur || '').toUpperCase();
    return r.includes('DOUBLE') || v.includes('DOUBLE');
  }, [selectedSujet]);

  const canUserValidateSelectedStep = useMemo(() => {
    if (!selectedSujet || selectedIsClosed || isProjectLocked) return false;
    const r = (selectedSujet.roleAutorise || '').toUpperCase();
    const v = (selectedSujet.validateur || '').toUpperCase();
    const isDouble = r.includes('DOUBLE') || v.includes('DOUBLE');

    if (isDouble) {
      if (isEntreprise) return !Boolean(selectedSujet.valideParEntreprise);
      if (isClient && activeVolet?.type === 'CLIENT') return !Boolean(selectedSujet.valideParTiers);
      if (isPartenaire && activeVolet?.type === 'PARTENAIRE') return !Boolean(selectedSujet.valideParTiers);
      return false;
    }

    if (isEntreprise) return true;
    if (isClient && activeVolet?.type === 'CLIENT') {
      return r.includes('CLIENT') || v.includes('CLIENT');
    }
    if (isPartenaire && activeVolet?.type === 'PARTENAIRE') {
      return r.includes('PARTENAIRE') || v.includes('PARTENAIRE');
    }
    return false;
  }, [selectedSujet, selectedIsClosed, isProjectLocked, isEntreprise, isClient, isPartenaire, activeVolet]);

  if (loading && !project) {
    return (
      <div className="prj-detail-page">
        <div style={{ textAlign: 'center', padding: '80px 20px', color: '#64748b' }}>
          <div style={{ fontSize: '18px', fontWeight: 600 }}>Chargement du projet...</div>
        </div>
      </div>
    );
  }

  if ((error && !project) || (!loading && !project)) {
    return (
      <div className="prj-detail-page">
        <button type="button" className="prj-detail-back-btn" onClick={onBack}>
          <Icon name="arrow" size={14} style={{ transform: 'rotate(180deg)' }} />
          <span>Retour aux projets</span>
        </button>
        <div style={{ textAlign: 'center', padding: '60px 20px', color: '#dc2626' }}>
          <h3>{error || 'Projet introuvable.'}</h3>
        </div>
      </div>
    );
  }

  const initialLetter = (project.nom?.[0] || 'P').toUpperCase();
  const clientName = project.clientNom || project.clientEntreprise || 'Client CBE';
  const managerName = project.managerNom || 'Sarah Amrani';

  return (
    <div className="prj-detail-page">
      {/* ── Breadcrumb ──────────────────────────────────────────── */}
      <div className="prj-detail-breadcrumb">
        <button type="button" className="prj-detail-back-btn" onClick={onBack}>
          Entreprise
        </button>
        <span className="crumb-sep">›</span>
        <span className="crumb-current">Détail du projet</span>
      </div>

      {/* ── Project Header Card ────────────────────────────────── */}
      <div className="prj-detail-header-card">
        <div className="prj-detail-header-left">
          <div className="prj-detail-avatar">{initialLetter}</div>
          <div>
            <div className="prj-detail-code-row">
              <span>{project.code || `PRJ-0${project.id}`}</span>
              <span style={{ color: '#cbd5e1' }}>·</span>
              <span className="prj-status-badge-header">{projectStatusLabel(project.statut)}</span>
              {isEntreprise && (
                <select
                  className="prj-status-select"
                  value={['EN_PAUSE', 'ARCHIVE'].includes((project.statut || '').toUpperCase()) ? project.statut.toUpperCase() : 'ACTIF'}
                  disabled={isUpdatingProjectStatus}
                  onChange={(e) => handleProjectStatusChange(e.target.value)}
                >
                  <option value="ACTIF">Actif</option>
                  <option value="EN_PAUSE">En pause</option>
                  <option value="ARCHIVE">Archivé</option>
                </select>
              )}
            </div>
            <h1 className="prj-detail-title">{project.nom}</h1>
            <p className="prj-detail-subtitle">
              {clientName} · Piloté par {managerName}
            </p>
          </div>
        </div>

        <div className="prj-detail-header-actions">

          <button
            type="button"
            className="prj-btn-primary-action"
            onClick={() => {
              setActiveTab('meetings');
              setIsMeetingModalOpen(true);
            }}
          >
            <Icon name="calendar" size={15} />
            <span>Planifier une réunion</span>
          </button>
        </div>
      </div>

      {/* ── Navigation Tabs ────────────────────────────────────── */}
      <nav className="prj-detail-nav-tabs">
        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          Vue d'ensemble
        </button>

        {/* Volet Client - Masqué aux partenaires pour respecter le cloisonnement (RG-06) */}
        {currentUser?.role !== 'PARTENAIRE' && (
          <button
            type="button"
            className={`prj-detail-tab-btn ${activeTab === 'volet-client' ? 'active' : ''}`}
            onClick={() => setActiveTab('volet-client')}
          >
            {isClient ? 'Mon Volet' : 'Volet client'} {activeTab === 'volet-client' && '(actif)'}
          </button>
        )}

        {/* Volet Partenaire - Écrit explicitement "Volet Partenaire" ou "Votre Volet Partenaire" */}
        {voletsPartenaire.length > 0 ? (
          voletsPartenaire.map((vp) => (
            <button
              key={vp.id}
              type="button"
              className={`prj-detail-tab-btn ${activeTab === `volet-partenaire-${vp.id}` ? 'active' : ''}`}
              onClick={() => setActiveTab(`volet-partenaire-${vp.id}`)}
            >
              {currentUser?.role === 'PARTENAIRE' ? 'Votre Volet Partenaire' : 'Volet Partenaire'}
            </button>
          ))
        ) : (
          currentUser?.role !== 'CLIENT' && (
            <button
              type="button"
              className={`prj-detail-tab-btn ${activeTab === 'volet-partenaire' ? 'active' : ''}`}
              onClick={() => setActiveTab('volet-partenaire')}
            >
              Volet Partenaire
            </button>
          )
        )}

        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'meetings' ? 'active' : ''}`}
          onClick={() => setActiveTab('meetings')}
        >
          Réunions
        </button>

        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'documents' ? 'active' : ''}`}
          onClick={() => setActiveTab('documents')}
        >
          Documents
        </button>

        {canSeeProjectHistory && (
          <button
            type="button"
            className={`prj-detail-tab-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            Historique
          </button>
        )}
      </nav>

      {/* ── Tab: VOLET CLIENT & VOLET PARTENAIRE ───────────────── */}
      {(activeTab === 'volet-client' || activeTab.startsWith('volet-partenaire')) && activeVolet && (
        <>
          {/* Volet Hero Card */}
          <div className={`prj-volet-hero-card ${activeVolet.type === 'PARTENAIRE' ? 'partner-volet' : ''}`}>
            <div className="prj-volet-hero-left">
              <div className={`prj-volet-hero-icon ${activeVolet.type === 'PARTENAIRE' ? 'partner-icon' : ''}`}>
                <Icon name={activeVolet.type === 'CLIENT' ? 'building' : 'partner'} size={22} />
              </div>
              <div>
                <div className="prj-volet-hero-tag">
                  {activeVolet.type === 'CLIENT'
                    ? (isClient ? 'MON VOLET' : 'VOLET CLIENT')
                    : 'VOLET PARTENAIRE · ACCÈS ISOLÉ'}
                </div>
                <h2 className="prj-volet-hero-title">
                  {activeVolet.type === 'CLIENT'
                    ? clientName
                    : (activeVolet.partenaireNom || 'Volet Partenaire')}
                </h2>
                <p className="prj-volet-hero-desc">
                  {activeVolet.type === 'CLIENT'
                    ? (project.description || 'Suivi des démarches administratives, autorisations et conformité locale')
                    : (activeVolet.description || `Espace visible uniquement par ce partenaire et l'équipe entreprise.`)}
                </p>
              </div>
            </div>

            <div className="prj-volet-hero-right">
              <div className="prj-volet-progression-box">
                <div className="prj-volet-progression-percent">{voletProgress}%</div>
                <div className="prj-volet-progression-label">Étapes validées</div>
                <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
                  {approvedSujets}/{totalSteps} étapes validées
                </div>
              </div>


            </div>
          </div>

          {/* 3 KPI Cards */}
          <div className="prj-volet-stats-grid">
            <div className="prj-volet-kpi-card">
              <div className="prj-volet-kpi-icon">
                <Icon name="checkCircle" size={18} />
              </div>
              <div>
                <div className="prj-volet-kpi-value">
                  {approvedSujets} / {totalSteps || 0}
                </div>
                <div className="prj-volet-kpi-label">Étapes validées</div>
              </div>
            </div>

            <div className="prj-volet-kpi-card">
              <div className="prj-volet-kpi-icon">
                <Icon name="folder" size={18} />
              </div>
              <div>
                <div className="prj-volet-kpi-value">
                  {waitingSujets} / {totalSteps || 0}
                </div>
                <div className="prj-volet-kpi-label">Étapes à valider</div>
              </div>
            </div>

            <div className="prj-volet-kpi-card">
              <div className="prj-volet-kpi-icon">
                <Icon name="file" size={18} />
              </div>
              <div>
                <div className="prj-volet-kpi-value">{activeVolet.documentCount || 0}</div>
                <div className="prj-volet-kpi-label">Documents rattachés</div>
              </div>
            </div>
          </div>

          <div className="prj-volet-content-grid prj-sujets-layout">
            {/* 1. Frise chronologique (Timeline professionnelle immuable) */}
            <div className="prj-detail-box prj-timeline-column">
              <div className="prj-detail-box-header">
                <div>
                  <h3 className="prj-detail-box-title">{isClient ? "Aides & étapes de Mon Volet" : "Chronologie des étapes"}</h3>
                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                    Traçabilité séquentielle et journal d'audit immuable
                  </div>
                </div>
                {isEntreprise && !isProjectLocked && (
                  <button
                    type="button"
                    className="prj-btn-text-action"
                    onClick={() => {
                      setNewSujetRole(activeVolet.type === 'PARTENAIRE' ? 'PARTENAIRE' : 'CLIENT');
                      setIsSujetModalOpen(true);
                    }}
                  >
                    <Icon name="plus" size={13} />
                    <span>Nouvelle étape</span>
                  </button>
                )}
              </div>

              <div className="prj-timeline-list">
                {voletSteps.length > 0 ? (
                  voletSteps.map((step, idx) => {
                    const meta = sujetStatusMeta(step.statut);
                    const isActive = (selectedSujet?.id || selectedSujetId) === step.id;
                    const dateDecision = step.decisionAt ? formatFilDate(step.decisionAt) : null;
                    const decisionAuteur = step.decisionParNom || '';
                    const isReopened = (step.nom || '').includes('[Réouverture');

                    return (
                      <button
                        type="button"
                        key={step.id}
                        className={`prj-timeline-item ${isActive ? 'active' : ''} ${meta.cls}`}
                        onClick={() => setSelectedSujetId(step.id)}
                      >
                        <div className="prj-timeline-axis">
                          <div className={`prj-timeline-node-circle ${meta.cls}`}>
                            <Icon name={meta.iconName} size={14} />
                          </div>
                          {idx < voletSteps.length - 1 && <div className="prj-timeline-line" />}
                        </div>
                        <div className="prj-timeline-content">
                          <div className="prj-timeline-header-row">
                            <span className="prj-timeline-step-ordinal">
                              Étape {step.ordre || idx + 1}
                            </span>
                            <span className={`prj-sujet-status ${meta.cls}`}>
                              <Icon name={meta.iconName} size={11} />
                              <span>{meta.label}</span>
                            </span>
                          </div>
                          <div className="prj-timeline-step-name">
                            {step.nom}
                          </div>
                          <div className="prj-timeline-step-meta">
                            {step.statut === 'VALIDEE' && dateDecision && (
                              <span>Validé le {dateDecision} {decisionAuteur && `· ${decisionAuteur}`}</span>
                            )}
                            {step.statut === 'REFUSEE' && (
                              <span className="text-danger">
                                Refusé {dateDecision ? `le ${dateDecision}` : ''} {decisionAuteur && `· ${decisionAuteur}`}
                              </span>
                            )}
                            {(step.statut === 'EN_COURS' || step.statut === 'EN_REVISION') && (
                              <span className="text-warning">
                                {isReopened ? 'Occurrence active suite au renvoi' : 'En cours d’évaluation'}
                              </span>
                            )}
                            {step.statut === 'EN_ATTENTE_VALIDATION' && (
                              <span>En attente de validation ({step.validateur || step.roleAutorise})</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="prj-empty-list">Aucune étape définie sur ce volet.</div>
                )}
              </div>
            </div>

            {/* 2. Composant de "Formulaire d'État" automatisé */}
            <div className="prj-detail-box prj-state-form-box">
              <div className="prj-detail-box-header">
                <div>
                  <h3 className="prj-detail-box-title">
                    {selectedSujet ? selectedSujet.nom : 'Formulaire d’état'}
                  </h3>
                  {selectedSujet && (
                    <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '2px' }}>
                      Validateur habilité : <strong>{selectedSujet.validateur || selectedSujet.roleAutorise || 'Entreprise'}</strong>
                    </div>
                  )}
                </div>
                {selectedSujet && (
                  <span className={`prj-sujet-status ${sujetStatusMeta(selectedSujet.statut).cls}`}>
                    <Icon name={sujetStatusMeta(selectedSujet.statut).iconName} size={12} />
                    <span>{sujetStatusMeta(selectedSujet.statut).label}</span>
                  </span>
                )}
              </div>

              {selectedSujet ? (
                <div className="prj-state-form-content">
                  {/* CAS 1 : Étape VALIDÉE -> Récapitulatif figé en lecture seule */}
                  {selectedIsApproved && (
                    <div className="prj-state-card prj-state-approved">
                      <div className="prj-state-banner">
                        <div className="prj-state-icon-badge approved">
                          <Icon name="checkCircle" size={20} />
                        </div>
                        <div>
                          <h4 className="prj-state-card-title approved">Étape validée et scellée</h4>
                          <p className="prj-state-card-desc">
                            Cette étape a été formellement approuvée. Les accords et livrables sont verrouillés.
                          </p>
                        </div>
                      </div>

                      <div className="prj-readonly-details-grid">
                        <div className="prj-readonly-item">
                          <label>Signé / Validé par</label>
                          <div className="prj-readonly-val">{selectedSujet.decisionParNom || 'Utilisateur CBE'}</div>
                        </div>
                        <div className="prj-readonly-item">
                          <label>Date de validation</label>
                          <div className="prj-readonly-val">{selectedSujet.decisionAt ? formatFilDate(selectedSujet.decisionAt) : 'Non renseignée'}</div>
                        </div>
                        {selectedSujet.decisionCommentaire && (
                          <div className="prj-readonly-item" style={{ gridColumn: 'span 2' }}>
                            <label>Remarques de validation</label>
                            <div className="prj-readonly-val prj-quote-box">{selectedSujet.decisionCommentaire}</div>
                          </div>
                        )}
                      </div>

                      {/* Documents liés (RG-05) */}
                      <div className="prj-linked-documents-section">
                        <div className="prj-linked-docs-header">
                          <Icon name="file" size={14} />
                          <h5>Documents associés à l’étape</h5>
                        </div>
                        {documentsForCurrentStep.length > 0 ? (
                          <div className="prj-linked-docs-list">
                            {documentsForCurrentStep.map((doc) => (
                              <div key={doc.id} className="prj-linked-doc-item">
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                  <Icon name="file" size={14} />
                                  <strong>{doc.nom}</strong>
                                </span>
                                <button
                                  type="button"
                                  className="prj-btn-outline"
                                  style={{ padding: '4px 10px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                  onClick={() => handleDownloadDoc(doc)}
                                >
                                  <Icon name="download" size={12} />
                                  <span>Télécharger</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div style={{ fontSize: '12px', color: '#94a3b8', fontStyle: 'italic', padding: '6px 0' }}>
                            Aucun document rattaché spécifiquement à cette étape.
                          </div>
                        )}
                      </div>

                      {/* Option de réouverture exceptionnelle */}
                      {(isEntreprise || (isClient && (selectedSujet.roleAutorise || '').toUpperCase() === 'CLIENT')) && !isProjectLocked && (
                        <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #e2e8f0', textAlign: 'right' }}>
                          <button
                            type="button"
                            className="prj-btn-outline"
                            style={{ fontSize: '12px', color: '#d97706', borderColor: '#fde68a', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                            onClick={() => handleOpenDecision(selectedSujet, 'ROUVRIR')}
                          >
                            <Icon name="refresh" size={13} />
                            <span>Demander une réouverture exceptionnelle</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* CAS 2 : Étape REFUSÉE -> Motif du refus et fige la ligne */}
                  {selectedIsRefused && (
                    <div className="prj-state-card prj-state-refused">
                      <div className="prj-state-banner">
                        <div className="prj-state-icon-badge refused">
                          <Icon name="xCircle" size={20} />
                        </div>
                        <div>
                          <h4 className="prj-state-card-title refused">Étape refusée / renvoyée</h4>
                          <p className="prj-state-card-desc">
                            Cette étape a été rejetée ou renvoyée à une phase antérieure. La décision est scellée dans l'audit.
                          </p>
                        </div>
                      </div>

                      <div className="prj-readonly-details-grid">
                        <div className="prj-readonly-item">
                          <label>Refusé par</label>
                          <div className="prj-readonly-val">{selectedSujet.decisionParNom || 'Client'}</div>
                        </div>
                        <div className="prj-readonly-item">
                          <label>Date d’enregistrement</label>
                          <div className="prj-readonly-val">{selectedSujet.decisionAt ? formatFilDate(selectedSujet.decisionAt) : 'Non renseignée'}</div>
                        </div>
                        <div className="prj-readonly-item" style={{ gridColumn: 'span 2' }}>
                          <label>Motif formel du refus / renvoi</label>
                          <div className="prj-readonly-val prj-motif-box">
                            {selectedSujet.decisionCommentaire || selectedSujet.conditionsPassage || 'Aucun motif renseigné.'}
                          </div>
                        </div>
                      </div>

                      <div className="prj-state-info-note">
                        <Icon name="clock" size={14} />
                        <span>Une nouvelle occurrence de travail a été générée dans la chronologie pour intégrer les corrections requises.</span>
                      </div>
                    </div>
                  )}

                  {/* CAS 3 : Étape EN COURS / EN RÉVISION -> Gros boutons professionnels */}
                  {!selectedIsClosed && (
                    <div className="prj-state-card prj-state-in-progress">
                      <div className="prj-state-banner">
                        <div className="prj-state-icon-badge in-progress">
                          <Icon name="alertCircle" size={20} />
                        </div>
                        <div>
                          <h4 className="prj-state-card-title in-progress">Étape en cours d’évaluation</h4>
                          <p className="prj-state-card-desc">
                            Veuillez statuer sur les livrables de cette étape pour valider le jalon ou renvoyer en révision.
                          </p>
                        </div>
                      </div>

                      {/* Motif de réouverture précédente s'il y a lieu */}
                      {selectedSujet.conditionsPassage && (
                        <div className="prj-state-context-box">
                          <div className="prj-state-context-header">
                            <Icon name="file" size={13} />
                            <strong>Contexte et motif de réouverture</strong>
                          </div>
                          <span>{selectedSujet.conditionsPassage}</span>
                        </div>
                      )}

                      {/* Encart Double Validation : État des 2 signatures */}
                      {isSelectedDouble && (
                        <div style={{
                          margin: '16px 0',
                          padding: '16px',
                          background: '#f8fafc',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px'
                        }}>
                          <div style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#1c2d42', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Icon name="checkCircle" size={16} />
                            <span>Double validation requise pour valider ce jalon</span>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                            {/* Signature Entreprise */}
                            <div style={{
                              padding: '12px',
                              borderRadius: '6px',
                              background: selectedSujet.valideParEntreprise ? '#ebfbee' : '#fff8ea',
                              border: `1px solid ${selectedSujet.valideParEntreprise ? '#107e3e' : '#b25900'}`
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                <span style={{ fontSize: '12px', fontWeight: 600, color: '#1c2d42' }}>Entreprise CBE</span>
                                <span style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  color: selectedSujet.valideParEntreprise ? '#107e3e' : '#b25900'
                                }}>
                                  {selectedSujet.valideParEntreprise ? 'Validé' : 'En attente'}
                                </span>
                              </div>
                              <div style={{ fontSize: '11px', color: '#64748b' }}>
                                {selectedSujet.valideParEntreprise
                                  ? `Signé par ${selectedSujet.entrepriseValidateurNom || 'Entreprise'}${selectedSujet.entrepriseValideAt ? ' le ' + formatFilDate(selectedSujet.entrepriseValideAt) : ''}`
                                  : 'En attente de la signature Entreprise'}
                              </div>
                            </div>

                            {/* Signature Tiers (Client ou Partenaire) */}
                            <div style={{
                              padding: '12px',
                              borderRadius: '6px',
                              background: selectedSujet.valideParTiers ? '#ebfbee' : '#fff8ea',
                              border: `1px solid ${selectedSujet.valideParTiers ? '#107e3e' : '#b25900'}`
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                <span style={{ fontSize: '12px', fontWeight: 600, color: '#1c2d42' }}>
                                  {activeVolet?.type === 'PARTENAIRE' ? 'Partenaire' : 'Client'}
                                </span>
                                <span style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  color: selectedSujet.valideParTiers ? '#107e3e' : '#b25900'
                                }}>
                                  {selectedSujet.valideParTiers ? 'Validé' : 'En attente'}
                                </span>
                              </div>
                              <div style={{ fontSize: '11px', color: '#64748b' }}>
                                {selectedSujet.valideParTiers
                                  ? `Signé par ${selectedSujet.tiersValidateurNom || (activeVolet?.type === 'PARTENAIRE' ? 'Partenaire' : 'Client')}${selectedSujet.tiersValideAt ? ' le ' + formatFilDate(selectedSujet.tiersValideAt) : ''}`
                                  : `En attente de la signature du ${activeVolet?.type === 'PARTENAIRE' ? 'Partenaire' : 'Client'}`}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Les boutons d'action professionnels ou message de statut */}
                      {isProjectLocked ? (
                        <div style={{ marginTop: '16px', padding: '14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', textAlign: 'center', fontSize: '13px', color: '#64748b' }}>
                          Les validations et renvois d'étape sont verrouillés (projet {isProjectPaused ? 'en pause' : 'archivé'}).
                        </div>
                      ) : canUserValidateSelectedStep ? (
                        <div className="prj-dual-action-buttons-container">
                          <button
                            type="button"
                            className="prj-big-btn-validate"
                            onClick={() => handleOpenDecision(selectedSujet, 'APPROUVER')}
                          >
                            <div className="prj-big-btn-icon-wrap validate">
                              <Icon name="checkCircle" size={20} />
                            </div>
                            <div className="prj-big-btn-text">
                              <strong>
                                {isSelectedDouble
                                  ? (isEntreprise ? 'Valider la composante Entreprise' : (isClient ? 'Valider en tant que Client' : 'Valider en tant que Partenaire'))
                                  : 'Valider et clore l’étape'}
                              </strong>
                              <span>
                                {isSelectedDouble
                                  ? 'Apposer votre signature requise pour ce jalon'
                                  : 'Approuver formellement et débloquer l’étape suivante'}
                              </span>
                            </div>
                          </button>

                          <button
                            type="button"
                            className="prj-big-btn-return"
                            onClick={() => handleOpenDecision(selectedSujet, 'RENVOYER')}
                          >
                            <div className="prj-big-btn-icon-wrap return">
                              <Icon name="cornerUpLeft" size={20} />
                            </div>
                            <div className="prj-big-btn-text">
                              <strong>Renvoyer à une étape antérieure</strong>
                              <span>Refuser l’étape actuelle et ouvrir une réouverture ciblée</span>
                            </div>
                          </button>
                        </div>
                      ) : (
                        <div style={{
                          marginTop: '16px',
                          padding: '14px 16px',
                          background: '#f0f7ff',
                          border: '1px solid #bfdbfe',
                          borderRadius: '8px',
                          fontSize: '13px',
                          color: '#0854a0',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px'
                        }}>
                          <Icon name="alertCircle" size={20} />
                          <div>
                            {isSelectedDouble ? (
                              (isEntreprise && selectedSujet.valideParEntreprise) ||
                                ((isClient || isPartenaire) && selectedSujet.valideParTiers) ? (
                                <span>
                                  <strong>Votre validation est enregistrée.</strong> Cette étape attend la validation de l'autre partie pour être définitivement clôturée.
                                </span>
                              ) : (
                                <span>
                                  Cette étape en double validation attend la signature des parties habilitées.
                                </span>
                              )
                            ) : (
                              <span>
                                Cette étape est en attente d'approbation par : <strong>{
                                  (selectedSujet.validateur || selectedSujet.roleAutorise || 'Entreprise')
                                }</strong>. Vous serez notifié dès la prise de décision.
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Zone de discussion / commentaires préparatoires */}
                      <div className="prj-step-comments-section" style={{ marginTop: '24px' }}>
                        <div className="prj-step-comments-header">
                          <Icon name="message" size={14} />
                          <h5>Notes & échanges préparatoires</h5>
                        </div>
                        <div className="prj-fil" style={{ maxHeight: '200px' }}>
                          {selectedFil.length > 0 ? (
                            selectedFil.map((ev) => (
                              <div key={ev.id} className={`prj-fil-item ${ev.type === 'MESSAGE' ? 'msg' : 'action'}`}>
                                <div className="prj-fil-meta">
                                  <strong>{ev.auteurNom || 'Utilisateur'}</strong>
                                  <span>{ev.auteurRole === 'CLIENT' ? 'Client' : ev.auteurRole === 'PARTENAIRE' ? 'Partenaire' : 'Entreprise'}</span>
                                  <span>{formatFilDate(ev.createdAt)}</span>
                                </div>
                                <div className="prj-fil-body">{ev.contenu}</div>
                              </div>
                            ))
                          ) : (
                            <div className="prj-empty-list" style={{ padding: '16px' }}>Aucune note enregistrée pour le moment.</div>
                          )}
                        </div>

                        <div className="prj-fil-composer" style={{ marginTop: '10px' }}>
                          <textarea
                            rows={2}
                            placeholder="Ajouter une note ou consigner un point d'attention…"
                            value={messageDraft}
                            onChange={(e) => {
                              setSelectedSujetId(selectedSujet.id);
                              setMessageDraft(e.target.value);
                            }}
                          />
                          <button
                            type="button"
                            className="prj-btn-primary-action"
                            style={{ alignSelf: 'flex-end', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                            onClick={() => handleSendMessage(selectedSujet.id)}
                          >
                            <Icon name="send" size={13} />
                            <span>Enregistrer la note</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="prj-empty-list">Sélectionnez une étape dans la chronologie de gauche.</div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ── Tab: OVERVIEW (Vue d'ensemble) ─────────────────────── */}
      {activeTab === 'overview' && (() => {
        // Compute global progress across all volets
        const allSteps = (project.volets || []).flatMap(v => v.etapes || []);
        const validatedSteps = allSteps.filter(s => ['VALIDEE', 'APPROUVE'].includes((s.statut || '').toUpperCase())).length;
        const globalProgress = allSteps.length > 0
          ? Math.round((validatedSteps / allSteps.length) * 100)
          : (project.avancement || 0);

        const clientVoletForOverview = (project.volets || []).find(v => v.type === 'CLIENT') || (project.volets || [])[0];
        const clientSteps = clientVoletForOverview?.etapes || [];
        const nextStep = clientSteps.find(s => (s.statut || '').toUpperCase() === 'EN_ATTENTE_VALIDATION')
          || clientSteps.find(s => (s.statut || '').toUpperCase() === 'EN_REVISION')
          || clientSteps.find(s => (s.statut || '').toUpperCase() === 'EN_COURS');
        const nextDeadlineDate = project.dateEcheance;

        // Format date helper
        const fmtDate = (dateStr) => {
          if (!dateStr) return null;
          const d = new Date(dateStr);
          if (isNaN(d.getTime())) return dateStr;
          return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
        };
        const fmtDayMonth = (dateStr) => {
          if (!dateStr) return { day: '--', month: '---' };
          const d = new Date(dateStr);
          if (isNaN(d.getTime())) return { day: '--', month: '---' };
          return {
            day: d.getDate(),
            month: d.toLocaleDateString('fr-FR', { month: 'short' }).toUpperCase()
          };
        };
        const { day: dDay, month: dMonth } = fmtDayMonth(nextDeadlineDate);

        // Volet progress per volet
        const getVoletProgress = (v) => {
          const steps = v.etapes || [];
          if (!steps.length) return 0;
          return Math.round((steps.filter(s => s.statut === 'VALIDEE').length / steps.length) * 100);
        };

        // Circumference for SVG circle
        const radius = 54;
        const circumference = 2 * Math.PI * radius;
        const strokeDashoffset = circumference - (globalProgress / 100) * circumference;

        return (
          <div className="ov-wrapper">
            {/* ── Row 1: 3 columns ── */}
            <div className="ov-top-row">

              {/* Card 1: Circular Progress */}
              <div className="ov-card ov-card-progress">
                <svg className="ov-progress-svg" viewBox="0 0 130 130">
                  <circle
                    cx="65" cy="65" r={radius}
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="10"
                  />
                  <circle
                    cx="65" cy="65" r={radius}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    transform="rotate(-90 65 65)"
                    style={{ transition: 'stroke-dashoffset 0.8s ease' }}
                  />
                </svg>
                <div className="ov-progress-center">
                  <div className="ov-progress-pct">{globalProgress}%</div>
                  <div className="ov-progress-lbl">Avancement global</div>
                </div>
              </div>

              {/* Card 2: Project info table */}
              <div className="ov-card">
                <div className="ov-card-title">Informations</div>
                <table className="ov-info-table">
                  <tbody>
                    <tr>
                      <td className="ov-info-label">Client</td>
                      <td className="ov-info-value">{clientName}</td>
                    </tr>
                    <tr>
                      <td className="ov-info-label">Manager</td>
                      <td className="ov-info-value">{managerName}</td>
                    </tr>
                    <tr>
                      <td className="ov-info-label">Début</td>
                      <td className="ov-info-value">{fmtDate(project.dateDebut) || 'Non renseigné'}</td>
                    </tr>
                    <tr>
                      <td className="ov-info-label">Échéance</td>
                      <td className="ov-info-value">{fmtDate(project.dateEcheance) || 'Non renseignée'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Card 3: Active volets */}
              <div className="ov-card">
                <div className="ov-card-title">Volets actifs</div>
                <div className="ov-volets-list">
                  {(project.volets || []).map((v) => {
                    const vPct = getVoletProgress(v);
                    const isClient = v.type === 'CLIENT';
                    const voletName = isClient ? clientName : (v.partenaireNom || 'Partenaire');
                    return (
                      <div
                        key={v.id}
                        className="ov-volet-row"
                        onClick={() => setActiveTab(isClient ? 'volet-client' : `volet-partenaire-${v.id}`)}
                        style={{ cursor: 'pointer' }}
                      >
                        <div className="ov-volet-row-left">
                          <div className={`ov-volet-icon ${isClient ? 'client' : 'partner'}`}>
                            <Icon name={isClient ? 'building' : 'partner'} size={16} />
                          </div>
                          <div>
                            <div className={`ov-volet-name ${isClient ? 'client' : 'partner'}`}>
                              {currentUser?.role === 'CLIENT' ? 'Mon Volet' : (isClient ? 'Volet client' : 'Volet partenaire')}
                            </div>
                            <div className="ov-volet-sub">{voletName} · {vPct}%</div>
                          </div>
                        </div>
                        <div className="ov-volet-row-right">
                          <span className="ov-status-pill encours">● {vPct}% validées</span>
                          <span className="ov-chevron">›</span>
                        </div>
                      </div>
                    );
                  })}
                  {(!project.volets || project.volets.length === 0) && (
                    <div className="ov-empty-msg">Aucun volet configuré.</div>
                  )}
                </div>
              </div>
            </div>

            {/* ── Row 2: Workflow + Next deadline ── */}
            <div className="ov-bottom-row">

              <div className="ov-card ov-card-workflow">
                <div className="ov-card-title">Étapes du volet client</div>
                {clientSteps.length > 0 ? (
                  <div className="ov-sujets-preview">
                    {clientSteps.map((step) => {
                      const meta = sujetStatusMeta(step.statut);
                      return (
                        <div key={step.id} className="ov-sujet-row">
                          <span className="ov-sujet-name">{step.nom}</span>
                          <span className={`prj-sujet-status ${meta.cls}`}>{meta.label}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="ov-empty-msg">Aucune étape définie.</div>
                )}
              </div>

              {/* Next deadline */}
              <div className="ov-card ov-card-deadline">
                <div className="ov-card-title">Prochaine échéance</div>
                {nextDeadlineDate ? (
                  <div className="ov-deadline-content">
                    <div className="ov-deadline-date">
                      <div className="ov-deadline-day">{dDay}</div>
                      <div className="ov-deadline-month">{dMonth}</div>
                    </div>
                    <div className="ov-deadline-info">
                      <div className="ov-deadline-title">
                        {nextStep ? nextStep.nom : 'Échéance du projet'}
                      </div>
                      <div className="ov-deadline-sub">
                        {clientName} · {clientVoletForOverview?.type === 'CLIENT' ? (isClient ? 'Mon Volet' : 'Volet client') : 'Volet partenaire'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="ov-empty-msg">Aucune échéance renseignée.</div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Tab: MEETINGS (Réunions) ───────────────────────────── */}
      {activeTab === 'meetings' && (
        <div className="prj-detail-box">
          <div className="prj-detail-box-header">
            <h3 className="prj-detail-box-title">Réunions de coordination du projet</h3>
            <button
              type="button"
              className="prj-btn-primary-action"
              onClick={() => setIsMeetingModalOpen(true)}
            >
              <Icon name="plus" size={14} />
              <span>Planifier une réunion</span>
            </button>
          </div>
          {loadingMeetings ? (
            <div className="prj-empty-list">Chargement des réunions...</div>
          ) : meetings.length > 0 ? (
            <div className="prj-tasks-list">
              {meetings.map((m) => {
                const d = m.dateDebut ? new Date(m.dateDebut) : null;
                const formattedDate = d ? d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'N/D';
                return (
                  <div key={m.id} className="prj-task-row" style={{ alignItems: 'center' }}>
                    <div className="prj-task-left">
                      <div className="prj-task-info">
                        <span className="prj-task-title" style={{ fontSize: '15px' }}>{m.titre}</span>
                        <span className="prj-task-due">
                          {formattedDate} · {m.type === 'PRESENTIELLE' ? 'Présentielle' : 'Conférence Visio'} · Par {m.auteurNom || 'Manager'}
                        </span>
                        {m.description && (
                          <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '3px' }}>
                            {m.description}
                          </div>
                        )}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {m.lienVisio && (
                        <a
                          href={m.lienVisio}
                          target="_blank"
                          rel="noreferrer"
                          className="prj-btn-outline"
                          style={{ textDecoration: 'none', fontSize: '12px', padding: '4px 10px' }}
                        >
                          Visio
                        </a>
                      )}
                      <button
                        type="button"
                        className="prj-btn-outline"
                        style={{ fontSize: '12px', padding: '4px 10px', color: '#059669', borderColor: '#a7f3d0' }}
                        onClick={() => handleRespondMeeting(m.id, 'ACCEPTE')}
                      >
                        Accepter
                      </button>
                      <button
                        type="button"
                        className="prj-btn-outline"
                        style={{ fontSize: '12px', padding: '4px 10px', color: '#dc2626', borderColor: '#fecaca' }}
                        onClick={() => handleRespondMeeting(m.id, 'REFUSE')}
                      >
                        Refuser
                      </button>
                      <span className={`prj-task-status-pill ${m.statut === 'ANNULEE' ? 'afaire' : 'cloture'}`}>
                        {m.statut}
                      </span>
                      {m.statut !== 'ANNULEE' && (
                        <button
                          type="button"
                          className="prj-btn-outline"
                          style={{ fontSize: '12px', padding: '4px 8px' }}
                          onClick={() => handleDeleteMeeting(m.id)}
                          title="Annuler la réunion"
                        ><Icon name="close" size={13} /></button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="prj-empty-list">
              Aucune réunion programmée pour ce projet. Cliquez sur <strong>+ Planifier une réunion</strong> pour en fixer une.
            </div>
          )}
        </div>
      )}

      {/* ── Tab: DOCUMENTS ─────────────────────────────────────── */}
      {activeTab === 'documents' && (
        <div className="prj-detail-box">
          <div className="prj-detail-box-header">
            <h3 className="prj-detail-box-title">Documents et livrables du projet</h3>
            <button
              type="button"
              className="prj-btn-primary-action"
              onClick={() => setIsDocModalOpen(true)}
            >
              <Icon name="upload" size={14} />
              <span>Déposer un document</span>
            </button>
          </div>
          {loadingDocuments ? (
            <div className="prj-empty-list">Chargement des documents...</div>
          ) : documents.length > 0 ? (
            <table className="prj-table">
              <thead>
                <tr>
                  <th>Nom du fichier</th>
                  <th>Volet</th>
                  <th>Déposé par</th>
                  <th>Date d'ajout</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => {
                  const dateStr = doc.createdAt ? new Date(doc.createdAt).toLocaleDateString('fr-FR') : 'N/D';
                  return (
                    <tr key={doc.id}>
                      <td style={{ fontWeight: 600 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <Icon name="file" size={15} />
                          {doc.nom}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: '12px', color: '#64748b' }}>
                          {doc.voletId ? `Volet #${doc.voletId}` : 'Global projet'}
                        </span>
                      </td>
                      <td>{doc.deposeParNom || 'Utilisateur'}</td>
                      <td>{dateStr}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="prj-btn-outline"
                          style={{ fontSize: '12px', padding: '4px 10px', marginRight: '6px' }}
                          onClick={() => handleDownloadDoc(doc)}
                        >
                          Télécharger
                        </button>
                        <button
                          type="button"
                          className="prj-btn-outline"
                          style={{ fontSize: '12px', padding: '4px 8px', color: '#dc2626', borderColor: '#fecaca' }}
                          onClick={() => handleDeleteDoc(doc.id)}
                          title="Supprimer le document"
                        ><Icon name="close" size={13} /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="prj-empty-list">
              Zone de dépôt sécurisée. Aucun document n'a été déposé pour ce projet pour le moment.
            </div>
          )}
        </div>
      )}

      {/* ── Tab: HISTORY (Historique) ──────────────────────────── */}
      {activeTab === 'history' && canSeeProjectHistory && (
        <div className="prj-detail-box">
          <div className="prj-detail-box-header">
            <h3 className="prj-detail-box-title">Historique du projet</h3>

          </div>
          {loadingHistory ? (
            <div className="prj-empty-list">Chargement du journal d'audit...</div>
          ) : historyList.length > 0 ? (
            <div className="prj-history-timeline">
              {historyList.map((item) => {
                const dateStr = item.createdAt ? new Date(item.createdAt).toLocaleString('fr-FR') : 'N/D';
                return (
                  <div key={item.id} className="prj-history-item">
                    <div className="prj-history-time">{dateStr}</div>
                    <div className="prj-history-content">
                      <div className="prj-history-action">
                        {item.resume || item.details || item.action}
                      </div>
                      <div className="prj-history-desc">
                        {item.utilisateurRoleLabel ? `${item.utilisateurRoleLabel} · ` : ''}
                        <strong>{item.utilisateurNom || 'Système'}</strong>
                        {item.utilisateurEmail ? ` (${item.utilisateurEmail})` : ''}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="prj-empty-list">
              Aucune entrée dans le journal d'audit pour ce projet.
            </div>
          )}
        </div>
      )}

      {/* ── Modal: Planifier une réunion ─────────────────────── */}
      {isMeetingModalOpen && (
        <div className="prj-modal-backdrop" onClick={() => setIsMeetingModalOpen(false)}>
          <div className="prj-detail-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header">
              <h3>Planifier une réunion sur ce projet</h3>
              <button
                type="button"
                className="prj-detail-modal-close-btn"
                onClick={() => setIsMeetingModalOpen(false)}
              ><Icon name="close" size={13} /></button>
            </div>
            <form onSubmit={handleCreateMeeting}>
              <div className="prj-detail-modal-body-pad">
                <div>
                  <label>Intitulé de la réunion *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Point d'avancement technique"
                    value={newMeetingData.titre}
                    onChange={(e) => setNewMeetingData({ ...newMeetingData, titre: e.target.value })}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label>Date & Heure début *</label>
                    <input
                      type="datetime-local"
                      required
                      value={newMeetingData.dateDebut}
                      onChange={(e) => setNewMeetingData({ ...newMeetingData, dateDebut: e.target.value })}
                    />
                  </div>
                  <div>
                    <label>Date & Heure fin</label>
                    <input
                      type="datetime-local"
                      value={newMeetingData.dateFin}
                      onChange={(e) => setNewMeetingData({ ...newMeetingData, dateFin: e.target.value })}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label>Format</label>
                    <select
                      value={newMeetingData.type}
                      onChange={(e) => setNewMeetingData({ ...newMeetingData, type: e.target.value })}
                    >
                      <option value="CONFERENCE">Conférence visio</option>
                      <option value="PRESENTIELLE">Présentielle</option>
                    </select>
                  </div>
                  <div>
                    <label>Lien Visio</label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={newMeetingData.lienVisio}
                      onChange={(e) => setNewMeetingData({ ...newMeetingData, lienVisio: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label>Ordre du jour / Précisions</label>
                  <textarea
                    rows={3}
                    placeholder="Points abordés et ordre du jour..."
                    value={newMeetingData.description}
                    onChange={(e) => setNewMeetingData({ ...newMeetingData, description: e.target.value })}
                  />
                </div>
              </div>
              <div className="prj-detail-modal-footer">
                <button
                  type="button"
                  className="prj-btn-outline"
                  onClick={() => setIsMeetingModalOpen(false)}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="prj-btn-primary-action"
                  disabled={isSubmittingMeeting}
                >
                  {isSubmittingMeeting ? 'Création...' : 'Créer la réunion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Déposer un document ─────────────────────────── */}
      {isDocModalOpen && (
        <div className="prj-modal-backdrop" onClick={() => setIsDocModalOpen(false)}>
          <div className="prj-detail-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header">
              <h3>Déposer un document</h3>
              <button
                type="button"
                className="prj-detail-modal-close-btn"
                onClick={() => setIsDocModalOpen(false)}
              ><Icon name="close" size={13} /></button>
            </div>
            <form onSubmit={handleUploadDoc}>
              <div className="prj-detail-modal-body-pad">
                <div>
                  <label>Fichier à téléverser *</label>
                  <input
                    type="file"
                    required
                    onChange={(e) => setSelectedDocFile(e.target.files[0])}
                  />
                </div>
                <div>
                  <label>Rattacher à un volet spécifique (optionnel)</label>
                  <select
                    value={docVoletId}
                    onChange={(e) => setDocVoletId(e.target.value)}
                  >
                    <option value="">-- Projet global (tous volets) --</option>
                    {project.volets?.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.type === 'CLIENT' ? 'Volet Client' : `Volet Partenaire : ${v.partenaireNom || v.partenaireId}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="prj-detail-modal-footer">
                <button
                  type="button"
                  className="prj-btn-outline"
                  onClick={() => setIsDocModalOpen(false)}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="prj-btn-primary-action"
                  disabled={isUploadingDoc}
                >
                  {isUploadingDoc ? 'Téléversement...' : 'Téléverser le document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isDecisionModalOpen && selectedStepForDecision && (
        <div className="prj-modal-backdrop" onClick={() => setIsDecisionModalOpen(false)}>
          <div className="prj-detail-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header">
              <h3>
                {decisionAction === 'APPROUVER' && 'Valider l’étape'}
                {decisionAction === 'REFUSER' && 'Refuser l’étape'}
                {decisionAction === 'RENVOYER' && 'Renvoyer à une étape précédente'}
                {decisionAction === 'ROUVRIR' && 'Réouverture de l’étape'}
                {decisionAction === 'SOUMETTRE_VALIDATION' && 'Soumettre à validation'}
              </h3>
              <button
                type="button"
                className="prj-detail-modal-close-btn"
                onClick={() => setIsDecisionModalOpen(false)}
              >
                <Icon name="close" size={14} />
              </button>
            </div>
            <div className="prj-detail-modal-body-pad">
              <p style={{ margin: 0, fontSize: '13.5px', color: '#475569' }}>
                {decisionAction === 'APPROUVER' && `Confirmez-vous l'approbation de l'étape « ${selectedStepForDecision.nom} » ? Le statut sera marqué comme validé et l'étape suivante sera débloquée.`}
                {decisionAction === 'REFUSER' && `L'étape « ${selectedStepForDecision.nom} » sera marquée comme refusée et scellée dans l'audit.`}
                {decisionAction === 'RENVOYER' && `Sélectionnez l'étape cible antérieure. Une nouvelle ligne d'étape [Réouverture #N] sera créée dans la chronologie sans altérer le passé.`}
                {decisionAction === 'ROUVRIR' && `Une nouvelle occurrence de réouverture sera ajoutée sous « ${selectedStepForDecision.nom} » dans la chronologie.`}
              </p>

              {/* Sélection de l'étape cible si RENVOYER */}
              {decisionAction === 'RENVOYER' && (
                <div>
                  <label>Étape cible du renvoi *</label>
                  <select
                    value={targetStepIdForRenvoi}
                    onChange={(e) => setTargetStepIdForRenvoi(e.target.value)}
                    required
                  >
                    <option value="">-- Choisir l'étape précédente --</option>
                    {previousStepsForRenvoi.map((prevStep) => (
                      <option key={prevStep.id} value={prevStep.id}>
                        Étape {prevStep.ordre} : {prevStep.nom} ({prevStep.statut})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label>
                  {(decisionAction === 'ROUVRIR' || decisionAction === 'REFUSER' || decisionAction === 'RENVOYER')
                    ? 'Motif explicatif obligatoire *'
                    : 'Commentaire de validation (optionnel)'}
                </label>
                <textarea
                  rows={3}
                  required={decisionAction === 'ROUVRIR' || decisionAction === 'REFUSER' || decisionAction === 'RENVOYER'}
                  placeholder={
                    decisionAction === 'RENVOYER'
                      ? 'Ex: Ajustements requis suite aux tests fonctionnels…'
                      : decisionAction === 'REFUSER'
                        ? 'Ex: Livrables non conformes au cahier des charges…'
                        : decisionAction === 'ROUVRIR'
                          ? 'Ex: Nouvelle contrainte technique nécessitant révision…'
                          : 'Commentaire optionnel pour le récapitulatif…'
                  }
                  value={decisionComment}
                  onChange={(e) => setDecisionComment(e.target.value)}
                />
              </div>
            </div>
            <div className="prj-detail-modal-footer">
              <button
                type="button"
                className="prj-btn-outline"
                onClick={() => setIsDecisionModalOpen(false)}
              >
                Annuler
              </button>
              <button
                type="button"
                className={
                  decisionAction === 'APPROUVER'
                    ? 'prj-btn-step-validate'
                    : decisionAction === 'REFUSER'
                      ? 'prj-btn-step-reject'
                      : 'prj-btn-primary-action'
                }
                disabled={isSubmittingDecision}
                onClick={handleSubmitDecision}
              >
                {isSubmittingDecision
                  ? 'Traitement...'
                  : decisionAction === 'APPROUVER'
                    ? 'Confirmer la validation'
                    : decisionAction === 'REFUSER'
                      ? 'Confirmer le refus'
                      : decisionAction === 'RENVOYER'
                        ? 'Confirmer le renvoi'
                        : decisionAction === 'ROUVRIR'
                          ? 'Confirmer la réouverture'
                          : 'Valider'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isSujetModalOpen && (
        <div className="prj-modal-backdrop" onClick={() => setIsSujetModalOpen(false)}>
          <div className="prj-detail-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header">
              <h3>Nouvelle étape</h3>
              <button type="button" className="prj-detail-modal-close-btn" onClick={() => setIsSujetModalOpen(false)}><Icon name="close" size={14} /></button>
            </div>
            <form onSubmit={handleCreateSujet}>
              <div className="prj-detail-modal-body-pad">
                <div>
                  <label>Intitulé de l'étape *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Validation des plans électriques"
                    value={newSujetNom}
                    onChange={(e) => setNewSujetNom(e.target.value)}
                  />
                </div>
                <div>
                  <label>Validateur attendu</label>
                  <select value={newSujetRole} onChange={(e) => setNewSujetRole(e.target.value)}>
                    <option value="CLIENT">Client</option>
                    <option value="PARTENAIRE">Partenaire</option>
                    <option value="ENTREPRISE">Entreprise</option>
                  </select>
                </div>
              </div>
              <div className="prj-detail-modal-footer">
                <button type="button" className="prj-btn-outline" onClick={() => setIsSujetModalOpen(false)}>Annuler</button>
                <button type="submit" className="prj-btn-primary-action" disabled={isSubmittingSujet}>
                  {isSubmittingSujet ? 'Création...' : 'Créer l’étape'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
