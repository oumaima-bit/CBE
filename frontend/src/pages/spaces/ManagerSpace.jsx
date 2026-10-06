// src/pages/spaces/ManagerSpace.jsx
import React from 'react';

export default function ManagerSpace({ user, onLogout }) {
  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#ffffff', color: '#1a202c', padding: '40px', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <div style={{ maxWidth: '800px', margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '20px', marginBottom: '30px' }}>
          <div>
            <h1 style={{ fontSize: '28px', fontWeight: '700', margin: 0, color: '#1e293b' }}>Espace Manager</h1>
            <p style={{ color: '#64748b', margin: '6px 0 0 0' }}>Gestion des projets et suivi opérationnel</p>
          </div>
          <button
            onClick={onLogout}
            style={{
              padding: '10px 18px',
              backgroundColor: '#f1f5f9',
              color: '#334155',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: '500'
            }}
          >
            Se déconnecter
          </button>
        </div>

        <div style={{ backgroundColor: '#f8fafc', padding: '24px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
          <h2 style={{ fontSize: '18px', fontWeight: '600', marginBottom: '16px', color: '#334155' }}>Informations du compte</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', rowGap: '12px', fontSize: '15px' }}>
            <span style={{ color: '#64748b', fontWeight: '500' }}>Nom complet :</span>
            <span style={{ fontWeight: '600' }}>{user?.prenom} {user?.nom}</span>

            <span style={{ color: '#64748b', fontWeight: '500' }}>Email :</span>
            <span>{user?.email}</span>

            <span style={{ color: '#64748b', fontWeight: '500' }}>Rôle / Profil :</span>
            <span style={{ display: 'inline-block', backgroundColor: '#e0e7ff', color: '#4338ca', padding: '2px 10px', borderRadius: '4px', width: 'fit-content', fontWeight: '600', fontSize: '13px' }}>
              MANAGER ({user?.role || 'ENTREPRISE'})
            </span>

            {user?.nomEntreprise && (
              <>
                <span style={{ color: '#64748b', fontWeight: '500' }}>Entreprise :</span>
                <span>{user?.nomEntreprise}</span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
