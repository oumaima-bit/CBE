// src/pages/spaces/ClientSpace.jsx
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import ClientSidebar from '../../components/ClientSidebar';
import ClientProjectDetail from '../projects/client/ClientProjectDetail';
import ClientAddRequestForm from '../../components/ClientAddRequestForm';
import './ClientSpace.css';

// Helper: map raw reunion from backend to display format
function mapReunion(r, userId) {
  const d = r.dateDebut ? new Date(r.dateDebut) : new Date();
  const day = d.getDate().toString();
  const month = d.toLocaleDateString('fr-FR', { month: 'short' }).toUpperCase().replace('.', '');
  const startTime = r.dateDebut
    ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : '10:00';
  const endTime = r.dateFin
    ? new Date(r.dateFin).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : '11:00';
  const me = (r.participants || []).find((p) => String(p.userId) === String(userId));
  return {
    id: r.id,
    day,
    month,
    time: `${startTime} - ${endTime}`,
    titre: r.titre,
    subtitle: r.projetNom || 'Projet',
    participantInit: (r.auteurNom?.[0] || 'C').toUpperCase(),
    participantNom: r.auteurNom || 'Manager CBE',
    statut: r.statut || 'PLANIFIEE',
    lienVisio: r.lienVisio,
    dateDebut: r.dateDebut,
    maReponse: me?.reponse || null,
  };
}

function formatFileSize(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

// Helper: build a mini-calendar for a given year/month
function buildCalendarDays(year, month) {
  // month is 0-indexed
  const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();
  // Normalize: week starts Monday (0=Mon, 6=Sun)
  const startOffset = (firstDay + 6) % 7;
  const cells = [];
  for (let i = startOffset - 1; i >= 0; i--) {
    cells.push({ day: daysInPrevMonth - i, otherMonth: true });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, otherMonth: false });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: cells.length - daysInMonth - startOffset + 1, otherMonth: true });
  }
  return cells;
}

