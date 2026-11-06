// src/pages/spaces/ManagerSpace.jsx
import { useState } from 'react';
import AdminSidebar from '../../components/AdminSidebar';
import ManagerOverview from '../overview/ManagerOverview';
import ProjectsPage from '../projects/ProjectsPage';
import ReunionsPage from '../reunions/ReunionsPage';
import Clients from '../Clients';
import PartnersPage from '../partners/PartnersPage';
import WorkflowsPage from '../workflows/WorkflowsPage';
import DemandesPage from '../demandes/DemandesPage';
import './AdminSpace.css';

export default function ManagerSpace({ user, onLogout, defaultTab = 'overview' }) {
  const [activeTab, setActiveTab] = useState(defaultTab);
  // 'overview' | 'projets' | 'reunions' | 'clients' | 'partenaires' | 'workflows'

  return (
    <div className="admin-space-layout">
      {/* ── Sidebar gauche avec les 6 axes Manager ── */}
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLogout={onLogout}
        user={user}
      />

      {/* ── Zone principale de contenu ── */}
      <div className="admin-space-content">
        {activeTab === 'overview' && (
          <ManagerOverview
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'projets' && (
          <ProjectsPage
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'reunions' && (
          <ReunionsPage
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'demandes' && (
          <DemandesPage
            user={user}
            onLogout={onLogout}
          />
        )}

        {activeTab === 'clients' && (
          <Clients
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'partenaires' && (
          <PartnersPage
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'workflows' && (
          <WorkflowsPage
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}
      </div>
    </div>
  );
}
