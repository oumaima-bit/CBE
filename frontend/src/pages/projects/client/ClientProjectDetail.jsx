// src/pages/projects/client/ClientProjectDetail.jsx
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import api from '../../../api/axios';
import Icon from '../../../components/Icon';
import AvancementTab from './AvancementTab';
import TachesTab from './TachesTab';
import ReunionsTab from './ReunionsTab';
import MessagesTab from './MessagesTab';
import DocumentsTab from './DocumentsTab';

export default function ClientProjectDetail({
  project: initialProject,
  projectId: propProjectId,
  currentUser,
  onBack,
  onProjectUpdated,
  onEvolutionCreated,
}) {
  const [project, setProject] = useState(initialProject || null);
  const [loading, setLoading] = useState(!initialProject);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('avancement'); // avancement | taches | reunions | messages | documents

  // Decision Modal
  const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
  const [selectedStepForDecision, setSelectedStepForDecision] = useState(null);
  const [decisionAction, setDecisionAction] = useState('APPROUVER');
  const [decisionComment, setDecisionComment] = useState('');
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);

  // Demande d'évolution (bloc compact dans le détail projet)
  const [isEvolutionOpen, setIsEvolutionOpen] = useState(false);
  const [evolutionForm, setEvolutionForm] = useState({ titre: '', description: '' });
  const [evolutionFile, setEvolutionFile] = useState(null);
  const [submittingEvolution, setSubmittingEvolution] = useState(false);
  const [evolutionError, setEvolutionError] = useState('');
  const [evolutionSuccess, setEvolutionSuccess] = useState(false);

  // Tab Data states
  const [meetings, setMeetings] = useState([]);
  const [loadingMeetings, setLoadingMeetings] = useState(false);

  const [documents, setDocuments] = useState([]);
  const [loadingDocuments, setLoadingDocuments] = useState(false);

  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  const effectiveProjectId = initialProject?.id || propProjectId;

  // 1. Fetch full project
  const fetchProjectDetails = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoading(true);
      const res = await api.get(`/projects/${effectiveProjectId}`);
      if (res.data) {
        setProject(res.data);
        if (onProjectUpdated) onProjectUpdated(res.data);
      }
    } catch (err) {
      console.error('Erreur chargement projet client:', err);
      if (!initialProject) {
        setError(err.response?.data?.error || 'Impossible de charger le projet.');
      }
    } finally {
      setLoading(false);
    }
  }, [effectiveProjectId, initialProject, onProjectUpdated]);

  useEffect(() => {
    fetchProjectDetails();
  }, [fetchProjectDetails]);

  // 2. Fetch Réunions
  const fetchMeetings = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoadingMeetings(true);
      const res = await api.get(`/reunions/projet/${effectiveProjectId}`);
      setMeetings(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement réunions:', err);
    } finally {
      setLoadingMeetings(false);
    }
  }, [effectiveProjectId]);

  // 3. Fetch Documents
  const fetchDocuments = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoadingDocuments(true);
      const res = await api.get(`/documents/projet/${effectiveProjectId}`);
      setDocuments(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement documents:', err);
    } finally {
      setLoadingDocuments(false);
    }
  }, [effectiveProjectId]);

  // 4. Fetch Messages
  const fetchMessages = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoadingMessages(true);
      const res = await api.get(`/messages/projet/${effectiveProjectId}`);
      const list = Array.isArray(res.data) ? res.data : [];
      setMessages(list);

      // Calcul non-lus via localStorage
      const lastRead = localStorage.getItem(`cbe_proj_msg_read_${effectiveProjectId}`);
      if (!lastRead) {
        const otherMsgs = list.filter((m) => String(m.auteurId) !== String(currentUser?.id));
        setUnreadMessagesCount(otherMsgs.length);
      } else {
        const lastReadTime = new Date(lastRead).getTime();
        const unread = list.filter(
          (m) =>
            String(m.auteurId) !== String(currentUser?.id) &&
            new Date(m.createdAt).getTime() > lastReadTime
        ).length;
        setUnreadMessagesCount(unread);
      }
    } catch (err) {
      console.error('Erreur chargement messages:', err);
    } finally {
      setLoadingMessages(false);
    }
  }, [effectiveProjectId, currentUser?.id]);

  useEffect(() => {
    fetchMeetings();
    fetchDocuments();
    fetchMessages();
  }, [fetchMeetings, fetchDocuments, fetchMessages]);

  // Marquage "lu" à l'ouverture de l'onglet Messages
  useEffect(() => {
    if (activeTab === 'messages' && effectiveProjectId) {
      localStorage.setItem(
        `cbe_proj_msg_read_${effectiveProjectId}`,
        new Date().toISOString()
      );
      setUnreadMessagesCount(0);
    }
  }, [activeTab, effectiveProjectId]);

  // Étape de décision
  const handleOpenDecision = (step, action) => {
    setSelectedStepForDecision(step);
    setDecisionAction(action);
    setDecisionComment('');
    setIsDecisionModalOpen(true);
  };

  const handleSubmitDecision = async () => {
    if (!selectedStepForDecision) return;
    if ((decisionAction === 'REFUSER' || decisionAction === 'REJETER') && !decisionComment.trim()) {
      alert('Un motif est obligatoire pour refuser une étape.');
      return;
    }
    try {
      setIsSubmittingDecision(true);
      await api.patch(`/projects/steps/${selectedStepForDecision.id}/decision`, {
        action: decisionAction,
        commentaire: decisionComment.trim(),
      });
      setIsDecisionModalOpen(false);
      setSelectedStepForDecision(null);
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la décision sur l’étape.');
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  // Demande d'évolution : envoi d'un bloc compact (type EVOLUTION + projet auto)
  const handleSubmitEvolution = async (e) => {
    e.preventDefault();
    if (!evolutionForm.titre.trim()) {
      setEvolutionError('Le titre est obligatoire.');
      return;
    }
    setEvolutionError('');
    setSubmittingEvolution(true);
    try {
      await api.post('/demandes', {
        titre: evolutionForm.titre.trim(),
        description: evolutionForm.description.trim() || null,
        type: 'EVOLUTION',
        projetId: effectiveProjectId,
      });

      // Fichier optionnel : rattaché au projet concerné (best effort)
      if (evolutionFile) {
        try {
          const formData = new FormData();
          formData.append('file', evolutionFile);
          formData.append('projetId', effectiveProjectId);
          await api.post('/documents/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
        } catch (uploadErr) {
          console.warn('Pièce jointe non rattachée à la demande d’évolution:', uploadErr);
        }
      }

      setIsEvolutionOpen(false);
      setEvolutionForm({ titre: '', description: '' });
      setEvolutionFile(null);
      setEvolutionSuccess(true);
      if (onEvolutionCreated) onEvolutionCreated();
    } catch (err) {
      setEvolutionError(err.response?.data?.error || "Impossible d'envoyer la demande d'évolution.");
    } finally {
      setSubmittingEvolution(false);
    }
  };

  // Tâche : Changement statut
  const handleUpdateTaskStatus = async (taskId, newStatus) => {
    try {
      await api.patch(`/projects/tasks/${taskId}/status`, { statut: newStatus });
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la mise à jour du statut.');
    }
  };

  // Tâche : Commentaire / Message
  const handleAddTaskComment = async (taskId, comment) => {
    try {
      await api.post(`/messages/projet/${effectiveProjectId}`, {
        contenu: `[Tâche] ${comment}`,
        tacheId: taskId,
      });
      await fetchMessages();
    } catch (err) {
      console.error(err);
    }
  };

  // Tâche : Attacher fichier
  const handleAttachTaskFile = async (taskId, file) => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('projetId', effectiveProjectId);
      formData.append('tacheId', taskId);
      await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await fetchDocuments();
      alert('Fichier attaché avec succès à la tâche.');
    } catch (err) {
      alert('Erreur lors du dépôt du fichier sur la tâche.');
    }
  };

  // Réunion : Répondre
  const handleRespondMeeting = async (meetingId, reponse) => {
    try {
      await api.patch(`/reunions/${meetingId}/repondre`, { reponse });
      await fetchMeetings();
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible d’enregistrer votre réponse.');
    }
  };

  // Messages : Envoi
  const handleSendMessage = async (text) => {
    const res = await api.post(`/messages/projet/${effectiveProjectId}`, {
      contenu: text,
    });
    setMessages((prev) => [...prev, res.data]);
  };

  // Documents : Téléversement
  const handleUploadDocument = async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('projetId', effectiveProjectId);
    await api.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    await fetchDocuments();
  };

  // Documents : Téléchargement
  const handleDownloadDoc = async (doc) => {
    try {
      const res = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', doc.nom || 'document');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      alert('Erreur lors du téléchargement.');
    }
  };

  // Format date court JJ/MM/AAAA
  const fmtDate = (dateStr) => {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${day}/${month}/${d.getFullYear()}`;
  };

  const fmtDayMonth = (dateStr) => {
    if (!dateStr) return { day: '--', month: '---' };
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return { day: '--', month: '---' };
    return {
      day: d.getDate(),
      month: d.toLocaleDateString('fr-FR', { month: 'short' }).toUpperCase(),
    };
  };

  // Données et calculs
  const isClosed =
    project?.statut === 'CLOTURE' ||
    project?.statut === 'TERMINE' ||
    project?.statut === 'Clôturé';

  // Récupération des étapes et tâches (issues de son espace)
  const clientVolet = (project?.volets || []).find((v) => v.type === 'CLIENT') || (project?.volets || [])[0];
  const allSteps = clientVolet?.etapes || (project?.volets || []).flatMap((v) => v.etapes || []);
  const allTasks = clientVolet?.taches || (project?.volets || []).flatMap((v) => v.taches || []);

  // Calcul cohérent de l'avancement
  const validatedStepsCount = allSteps.filter((s) => s.statut === 'VALIDEE').length;
  const globalProgress =
    allSteps.length > 0
      ? Math.round((validatedStepsCount / allSteps.length) * 100)
      : project?.avancement || 0;

  // Statut cohérent calculé
  // « Planifié » si aucune étape démarrée, « En cours » dès qu'une étape est lancée, « Clôturé » à la fin
  const computedStatus = useMemo(() => {
    if (isClosed) return 'Clôturé';
    if (validatedStepsCount === 0 && !allSteps.some((s) => s.statut === 'EN_COURS')) {
      return 'Planifié';
    }
    return 'En cours';
  }, [isClosed, validatedStepsCount, allSteps]);

  const pendingValidationsCount = allSteps.filter((s) => {
    const st = (s.statut || '').toUpperCase();
    if (st === 'VALIDEE' || st === 'REFUSEE') return false;
    const r = (s.roleAutorise || '').toUpperCase();
    const v = (s.validateur || '').toUpperCase();
    if (r.includes('DOUBLE') || v.includes('DOUBLE')) return !s.valideParTiers;
    return r.includes('CLIENT') || v.includes('CLIENT');
  }).length;

  const pendingTasksCount = allTasks.filter(
    (t) => t.statut === 'A_FAIRE' || t.statut === 'EN_COURS'
  ).length;

  const nextStep =
    allSteps.find((s) => s.statut === 'EN_COURS') ||
    allSteps.find((s) => s.statut === 'A_VENIR');

  const { day: dDay, month: dMonth } = fmtDayMonth(project?.dateEcheance);

  if (loading && !project) {
    return (
      <div className="client-loading-state">
        <div className="client-loading-spinner" />
        <span>Chargement des détails du projet...</span>
      </div>
    );
  }

  if ((error && !project) || (!loading && !project)) {
    return (
      <div className="client-card" style={{ textAlign: 'center' }}>
        <button
          type="button"
          onClick={onBack}
          className="client-crumb-link"
          style={{ marginBottom: '12px', display: 'inline-block' }}
        >
          ← Retour à mes projets
        </button>
        <div className="client-alert error">{error || 'Projet introuvable.'}</div>
      </div>
    );
  }

  const initialLetter = (project.nom?.[0] || 'P').toUpperCase();
  const clientName = project.clientNom || project.clientEntreprise || currentUser?.raisonSociale || 'Client CBE';
  const interlocuteurName = project.managerNom || 'Équipe CBE';

  const statusClass =
    computedStatus === 'Clôturé'
      ? 'cloture'
      : computedStatus === 'Planifié'
        ? 'planifie'
        : 'encours';

  return (
    <div className="client-stack">
      {/* ── 1. EN-TÊTE ── */}
      <div className="client-card client-detail-head">
        <div className="client-detail-identity">
          <div className="client-project-avatar">{initialLetter}</div>
          <div>
            <div className="client-project-code" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span>{project.code || `PRJ-00${project.id}`}</span>
              <span className={`client-status-pill ${statusClass}`}>● {computedStatus}</span>
            </div>
            <h1 className="client-project-title">{project.nom}</h1>
            <p className="client-project-sub">
              {clientName} · <strong>Votre interlocuteur : {interlocuteurName}</strong>
            </p>
          </div>
        </div>

        {/* Action Header : Envoyer un message */}
        <div>
          <button
            type="button"
            onClick={() => setActiveTab('messages')}
            className="client-btn-primary"
          >
            <Icon name="message" size={15} />
            <span>Envoyer un message</span>
          </button>
        </div>
      </div>

      {/* ── Bandeau succès (demande d'évolution transmise) ── */}
      {evolutionSuccess && (
        <div className="client-alert success" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <span>✓ Votre demande d'évolution a bien été transmise à votre équipe CBE. Elle apparaît dans « Mes demandes » au statut « En attente ».</span>
          <button
            type="button"
            onClick={() => setEvolutionSuccess(false)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 700 }}
            aria-label="Fermer"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── 2. ONGLETS DE NAVIGATION ── */}
      {/* Avancement | Tâches | Réunions | Messages | Documents */}
      <nav className="client-tabs">
        {[
          { id: 'avancement', label: 'Avancement' },
          { id: 'taches', label: allTasks.length > 0 ? `Tâches (${allTasks.length})` : 'Tâches' },
          { id: 'reunions', label: 'Réunions' },
          {
            id: 'messages',
            label: 'Messages',
            badge: unreadMessagesCount > 0 ? unreadMessagesCount : null,
          },
          { id: 'documents', label: 'Documents' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`client-tab ${activeTab === tab.id ? 'active' : ''}`}
          >
            <span>{tab.label}</span>
            {tab.badge && <span className="client-tab-badge">{tab.badge}</span>}
          </button>
        ))}
      </nav>

      {/* ── CONTENU DES ONGLETS ── */}
      <div className="client-stack">
        {activeTab === 'avancement' && (
          <AvancementTab
            project={project}
            globalProgress={globalProgress}
            clientName={clientName}
            interlocuteurName={interlocuteurName}
            fmtDate={fmtDate}
            nextStep={nextStep}
            nextDeadlineDate={project.dateEcheance}
            dDay={dDay}
            dMonth={dMonth}
            steps={allSteps}
            pendingValidationsCount={pendingValidationsCount}
            isClosed={isClosed}
            onOpenDecision={handleOpenDecision}
            onRequestEvolution={() => {
              setEvolutionError('');
              setIsEvolutionOpen(true);
            }}
          />
        )}

        {activeTab === 'taches' && (
          <TachesTab
            tasks={allTasks}
            isClosed={isClosed}
            onUpdateStatus={handleUpdateTaskStatus}
            onAddComment={handleAddTaskComment}
            onAttachFile={handleAttachTaskFile}
          />
        )}

        {activeTab === 'reunions' && (
          <ReunionsTab
            meetings={meetings}
            loading={loadingMeetings}
            isClosed={isClosed}
            currentUserId={currentUser?.id}
            onRespond={handleRespondMeeting}
          />
        )}

        {activeTab === 'messages' && (
          <MessagesTab
            messages={messages}
            loading={loadingMessages}
            isClosed={isClosed}
            currentUserId={currentUser?.id}
            onSendMessage={handleSendMessage}
          />
        )}

        {activeTab === 'documents' && (
          <DocumentsTab
            documents={documents}
            loading={loadingDocuments}
            isClosed={isClosed}
            onUploadDoc={handleUploadDocument}
            onDownloadDoc={handleDownloadDoc}
          />
        )}
      </div>

      {/* ── MODAL VALIDATION / REJET ÉTAPE ── */}
      {isDecisionModalOpen && selectedStepForDecision && (
        <div className="client-modal-backdrop" onClick={() => setIsDecisionModalOpen(false)}>
          <div className="client-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="client-modal-header">
              <h3 className="client-modal-title">
                {decisionAction === 'APPROUVER' ? 'Valider cette étape' : 'Refuser cette étape'}
              </h3>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: '18px' }}
                onClick={() => setIsDecisionModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="client-modal-body">
              <p className="client-project-sub" style={{ margin: 0 }}>
                Étape concernée : <strong>{selectedStepForDecision.nom}</strong>
              </p>

              <div className="space-y-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Commentaire / Justification {decisionAction === 'REJETER' && '*'}
                </label>
                <textarea
                  rows={3}
                  value={decisionComment}
                  onChange={(e) => setDecisionComment(e.target.value)}
                  placeholder={
                    decisionAction === 'APPROUVER'
                      ? 'Commentaire optionnel de validation...'
                      : 'Indiquez la raison du refus pour votre interlocuteur...'
                  }
                  className="w-full text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="client-modal-footer">
                <button
                  type="button"
                  onClick={() => setIsDecisionModalOpen(false)}
                  className="client-btn-secondary"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={isSubmittingDecision}
                  onClick={handleSubmitDecision}
                  className="client-btn-primary"
                  style={decisionAction === 'APPROUVER' ? undefined : { background: '#e11d48' }}
                >
                  {isSubmittingDecision ? 'Enregistrement...' : 'Confirmer'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* ── BLOC COMPACT : DEMANDER UNE ÉVOLUTION ── */}
          {isEvolutionOpen && (
            <div className="client-modal-backdrop" onClick={() => setIsEvolutionOpen(false)}>
              <div className="client-modal-box" onClick={(e) => e.stopPropagation()}>
                <div className="client-modal-header">
                  <h3 className="client-modal-title">Demander une évolution sur ce projet</h3>
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: '18px' }}
                    onClick={() => setIsEvolutionOpen(false)}
                  >
                    ✕
                  </button>
                </div>

                <form onSubmit={handleSubmitEvolution}>
                  <div className="client-modal-body">
                    <p className="client-project-sub" style={{ margin: '0 0 16px 0' }}>
                      Projet concerné : <strong>{project?.nom}</strong>
                    </p>

                    {evolutionError && <div className="client-alert error">{evolutionError}</div>}

                    <div className="client-form-field">
                      <label className="client-form-label">Titre *</label>
                      <input
                        type="text"
                        className="client-form-input"
                        placeholder="Ex : Ajouter une étape de validation juridique"
                        value={evolutionForm.titre}
                        onChange={(e) => setEvolutionForm({ ...evolutionForm, titre: e.target.value })}
                        required
                      />
                    </div>

                    <div className="client-form-field">
                      <label className="client-form-label">Description courte (optionnelle)</label>
                      <textarea
                        rows={3}
                        className="client-form-textarea"
                        placeholder="Précisez brièvement le besoin…"
                        value={evolutionForm.description}
                        onChange={(e) => setEvolutionForm({ ...evolutionForm, description: e.target.value })}
                      />
                    </div>

                    <div className="client-form-field">
                      <label className="client-form-label">Fichier (optionnel)</label>
                      <div className="client-file-wrap">
                        <label className="client-file-label">
                          <Icon name="upload" size={14} />
                          <span>{evolutionFile ? evolutionFile.name : 'Joindre un fichier (optionnel)'}</span>
                          <input
                            type="file"
                            className="client-hidden-input"
                            onChange={(e) => setEvolutionFile(e.target.files?.[0] || null)}
                          />
                        </label>
                        {evolutionFile && (
                          <button
                            type="button"
                            className="client-file-remove"
                            onClick={() => setEvolutionFile(null)}
                          >
                            ✕ Retirer
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="client-modal-footer">
                    <button
                      type="button"
                      className="client-btn-secondary"
                      onClick={() => setIsEvolutionOpen(false)}
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      className="client-btn-primary"
                      disabled={submittingEvolution}
                    >
                      {submittingEvolution ? 'Envoi...' : 'Envoyer'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      );
}