export default function ClientSpace({ user, onLogout, onUserUpdated }) {
  const [activeTab, setActiveTab] = useState('projets');
  const [projects, setProjects] = useState([]);
  const [reunions, setReunions] = useState([]);
  const [demandes, setDemandes] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reunionsLoading, setReunionsLoading] = useState(true);
  const [demandesLoading, setDemandesLoading] = useState(true);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [selectedProject, setSelectedProject] = useState(null);
  const [ajoutOrigin, setAjoutOrigin] = useState('projets');
  const [notifOpen, setNotifOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Filters & View mode
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Tous');
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [viewMode, setViewMode] = useState('grid');

  // Filtres de la page « Mes demandes »
  const [demandeTypeFilter, setDemandeTypeFilter] = useState('TOUS');
  const [demandeStatusFilter, setDemandeStatusFilter] = useState('TOUS');
  const [expandedDemandeId, setExpandedDemandeId] = useState(null);

  // Calendar state
  const today = new Date();
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [selectedDayNum, setSelectedDayNum] = useState(today.getDate());

  // Modals
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  // Meeting form
  const [newMeetingData, setNewMeetingData] = useState({
    projetId: '',
    titre: '',
    description: '',
    dateDebut: '',
    dateFin: '',
    lienVisio: '',
  });
  const [submittingMeeting, setSubmittingMeeting] = useState(false);

  // Profile form
  const [profileData, setProfileData] = useState({
    prenom: user?.prenom || '',
    nom: user?.nom || '',
    telephone: user?.telephone || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [passwordData, setPasswordData] = useState({
    motDePasseActuel: '',
    nouveauMotDePasse: '',
    confirmation: '',
  });
  const [savingPassword, setSavingPassword] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');

  const filterRef = useRef(null);
  const userMenuRef = useRef(null);
  const notifRef = useRef(null);

  // Close menus on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (filterRef.current && !filterRef.current.contains(e.target)) setShowFilterMenu(false);
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) setUserMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ── Fetch real client projects from DB ─────────────────────────
  const fetchClientProjects = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/projects');
      setProjects(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement projets client:', err);
      setProjects([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Fetch real client meetings from DB ─────────────────────────
  const fetchClientReunions = useCallback(async () => {
    try {
      setReunionsLoading(true);
      const res = await api.get('/reunions');
      const data = Array.isArray(res.data) ? res.data : [];
      setReunions(data.map((r) => mapReunion(r, user?.id)));
    } catch (err) {
      console.error('Erreur chargement réunions client:', err);
      setReunions([]);
    } finally {
      setReunionsLoading(false);
    }
  }, [user?.id]);

  const fetchClientDemandes = useCallback(async () => {
    try {
      setDemandesLoading(true);
      const res = await api.get('/demandes');
      setDemandes(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement demandes client:', err);
      setDemandes([]);
    } finally {
      setDemandesLoading(false);
    }
  }, []);

  const fetchClientDocuments = useCallback(async () => {
    try {
      setDocumentsLoading(true);
      const res = await api.get('/documents');
      setDocuments(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement documents client:', err);
      setDocuments([]);
    } finally {
      setDocumentsLoading(false);
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get('/notifications');
      setNotifications(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement notifications:', err);
      setNotifications([]);
    }
  }, []);

  useEffect(() => {
    fetchClientProjects();
    fetchClientReunions();
    fetchClientDemandes();
    fetchNotifications();
  }, [fetchClientProjects, fetchClientReunions, fetchClientDemandes, fetchNotifications]);

  useEffect(() => {
    if (activeTab === 'documents') fetchClientDocuments();
  }, [activeTab, fetchClientDocuments]);

  useEffect(() => {
    setProfileData({
      prenom: user?.prenom || '',
      nom: user?.nom || '',
      telephone: user?.telephone || '',
    });
  }, [user]);

  // ── Create a meeting (real API) ─────────────────────────────────
  const handleCreateMeeting = async (e) => {
    e.preventDefault();
    if (!newMeetingData.titre.trim() || !newMeetingData.projetId || !newMeetingData.dateDebut) {
      alert('Veuillez renseigner le projet, le titre et la date.');
      return;
    }
    try {
      setSubmittingMeeting(true);
      await api.post('/reunions', {
        projetId: Number(newMeetingData.projetId),
        titre: newMeetingData.titre.trim(),
        description: newMeetingData.description.trim(),
        dateDebut: newMeetingData.dateDebut,
        dateFin: newMeetingData.dateFin || null,
        lienVisio: newMeetingData.lienVisio.trim(),
        type: 'CONFERENCE',
      });
      setIsMeetingModalOpen(false);
      setNewMeetingData({ projetId: '', titre: '', description: '', dateDebut: '', dateFin: '', lienVisio: '' });
      await fetchClientReunions();
      await fetchNotifications();
    } catch (err) {
      console.error('Erreur planification réunion:', err);
      alert(err.response?.data?.error || 'Erreur lors de la planification.');
    } finally {
      setSubmittingMeeting(false);
    }
  };

  const handleProjectUpdated = useCallback((updated) => {
    // Une réponse réseau tardive du détail ne doit pas le rouvrir après
    // une navigation vers un autre onglet.
    setSelectedProject((current) => (
      current && String(current.id) === String(updated.id) ? updated : current
    ));
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  }, []);

  // Ouvre la page complète « Nouvelle demande » (réservée aux nouveaux projets)
  // en mémorisant la page d'origine pour le bouton Annuler.
  const openNewProjectRequest = useCallback((origin) => {
    setAjoutOrigin(origin);
    setSelectedProject(null);
    setActiveTab('ajout');
  }, []);

  // Navigation par état : un clic dans la sidebar ferme le détail projet
  // et affiche la page choisie (pas de React Router).
  const handleSelectTab = useCallback((tab) => {
    setSelectedProject(null);
    setActiveTab(tab);
  }, []);

  const handleRespondMeeting = async (meetingId, reponse) => {
    try {
      await api.patch(`/reunions/${meetingId}/repondre`, { reponse });
      await fetchClientReunions();
      await fetchNotifications();
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible d’enregistrer votre réponse.');
    }
  };

  const handleDownloadDocument = async (doc) => {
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

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      setSavingProfile(true);
      setSettingsMessage('');
      const res = await api.patch('/auth/me', {
        prenom: profileData.prenom.trim(),
        nom: profileData.nom.trim(),
        telephone: profileData.telephone.trim(),
      });
      if (onUserUpdated) onUserUpdated({ ...user, ...res.data });
      setSettingsMessage('Profil mis à jour.');
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible de mettre à jour le profil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwordData.nouveauMotDePasse !== passwordData.confirmation) {
      alert('La confirmation ne correspond pas au nouveau mot de passe.');
      return;
    }
    try {
      setSavingPassword(true);
      setSettingsMessage('');
      await api.post('/auth/me/password', {
        motDePasseActuel: passwordData.motDePasseActuel,
        nouveauMotDePasse: passwordData.nouveauMotDePasse,
      });
      setPasswordData({ motDePasseActuel: '', nouveauMotDePasse: '', confirmation: '' });
      setSettingsMessage('Mot de passe mis à jour.');
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible de changer le mot de passe.');
    } finally {
      setSavingPassword(false);
    }
  };

  const openNotification = (n) => {
    setNotifOpen(false);
    if (n.type === 'DEMANDE') {
      setActiveTab('demandes');
      return;
    }
    if (n.type === 'REUNION') {
      setActiveTab('reunions');
      return;
    }
    if (n.type === 'ETAPE' && n.projetId) {
      const found = projects.find((p) => p.id === n.projetId);
      if (found) setSelectedProject(found);
      else setActiveTab('projets');
    }
  };

  // ── Filtered projects ───────────────────────────────────────────
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const matchSearch =
        search === '' ||
        p.nom?.toLowerCase().includes(search.toLowerCase()) ||
        p.code?.toLowerCase().includes(search.toLowerCase()) ||
        p.clientNom?.toLowerCase().includes(search.toLowerCase()) ||
        p.managerNom?.toLowerCase().includes(search.toLowerCase());

      const normStatut = (p.statut || '').toUpperCase();
      let matchStatus = true;
      if (statusFilter === 'Actif' || statusFilter === 'En cours') matchStatus = normStatut === 'ACTIF' || normStatut === 'EN_COURS';
      if (statusFilter === 'En pause') matchStatus = normStatut === 'EN_PAUSE';
      if (statusFilter === 'Archivé' || statusFilter === 'Clôturé') matchStatus = ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(normStatut);

      return matchSearch && matchStatus;
    });
  }, [projects, search, statusFilter]);

  // ── « Mes demandes » : filtrage par type et par statut ──────────
  const filteredDemandes = useMemo(() => {
    return demandes.filter((d) => {
      const type = d.type || 'NOUVEAU_PROJET';
      const typeOk = demandeTypeFilter === 'TOUS' || type === demandeTypeFilter;
      const statut = (d.statut || 'EN_ATTENTE').toUpperCase();
      const statutOk = demandeStatusFilter === 'TOUS' || statut === demandeStatusFilter;
      return typeOk && statutOk;
    });
  }, [demandes, demandeTypeFilter, demandeStatusFilter]);

  // ── KPI: steps waiting for client validation ────────────────────
  const stepsToValidate = useMemo(() => {
    let count = 0;
    projects.forEach((p) => {
      (p.volets || []).forEach((v) => {
        if (v.type === 'CLIENT') {
          (v.etapes || []).forEach((e) => {
            const st = (e.statut || '').toUpperCase();
            if (st === 'VALIDEE' || st === 'REFUSEE') return;
            const r = (e.roleAutorise || '').toUpperCase();
            const val = (e.validateur || '').toUpperCase();
            if (r.includes('DOUBLE') || val.includes('DOUBLE')) {
              if (!e.valideParTiers) count++;
            } else if (r === 'CLIENT' || val.includes('CLIENT')) {
              count++;
            }
          });
        }
      });
    });
    return count;
  }, [projects]);

  // ── Export to CSV ───────────────────────────────────────────────
  const handleExportCSV = () => {
    const headers = ['Code', 'Nom', 'Client', 'Manager', 'Statut', 'Avancement', 'Echéance'];
    const rows = filteredProjects.map((p) => [
      p.code || '',
      `"${p.nom || ''}"`,
      `"${p.clientNom || ''}"`,
      `"${p.managerNom || ''}"`,
      p.statut || '',
      `${p.avancement || 0}%`,
      p.dateEcheance || '',
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `CBE_Mes_Projets_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ── Calendar helpers ────────────────────────────────────────────
  const calendarDays = useMemo(() => buildCalendarDays(calYear, calMonth), [calYear, calMonth]);
  const calMonthLabel = new Date(calYear, calMonth, 1).toLocaleDateString('fr-FR', {
    month: 'long',
    year: 'numeric',
  });
  // Days that have meetings
  const meetingDays = useMemo(() => {
    const set = new Set();
    reunions.forEach((r) => {
      if (r.dateDebut) {
        const d = new Date(r.dateDebut);
        if (d.getFullYear() === calYear && d.getMonth() === calMonth) {
          set.add(d.getDate());
        }
      }
    });
    return set;
  }, [reunions, calYear, calMonth]);

  // ── User display ────────────────────────────────────────────────
  const clientFullName = user
    ? `${user.prenom || ''} ${user.nom || ''}`.trim() || user.email || 'Client'
    : 'Client';
  const clientInitials = useMemo(() => {
    if (!user) return 'C';
    const p = user.prenom?.[0] || '';
    const n = user.nom?.[0] || '';
    return (p + n).toUpperCase() || user.email?.[0]?.toUpperCase() || 'C';
  }, [user]);

  // ── Status badge helpers ────────────────────────────────────────
  function getStatusBadge(statut) {
    const norm = (statut || '').toUpperCase();
    if (norm === 'EN_PAUSE') return { cls: 'avalider', label: '• En pause' };
    if (norm === 'ARCHIVE' || norm === 'CLOTURE' || norm === 'TERMINE') return { cls: 'cloture', label: '• Archivé' };
    return { cls: 'encours', label: '• Actif' };
  }

  const INITIAL_COLORS = {
    A: { bg: '#fef2f2', color: '#dc2626' },
    B: { bg: '#eff6ff', color: '#0284c7' },
    C: { bg: '#ecfdf5', color: '#059669' },
    D: { bg: '#f5f3ff', color: '#7c3aed' },
    E: { bg: '#fffbeb', color: '#d97706' },
    F: { bg: '#f0fdf4', color: '#16a34a' },
    G: { bg: '#fdf4ff', color: '#a21caf' },
    H: { bg: '#fff7ed', color: '#ea580c' },
    I: { bg: '#eff6ff', color: '#0284c7' },
    J: { bg: '#fef9c3', color: '#a16207' },
    K: { bg: '#ecfdf5', color: '#059669' },
    L: { bg: '#fef2f2', color: '#dc2626' },
    M: { bg: '#eff6ff', color: '#0284c7' },
    N: { bg: '#f5f3ff', color: '#7c3aed' },
    O: { bg: '#fff7ed', color: '#ea580c' },
    P: { bg: '#ecfdf5', color: '#059669' },
    Q: { bg: '#fffbeb', color: '#d97706' },
    R: { bg: '#f7fee7', color: '#65a30d' },
    S: { bg: '#fdf4ff', color: '#a21caf' },
    T: { bg: '#eff6ff', color: '#0284c7' },
    U: { bg: '#f0fdf4', color: '#16a34a' },
    V: { bg: '#fff7ed', color: '#ea580c' },
    W: { bg: '#fef9c3', color: '#a16207' },
    X: { bg: '#fef2f2', color: '#dc2626' },
    Y: { bg: '#f5f3ff', color: '#7c3aed' },
    Z: { bg: '#ecfdf5', color: '#059669' },
  };

  function avatarColor(name) {
    const c = (name?.[0] || 'P').toUpperCase();
    return INITIAL_COLORS[c] || { bg: '#eff6ff', color: '#0284c7' };
  }

  // Libellé neutre : aucune terminologie métier visible côté client.
  function demandeTypeLabel(type) {
    return type === 'EVOLUTION' ? "Demande d'évolution" : 'Demande de projet';
  }

  function getDemandeStatus(statut) {
    const s = (statut || '').toUpperCase();
    if (s === 'CONVERTIE' || s === 'CONVERTIE_EN_PROJET') return { cls: 'acceptee', label: 'Convertie en projet' };
    if (s === 'ACCEPTEE') return { cls: 'acceptee', label: 'Acceptée' };
    if (s === 'REFUSEE') return { cls: 'refusee', label: 'Refusée' };
    if (s === 'REUNION_PLANIFIEE' || s === 'REUNION_FIXEE') return { cls: 'attente', label: 'Réunion planifiée' };
    return { cls: 'attente', label: 'En attente' };
  }

  return (
    <div className="client-space-layout">
      {/* ── Left Sidebar ─────────────────────────────────────── */}
      <ClientSidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onLogout={onLogout}
        mobileOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* ── Main Content ─────────────────────────────────────── */}
      <div className="client-space-main">
        {/* ── Topbar ────────────────────────────────────────── */}
        <header className="client-topbar">
          <div className="client-topbar-left">
            <button
              type="button"
              className="client-topbar-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Ouvrir le menu"
            >
              <Icon name="menu" size={20} />
            </button>
            <div className="client-topbar-breadcrumb">
              {selectedProject ? (
                <>
                  <button
                    type="button"
                    className="client-crumb-link"
                    onClick={() => {
                      setSelectedProject(null);
                      fetchClientProjects();
                    }}
                  >
                    Mes Projets
                  </button>
                  <span className="client-crumb-sep">&gt;</span>
                  <span className="client-crumb-current">{selectedProject.nom}</span>
                </>
              ) : (
                <>
                  <span className="client-crumb-root">Espace Client</span>
                  <span className="client-crumb-sep">&gt;</span>
                  <span className="client-crumb-current">
                    {activeTab === 'projets' && 'Projets'}
                    {activeTab === 'reunions' && 'Réunions'}
                    {activeTab === 'demandes' && 'Mes demandes'}
                    {activeTab === 'documents' && 'Documents'}
                    {activeTab === 'overview' && "Vue d'ensemble"}
                    {(activeTab === 'profil' || activeTab === 'settings') && 'Profil'}
                    {activeTab === 'ajout' && "Nouvelle demande"}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="client-topbar-actions">
            <div className="client-search-box">
              <Icon name="search" size={15} />
              <input
                type="text"
                placeholder="Rechercher dans CBE..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <span className="client-search-badge">⌘ K</span>
            </div>

            <div className="client-notif-wrap" ref={notifRef}>
              <button
                type="button"
                className="client-btn-notification"
                title="Notifications"
                onClick={() => setNotifOpen((prev) => !prev)}
              >
                <Icon name="bell" size={18} />
                {notifications.length > 0 && <span className="client-notif-dot" />}
              </button>
              {notifOpen && (
                <div className="client-notif-panel">
                  <div className="client-notif-panel-head">Notifications</div>
                  {notifications.length === 0 ? (
                    <p className="client-notif-empty">Aucune notification pour le moment.</p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        className="client-notif-item"
                        onClick={() => openNotification(n)}
                      >
                        <strong>{n.titre}</strong>
                        <span>{n.message}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="client-profile-dropdown-wrapper" ref={userMenuRef}>
              <button
                type="button"
                className="client-profile-trigger"
                onClick={() => setUserMenuOpen((prev) => !prev)}
              >
                <div className="client-user-avatar-circle">{clientInitials}</div>
                <div className="client-user-info-text">
                  <span className="client-user-fullname">{clientFullName}</span>
                  <span className="client-user-subrole">Client</span>
                </div>
                <Icon name="chevron" size={14} />
              </button>

              {userMenuOpen && (
                <div className="client-user-menu">
                  <button
                    type="button"
                    className="client-menu-item"
                    onClick={() => { setActiveTab('profil'); setUserMenuOpen(false); }}
                  >
                    <Icon name="user" size={15} />
                    <span>Mon profil</span>
                  </button>
                  <button
                    type="button"
                    className="client-menu-item"
                    onClick={() => { setActiveTab('projets'); setUserMenuOpen(false); }}
                  >
                    <Icon name="folder" size={15} />
                    <span>Mes projets</span>
                  </button>
                  <hr style={{ margin: '4px 0', border: 'none', borderTop: '1px solid #f1f5f9' }} />
                  <button type="button" className="client-menu-item logout" onClick={onLogout}>
                    <Icon name="logout" size={15} />
                    <span>Se déconnecter</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* ── Content ───────────────────────────────────────── */}
        <main className="client-content-view">
          {selectedProject ? (
            <ClientProjectDetail
              project={selectedProject}
              currentUser={user}
              onBack={() => {
                setSelectedProject(null);
                fetchClientProjects();
              }}
              onProjectUpdated={handleProjectUpdated}
              onEvolutionCreated={fetchClientDemandes}
            />
          ) : (
            <>

              {/* ====================================================
              TAB: PROJETS
              ==================================================== */}
              {activeTab === 'projets' && (
                <>
                  <div className="client-category-tag">PORTEFEUILLE</div>
                  <div className="client-page-header-row">
                    <div>
                      <h1 className="client-page-title">Mes Projets</h1>
                      <p className="client-page-subtitle">
                        Suivez l'avancement de vos projets et validez les étapes qui vous sont soumises.
                      </p>
                    </div>
                    <button type="button" className="client-btn-primary" onClick={() => openNewProjectRequest('projets')}>
                      <Icon name="plus" size={16} />
                      <span>Demander un projet</span>
                    </button>
                  </div>

                  {/* Filter bar */}
                  <div className="client-filter-bar">
                    <div className="client-filter-left">
                      <div className="client-filter-search-input">
                        <Icon name="search" size={15} />
                        <input
                          type="text"
                          placeholder="Rechercher..."
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="client-filter-right" ref={filterRef}>
                      <button
                        type="button"
                        className="client-btn-filter"
                        onClick={() => setShowFilterMenu((prev) => !prev)}
                      >
                        <Icon name="filter" size={15} />
                        <span>Filtres {statusFilter !== 'Tous' && `(${statusFilter})`}</span>
                      </button>

                      {showFilterMenu && (
                        <div className="client-filter-dropdown-menu">
                          {['Tous', 'Actif', 'En pause', 'Archivé'].map((status) => (
                            <button
                              key={status}
                              type="button"
                              className={`client-filter-option ${statusFilter === status ? 'active' : ''}`}
                              onClick={() => { setStatusFilter(status); setShowFilterMenu(false); }}
                            >
                              {status}
                            </button>
                          ))}
                        </div>
                      )}

                      <button type="button" className="client-btn-filter" onClick={handleExportCSV} title="Exporter CSV">
                        <Icon name="download" size={15} />
                        <span>Exporter</span>
                      </button>

                      <div className="client-view-toggle">
                        <button
                          type="button"
                          className={`client-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
                          onClick={() => setViewMode('grid')}
                          title="Vue grille"
                        >
                          <Icon name="grid" size={15} />
                        </button>
                        <button
                          type="button"
                          className={`client-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                          onClick={() => setViewMode('list')}
                          title="Vue liste"
                        >
                          <Icon name="menu" size={15} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Projects grid / empty state */}
                  {loading ? (
                    <div className="client-loading-state">
                      <div className="client-loading-spinner" />
                      <span>Chargement de vos projets...</span>
                    </div>
                  ) : filteredProjects.length > 0 ? (
                    <div className={viewMode === 'list' ? 'client-projects-list' : 'client-projects-cards-grid'}>
                      {filteredProjects.map((p) => {
                        const initial = (p.nom?.[0] || 'P').toUpperCase();
                        const { cls: statusClass, label: statusLabel } = getStatusBadge(p.statut);
                        const av = avatarColor(p.nom);

                        return (
                          <div
                            key={p.id}
                            className="client-project-figma-card"
                            onClick={() => setSelectedProject(p)}
                          >
                            <div className="client-prj-card-top">
                              <div className="client-prj-card-initial" style={{ backgroundColor: av.bg, color: av.color }}>
                                {initial}
                              </div>
                              <span className={`client-prj-status-badge ${statusClass}`}>{statusLabel}</span>
                            </div>

                            <div className="client-prj-card-code">{p.code || `PRJ - 00${p.id}`}</div>
                            <h3 className="client-prj-card-title">{p.nom}</h3>
                            <div className="client-prj-card-company">
                              <Icon name="building" size={14} />
                              <span>{p.clientNom || user?.raisonSociale || '—'}</span>
                            </div>

                            <div className="client-prj-card-meta-row">
                              <div className="client-prj-meta-col">
                                <span>Manager</span>
                                <span>{p.managerNom || '—'}</span>
                              </div>
                              <div className="client-prj-meta-col">
                                <span>Échéance</span>
                                <span>{p.dateEcheance || '—'}</span>
                              </div>
                            </div>

                            <div className="client-prj-card-progress">
                              <div className="client-prj-card-progress-head">
                                <span>Avancement global</span>
                                <strong>{p.avancement || 0}%</strong>
                              </div>
                              <div className="client-progress-track">
                                <div
                                  className="client-progress-fill"
                                  style={{ width: `${Math.min(100, Math.max(0, p.avancement || 0))}%` }}
                                />
                              </div>
                            </div>

                            <div className="client-prj-card-footer">
                              <div className="client-prj-footer-left">
                                <div className="client-prj-footer-item">
                                  <Icon name="folder" size={14} />
                                  <span>Accéder au projet</span>
                                </div>
                              </div>
                              <span className="client-prj-footer-arrow">
                                <Icon name="arrow" size={14} />
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : search !== '' || statusFilter !== 'Tous' ? (
                    <div className="client-empty-state">
                      <div className="client-empty-icon">
                        <Icon name="search" size={36} />
                      </div>
                      <h4>Aucun résultat</h4>
                      <p>Aucun projet ne correspond à vos critères de recherche.</p>
                      <button
                        type="button"
                        className="client-btn-filter"
                        onClick={() => { setSearch(''); setStatusFilter('Tous'); }}
                      >
                        Réinitialiser les filtres
                      </button>
                    </div>
                  ) : (
                    <div className="client-empty-state">
                      <div className="client-empty-icon">
                        <Icon name="folder" size={36} />
                      </div>
                      <h4>Aucun projet actif</h4>
                      <p>
                        Votre manager CBE créera votre espace projet dès le démarrage de votre mission.<br />
                        Vous pouvez également soumettre une demande d'accompagnement.
                      </p>
                      <button type="button" className="client-btn-primary" onClick={() => openNewProjectRequest('projets')}>
                        <Icon name="plus" size={15} />
                        <span>Soumettre une demande</span>
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* ====================================================
              TAB: RÉUNIONS
              ==================================================== */}
              {activeTab === 'reunions' && (
                <>
                  <div className="client-category-tag">CALENDRIER</div>
                  <div className="client-page-header-row">
                    <div>
                      <h1 className="client-page-title">Réunions</h1>
                      <p className="client-page-subtitle">
                        Planifiez et centralisez les échanges avec votre équipe CBE.
                      </p>
                    </div>
                    <button type="button" className="client-btn-primary" onClick={() => setIsMeetingModalOpen(true)}>
                      <Icon name="plus" size={16} />
                      <span>Planifier une réunion</span>
                    </button>
                  </div>

                  {/* Weekly date strip — dynamic based on real calendar */}
                  <div className="client-week-strip">
                    <button
                      type="button"
                      className="client-week-arrow-btn"
                      onClick={() => {
                        const d = new Date(calYear, calMonth, selectedDayNum - 7);
                        setCalYear(d.getFullYear());
                        setCalMonth(d.getMonth());
                        setSelectedDayNum(d.getDate());
                      }}
                    >
                      &lt;
                    </button>

                    <div className="client-week-days">
                      {Array.from({ length: 7 }, (_, i) => {
                        const d = new Date(calYear, calMonth, selectedDayNum - 3 + i);
                        const dayNames = ['DIM', 'LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM'];
                        return {
                          dayName: dayNames[d.getDay()],
                          num: d.getDate(),
                          fullDate: d,
                        };
                      }).map((item) => (
                        <div
                          key={item.num + '-' + item.fullDate.getMonth()}
                          className={`client-week-day-item ${selectedDayNum === item.num && item.fullDate.getMonth() === calMonth ? 'active' : ''}`}
                          onClick={() => { setSelectedDayNum(item.num); setCalYear(item.fullDate.getFullYear()); setCalMonth(item.fullDate.getMonth()); }}
                        >
                          <span className="client-week-day-label">{item.dayName}</span>
                          <span className="client-week-day-num">{item.num}</span>
                          {selectedDayNum === item.num && item.fullDate.getMonth() === calMonth && (
                            <span className="client-week-day-dot" />
                          )}
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="client-week-arrow-btn"
                      onClick={() => {
                        const d = new Date(calYear, calMonth, selectedDayNum + 7);
                        setCalYear(d.getFullYear());
                        setCalMonth(d.getMonth());
                        setSelectedDayNum(d.getDate());
                      }}
                    >
                      &gt;
                    </button>
                  </div>

                  {/* Meetings list + mini calendar */}
                  <div className="client-reunions-two-cols">
                    {/* Left: Meetings list */}
                    <div className="client-upcoming-box">
                      <div className="client-upcoming-title">À venir</div>

                      {reunionsLoading ? (
                        <div className="client-loading-state">
                          <div className="client-loading-spinner" />
                          <span>Chargement...</span>
                        </div>
                      ) : reunions.length > 0 ? (
                        <div className="client-meetings-list">
                          {reunions.map((reu) => (
                            <div key={reu.id} className="client-meeting-item-card">
                              <div className="client-meeting-left">
                                <div className="client-meeting-date-box">
                                  <span className="client-meeting-day-num">{reu.day}</span>
                                  <span className="client-meeting-month-name">{reu.month}</span>
                                </div>
                                <div className="client-meeting-details">
                                  <span className="client-meeting-time">{reu.time}</span>
                                  <h4 className="client-meeting-titre">{reu.titre}</h4>
                                  <span className="client-meeting-sub">{reu.subtitle}</span>
                                  <div className="client-meeting-attendee-tag">
                                    <span>Avec</span>
                                    <div className="client-attendee-circle">{reu.participantInit}</div>
                                    <strong>{reu.participantNom}</strong>
                                  </div>
                                </div>
                              </div>

                              <div className="client-meeting-right">
                                <span className={`client-meeting-status-pill ${reu.maReponse === 'ACCEPTE' || reu.statut === 'CONFIRMEE' ? 'confirmee' : reu.maReponse === 'REFUSE' ? 'refusee' : 'enattente'}`}>
                                  {reu.maReponse === 'ACCEPTE'
                                    ? '• Acceptée'
                                    : reu.maReponse === 'REFUSE'
                                      ? '• Refusée'
                                      : '• En attente'}
                                </span>
                                {(!reu.maReponse || reu.maReponse === 'EN_ATTENTE') && reu.statut !== 'ANNULEE' && (
                                  <div className="client-rsvp-actions">
                                    <button type="button" className="client-rsvp-accept" onClick={() => handleRespondMeeting(reu.id, 'ACCEPTE')}>
                                      Accepter
                                    </button>
                                    <button type="button" className="client-rsvp-refuse" onClick={() => handleRespondMeeting(reu.id, 'REFUSE')}>
                                      Refuser
                                    </button>
                                  </div>
                                )}
                                {reu.lienVisio && (
                                  <a
                                    href={reu.lienVisio}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="client-btn-filter"
                                    style={{ padding: '6px 12px', fontSize: '12px', textDecoration: 'none' }}
                                  >
                                    Rejoindre visio
                                  </a>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="client-empty-state" style={{ padding: '40px 20px' }}>
                          <div className="client-empty-icon">
                            <Icon name="calendar" size={32} />
                          </div>
                          <h4>Aucune réunion planifiée</h4>
                          <p>Planifiez un échange avec votre manager CBE en cliquant sur le bouton ci-dessus.</p>
                        </div>
                      )}
                    </div>

                    {/* Right: Dynamic mini calendar */}
                    <div className="client-mini-calendar-card">
                      <div className="client-mini-cal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <button
                          type="button"
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: '16px', padding: '0 4px' }}
                          onClick={() => {
                            const d = new Date(calYear, calMonth - 1, 1);
                            setCalYear(d.getFullYear());
                            setCalMonth(d.getMonth());
                          }}
                        >
                          ‹
                        </button>
                        <span style={{ fontWeight: 700, fontSize: '13px', textTransform: 'capitalize' }}>
                          {calMonthLabel}
                        </span>
                        <button
                          type="button"
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: '16px', padding: '0 4px' }}
                          onClick={() => {
                            const d = new Date(calYear, calMonth + 1, 1);
                            setCalYear(d.getFullYear());
                            setCalMonth(d.getMonth());
                          }}
                        >
                          ›
                        </button>
                      </div>

                      <div className="client-mini-cal-weekdays">
                        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
                          <span key={i}>{d}</span>
                        ))}
                      </div>

                      <div className="client-mini-cal-grid">
                        {calendarDays.map((cell, i) => {
                          const isToday =
                            !cell.otherMonth &&
                            cell.day === today.getDate() &&
                            calYear === today.getFullYear() &&
                            calMonth === today.getMonth();
                          const hasMeeting = !cell.otherMonth && meetingDays.has(cell.day);
                          return (
                            <div
                              key={i}
                              className={`client-mini-cal-cell${cell.otherMonth ? ' other-month' : ''}${isToday ? ' active' : ''}`}
                              style={hasMeeting && !isToday ? { fontWeight: 700, color: '#0284c7', position: 'relative' } : {}}
                              title={hasMeeting ? 'Réunion ce jour' : undefined}
                            >
                              {cell.day}
                              {hasMeeting && !cell.otherMonth && (
                                <span style={{
                                  position: 'absolute', bottom: '2px', left: '50%',
                                  transform: 'translateX(-50%)',
                                  width: '4px', height: '4px', borderRadius: '50%',
                                  background: '#0284c7', display: 'block'
                                }} />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="client-mini-cal-legend">
                        <div className="client-cal-legend-item">
                          <span className="client-legend-dot blue" />
                          <span>Réunion planifiée</span>
                        </div>
                        <div className="client-cal-legend-item">
                          <span className="client-legend-dot cyan" />
                          <span>Aujourd'hui</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* ====================================================
              TAB: DEMANDES
              ==================================================== */}
              {activeTab === 'demandes' && (
                <>
                  <div className="client-category-tag">SUIVI</div>
                  <div className="client-page-header-row">
                    <div>
                      <h1 className="client-page-title">Mes demandes</h1>
                      <p className="client-page-subtitle">
                        Suivez les demandes d'accompagnement transmises à votre équipe CBE.
                      </p>
                    </div>
                    <button type="button" className="client-btn-primary" onClick={() => openNewProjectRequest('demandes')}>
                      <Icon name="plus" size={16} />
                      <span>Nouvelle demande</span>
                    </button>
                  </div>

                  {demandesLoading ? (
                    <div className="client-loading-state">
                      <div className="client-loading-spinner" />
                      <span>Chargement de vos demandes...</span>
                    </div>
                  ) : demandes.length === 0 ? (
                    <div className="client-empty-state">
                      <div className="client-empty-icon">
                        <Icon name="send" size={36} />
                      </div>
                      <h4>Aucune demande</h4>
                      <p>Soumettez une demande d'accompagnement pour qu'elle apparaisse ici et dans l'espace admin CBE.</p>
                      <button type="button" className="client-btn-primary" onClick={() => openNewProjectRequest('demandes')}>
                        <Icon name="plus" size={15} />
                        <span>Soumettre une demande</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Filtres par type et par statut */}
                      <div className="client-demandes-filters">
                        <select
                          className="client-form-select"
                          value={demandeTypeFilter}
                          onChange={(e) => setDemandeTypeFilter(e.target.value)}
                          aria-label="Filtrer par type"
                        >
                          <option value="TOUS">Tous les types</option>
                          <option value="NOUVEAU_PROJET">Demande de projet</option>
                          <option value="EVOLUTION">Demande d'évolution</option>
                        </select>
                        <select
                          className="client-form-select"
                          value={demandeStatusFilter}
                          onChange={(e) => setDemandeStatusFilter(e.target.value)}
                          aria-label="Filtrer par statut"
                        >
                          <option value="TOUS">Tous les statuts</option>
                          <option value="EN_ATTENTE">En attente</option>
                          <option value="ACCEPTEE">Acceptée</option>
                          <option value="REUNION_PLANIFIEE">Réunion planifiée</option>
                          <option value="REFUSEE">Refusée</option>
                          <option value="CONVERTIE_EN_PROJET">Convertie en projet</option>
                        </select>
                      </div>

                      {filteredDemandes.length === 0 ? (
                        <div className="client-empty-state">
                          <div className="client-empty-icon">
                            <Icon name="filter" size={36} />
                          </div>
                          <h4>Aucun résultat</h4>
                          <p>Aucune demande ne correspond à ces filtres.</p>
                          <button
                            type="button"
                            className="client-btn-filter"
                            onClick={() => { setDemandeTypeFilter('TOUS'); setDemandeStatusFilter('TOUS'); }}
                          >
                            Réinitialiser les filtres
                          </button>
                        </div>
                      ) : (
                        <div className="client-demandes-list">
                          {filteredDemandes.map((d) => {
                            const st = getDemandeStatus(d.statut);
                            const statut = (d.statut || '').toUpperCase();
                            const isConvertie = statut === 'CONVERTIE' || statut === 'CONVERTIE_EN_PROJET';
                            const expanded = expandedDemandeId === d.id;
                            return (
                              <div key={d.id} className="client-demande-card">
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <span className="client-demande-type">{demandeTypeLabel(d.type)}</span>
                                  <h3>{d.titre}</h3>

                                  {expanded && (
                                    <>
                                      {d.description && <p className="client-demande-desc">{d.description}</p>}
                                      <span className="client-demande-meta">
                                        {d.createdAt ? `Envoyée le ${new Date(d.createdAt).toLocaleDateString('fr-FR')}` : ''}
                                        {d.echeanceSouhaitee ? ` · Échéance souhaitée ${d.echeanceSouhaitee}` : ''}
                                      </span>
                                      {statut === 'REFUSEE' && d.commentaire && (
                                        <p className="client-demande-desc"><strong>Motif du refus :</strong> {d.commentaire}</p>
                                      )}
                                      {d.reunionTitre && (
                                        <p className="client-demande-desc">
                                          <strong>Réunion :</strong> {d.reunionTitre}
                                          {d.reunionDateDebut ? ` · ${new Date(d.reunionDateDebut).toLocaleString('fr-FR')}` : ''}
                                        </p>
                                      )}
                                      {isConvertie && d.projetCreeNom && (
                                        <p className="client-demande-desc">
                                          <strong>Projet créé :</strong> {d.projetCreeCode ? `[${d.projetCreeCode}] ` : ''}{d.projetCreeNom}
                                        </p>
                                      )}
                                    </>
                                  )}
                                </div>

                                <div className="client-demande-side">
                                  <span className={`client-demande-status ${st.cls}`}>{st.label}</span>
                                  <button
                                    type="button"
                                    className="client-btn-filter"
                                    onClick={() => setExpandedDemandeId(expanded ? null : d.id)}
                                  >
                                    {expanded ? 'Masquer' : 'Détail'}
                                  </button>
                                  {isConvertie && d.projetCreeId && (
                                    <button
                                      type="button"
                                      className="client-btn-filter"
                                      onClick={() => setSelectedProject({
                                        id: d.projetCreeId,
                                        nom: d.projetCreeNom,
                                        code: d.projetCreeCode,
                                      })}
                                    >
                                      Voir le projet
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}

              {/* ====================================================
              TAB: DEMANDE D'AJOUT (Remplace Tâches)
              ==================================================== */}
              {activeTab === 'ajout' && (
                <>
                  <div className="client-category-tag">COLLABORATION</div>
                  <div className="client-page-header-row">
                    <div>
                      <h1 className="client-page-title">Nouvelle demande</h1>
                      <p className="client-page-subtitle">
                        Décrivez le nouveau projet que vous souhaitez confier à l'équipe CBE.
                      </p>
                    </div>
                  </div>

                  <ClientAddRequestForm
                    onCreated={() => {
                      fetchClientDemandes();
                      fetchClientProjects();
                      setActiveTab('demandes');
                    }}
                    onCancel={() => setActiveTab(ajoutOrigin)}
                  />
                </>
              )}

              {/* ====================================================
              TAB: DOCUMENTS
              ==================================================== */}
              {activeTab === 'documents' && (
                <>
                  <div className="client-category-tag">ESPACE DOCUMENTAIRE</div>
                  <div className="client-page-header-row">
                    <div>
                      <h1 className="client-page-title">Mes documents</h1>
                      <p className="client-page-subtitle">
                        Consultez les fichiers de vos projets. Le dépôt se fait depuis le détail d’un projet.
                      </p>
                    </div>
                  </div>

                  {documentsLoading ? (
                    <div className="client-loading-state">
                      <div className="client-loading-spinner" />
                      <span>Chargement des documents...</span>
                    </div>
                  ) : documents.length > 0 ? (
                    <div className="client-docs-list">
                      {documents.map((doc) => (
                        <div key={doc.id} className="client-doc-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                            <div className="client-doc-icon" style={{ background: '#eff6ff', color: '#0284c7', width: '38px', height: '38px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Icon name="file" size={20} />
                            </div>
                            <div className="client-doc-info">
                              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#0f172a' }}>
                                {doc.nom || doc.titre || 'Document'}
                              </h3>
                              <span style={{ fontSize: '12px', color: '#64748b' }}>
                                {doc.projetNom ? `Projet : ${doc.projetNom}` : ''}
                              </span>
                            </div>
                          </div>
                          <button type="button" className="client-btn-filter" onClick={() => handleDownloadDocument(doc)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <Icon name="download" size={14} />
                            <span>Télécharger</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="client-empty-state">
                      <div className="client-empty-icon">
                        <Icon name="file" size={36} />
                      </div>
                      <h4>Aucun document</h4>
                      <p>Les fichiers déposés sur vos projets apparaîtront ici.</p>
                    </div>
                  )}
                </>
              )}

              {/* ====================================================
              TAB: VUE D'ENSEMBLE
              ==================================================== */}
              {activeTab === 'overview' && (
                <>
                  <div className="client-welcome-hero">
                    <div>
                      <h2>Bienvenue, {clientFullName} 👋</h2>
                      <p>
                        Suivez en temps réel vos projets, validez les étapes qui vous sont soumises
                        et collaborez en toute sécurité avec votre équipe CBE dédiée.
                      </p>
                    </div>
                    <div className="client-welcome-shield">
                      <Icon name="shield" size={16} />
                      <span>Espace client sécurisé</span>
                    </div>
                  </div>

                  {/* KPI cards */}
                  <div className="client-kpi-grid">
                    <div className="client-kpi-card">
                      <div className="client-kpi-icon-wrap" style={{ backgroundColor: '#eff6ff', color: '#0284c7' }}>
                        <Icon name="folder" size={20} />
                      </div>
                      <div>
                        <div className="client-kpi-val">{projects.length}</div>
                        <div className="client-kpi-lbl">Projets suivis</div>
                      </div>
                    </div>

                    <div className="client-kpi-card">
                      <div className="client-kpi-icon-wrap" style={{ backgroundColor: '#fffbeb', color: '#d97706' }}>
                        <Icon name="check" size={20} />
                      </div>
                      <div>
                        <div className="client-kpi-val">{stepsToValidate}</div>
                        <div className="client-kpi-lbl">
                          Étape{stepsToValidate !== 1 ? 's' : ''} à valider
                        </div>
                      </div>
                    </div>

                    <div className="client-kpi-card">
                      <div className="client-kpi-icon-wrap" style={{ backgroundColor: '#ecfdf5', color: '#059669' }}>
                        <Icon name="calendar" size={20} />
                      </div>
                      <div>
                        <div className="client-kpi-val">{reunions.length}</div>
                        <div className="client-kpi-lbl">Réunions prévues</div>
                      </div>
                    </div>

                    <div className="client-kpi-card">
                      <div className="client-kpi-icon-wrap" style={{ backgroundColor: '#f5f3ff', color: '#7c3aed' }}>
                        <Icon name="file" size={20} />
                      </div>
                      <div>
                        <div className="client-kpi-val">
                          {projects.filter((p) => ['ACTIF', 'EN_COURS'].includes((p.statut || '').toUpperCase())).length}
                        </div>
                        <div className="client-kpi-lbl">Projets en cours</div>
                      </div>
                    </div>
                  </div>

                  {/* Quick access: recent projects + upcoming meetings */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '24px' }}>
                    {/* Recent projects */}
                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                        <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0 }}>Projets récents</h3>
                        <button
                          type="button"
                          style={{ border: 'none', background: 'transparent', color: '#0284c7', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
                          onClick={() => setActiveTab('projets')}
                        >
                          Voir tout &rarr;
                        </button>
                      </div>

                      {loading ? (
                        <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>Chargement...</div>
                      ) : projects.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {projects.slice(0, 3).map((p) => {
                            const { label } = getStatusBadge(p.statut);
                            return (
                              <div
                                key={p.id}
                                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', border: '1px solid #f1f5f9', borderRadius: '8px', cursor: 'pointer' }}
                                onClick={() => setSelectedProject(p)}
                              >
                                <div>
                                  <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>{p.nom}</strong>
                                  <div style={{ fontSize: '12px', color: '#64748b' }}>Manager : {p.managerNom || '—'}</div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <span style={{ fontSize: '12px', color: '#0284c7', fontWeight: 700 }}>{p.avancement || 0}%</span>
                                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>{label}</div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: '13px', padding: '20px 0' }}>
                          Aucun projet rattaché à votre compte.
                        </div>
                      )}
                    </div>

                    {/* Upcoming meetings */}
                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                        <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0 }}>Prochains rendez-vous</h3>
                        <button
                          type="button"
                          style={{ border: 'none', background: 'transparent', color: '#0284c7', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
                          onClick={() => setActiveTab('reunions')}
                        >
                          Calendrier &rarr;
                        </button>
                      </div>

                      {reunionsLoading ? (
                        <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>Chargement...</div>
                      ) : reunions.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {reunions.slice(0, 3).map((r) => (
                            <div
                              key={r.id}
                              style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px', border: '1px solid #f1f5f9', borderRadius: '8px' }}
                            >
                              <div style={{ width: '40px', height: '40px', borderRadius: '8px', background: '#eff6ff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#0284c7', flexShrink: 0 }}>
                                <strong style={{ fontSize: '14px', lineHeight: 1 }}>{r.day}</strong>
                                <span style={{ fontSize: '8px', fontWeight: 700 }}>{r.month}</span>
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: '13px', fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.titre}</div>
                                <div style={{ fontSize: '11.5px', color: '#64748b' }}>{r.time}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: '13px', padding: '20px 0' }}>
                          Aucune réunion planifiée.
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* ====================================================
              TAB: PARAMÈTRES
              ==================================================== */}
              {(activeTab === 'profil' || activeTab === 'settings') && (
                <div style={{ maxWidth: '720px' }}>
                  <div className="client-category-tag">COMPTE &amp; SÉCURITÉ</div>
                  <h1 className="client-page-title" style={{ marginBottom: '20px' }}>Mon Profil</h1>
                  {settingsMessage && <div className="client-settings-ok">{settingsMessage}</div>}

                  <form onSubmit={handleSaveProfile} style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '24px', marginBottom: '20px' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: 700, margin: '0 0 16px 0', color: '#0f172a' }}>
                      Informations personnelles
                    </h3>
                    <p style={{ fontSize: '13px', color: '#64748b', margin: '-10px 0 16px 0' }}>Les champs définis par l’administrateur (email, entreprise, rôle) sont en lecture seule.</p>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                      <div className="client-form-group">
                        <label className="client-form-label">Prénom</label>
                        <input
                          type="text"
                          className="client-form-input"
                          value={profileData.prenom}
                          onChange={(e) => setProfileData({ ...profileData, prenom: e.target.value })}
                          required
                        />
                      </div>
                      <div className="client-form-group">
                        <label className="client-form-label">Nom</label>
                        <input
                          type="text"
                          className="client-form-input"
                          value={profileData.nom}
                          onChange={(e) => setProfileData({ ...profileData, nom: e.target.value })}
                          required
                        />
                      </div>
                      <div className="client-form-group">
                        <label className="client-form-label">Téléphone</label>
                        <input
                          type="text"
                          className="client-form-input"
                          value={profileData.telephone}
                          onChange={(e) => setProfileData({ ...profileData, telephone: e.target.value })}
                        />
                      </div>
                      <div className="client-form-group">
                        <label className="client-form-label">Adresse email</label>
                        <input type="email" className="client-form-input" value={user?.email || '—'} readOnly />
                      </div>
                      <div className="client-form-group">
                        <label className="client-form-label">Entreprise / Organisation</label>
                        <input
                          type="text"
                          className="client-form-input"
                          value={user?.raisonSociale || user?.nomEntreprise || '—'}
                          readOnly
                        />
                      </div>
                      <div className="client-form-group">
                        <label className="client-form-label">Rôle</label>
                        <input type="text" className="client-form-input" value="CLIENT TITULAIRE" readOnly />
                      </div>
                    </div>
                    <button type="submit" className="client-btn-primary" disabled={savingProfile} style={{ marginTop: 8 }}>
                      {savingProfile ? 'Enregistrement...' : 'Enregistrer le profil'}
                    </button>
                  </form>

                  <form onSubmit={handleChangePassword} style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '24px' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: 700, margin: '0 0 8px 0', color: '#0f172a' }}>
                      Sécurité &amp; Accès
                    </h3>
                    <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 16px 0' }}>
                      Le mot de passe doit contenir au moins 8 caractères.
                    </p>
                    <div className="client-form-group">
                      <label className="client-form-label">Mot de passe actuel</label>
                      <input
                        type="password"
                        className="client-form-input"
                        value={passwordData.motDePasseActuel}
                        onChange={(e) => setPasswordData({ ...passwordData, motDePasseActuel: e.target.value })}
                        required
                      />
                    </div>
                    <div className="client-form-group">
                      <label className="client-form-label">Nouveau mot de passe</label>
                      <input
                        type="password"
                        className="client-form-input"
                        value={passwordData.nouveauMotDePasse}
                        onChange={(e) => setPasswordData({ ...passwordData, nouveauMotDePasse: e.target.value })}
                        minLength={8}
                        required
                      />
                    </div>
                    <div className="client-form-group">
                      <label className="client-form-label">Confirmation</label>
                      <input
                        type="password"
                        className="client-form-input"
                        value={passwordData.confirmation}
                        onChange={(e) => setPasswordData({ ...passwordData, confirmation: e.target.value })}
                        minLength={8}
                        required
                      />
                    </div>
                    <button type="submit" className="client-btn-primary" disabled={savingPassword}>
                      {savingPassword ? 'Mise à jour...' : 'Changer le mot de passe'}
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* ── Modal: Planifier une réunion ─────────────────────── */}
      {isMeetingModalOpen && (
        <div className="client-modal-backdrop" onClick={() => setIsMeetingModalOpen(false)}>
          <div className="client-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="client-modal-header">
              <h3 className="client-modal-title">Planifier une réunion d'échange</h3>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: '18px' }}
                onClick={() => setIsMeetingModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateMeeting}>
              <div className="client-modal-body">
                <div className="client-form-group">
                  <label className="client-form-label">Projet concerné *</label>
                  {projects.length === 0 ? (
                    <p style={{ fontSize: '13px', color: '#ef4444', margin: 0 }}>
                      Aucun projet disponible. Vous devez être rattaché à un projet pour planifier une réunion.
                    </p>
                  ) : (
                    <select
                      className="client-form-select"
                      value={newMeetingData.projetId}
                      onChange={(e) => setNewMeetingData({ ...newMeetingData, projetId: e.target.value })}
                      required
                    >
                      <option value="">Sélectionnez un projet...</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code ? `${p.code} - ` : ''}{p.nom}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="client-form-group">
                  <label className="client-form-label">Objet / Titre de la réunion *</label>
                  <input
                    type="text"
                    className="client-form-input"
                    placeholder="Ex : Comité de pilotage, Revue d'étape..."
                    value={newMeetingData.titre}
                    onChange={(e) => setNewMeetingData({ ...newMeetingData, titre: e.target.value })}
                    required
                  />
                </div>

                <div className="client-form-group">
                  <label className="client-form-label">Date et heure de début *</label>
                  <input
                    type="datetime-local"
                    className="client-form-input"
                    value={newMeetingData.dateDebut}
                    onChange={(e) => setNewMeetingData({ ...newMeetingData, dateDebut: e.target.value })}
                    required
                  />
                </div>

                <div className="client-form-group">
                  <label className="client-form-label">Date et heure de fin</label>
                  <input
                    type="datetime-local"
                    className="client-form-input"
                    value={newMeetingData.dateFin}
                    onChange={(e) => setNewMeetingData({ ...newMeetingData, dateFin: e.target.value })}
                  />
                </div>

                <div className="client-form-group">
                  <label className="client-form-label">Lien Visio (optionnel)</label>
                  <input
                    type="url"
                    className="client-form-input"
                    placeholder="https://meet.google.com/..."
                    value={newMeetingData.lienVisio}
                    onChange={(e) => setNewMeetingData({ ...newMeetingData, lienVisio: e.target.value })}
                  />
                </div>

                <div className="client-form-group">
                  <label className="client-form-label">Ordre du jour / Notes</label>
                  <textarea
                    className="client-form-textarea"
                    rows={3}
                    placeholder="Précisez les points à aborder avec votre manager CBE..."
                    value={newMeetingData.description}
                    onChange={(e) => setNewMeetingData({ ...newMeetingData, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="client-modal-footer">
                <button type="button" className="client-btn-secondary" onClick={() => setIsMeetingModalOpen(false)}>
                  Annuler
                </button>
                <button type="submit" className="client-btn-primary" disabled={submittingMeeting || projects.length === 0}>
                  {submittingMeeting ? 'Planification...' : 'Confirmer la réunion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
