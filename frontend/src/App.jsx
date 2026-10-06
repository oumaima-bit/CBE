// src/App.jsx
import { useState, useEffect, useCallback } from 'react';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import AdminSpace from './pages/spaces/AdminSpace';
import ManagerSpace from './pages/spaces/ManagerSpace';
import ClientSpace from './pages/spaces/ClientSpace';
import PartenaireSpace from './pages/spaces/PartenaireSpace';
import Icon from './components/Icon';
import './App.css';

// ── Helper to resolve the correct space view based on user role & profil ──────
export function getSpaceForUser(user) {
  if (!user) return 'home';
  
  const role = (user.role || '').toUpperCase();
  const profil = (user.profil || '').toUpperCase();

  if (profil === 'ADMIN' || (role === 'ENTREPRISE' && profil === 'ADMIN')) {
    return 'admin_space';
  }
  if (profil === 'MANAGER' || (role === 'ENTREPRISE' && profil === 'MANAGER')) {
    return 'manager_space';
  }
  if (role === 'CLIENT') {
    return 'client_space';
  }
  if (role === 'PARTENAIRE') {
    return 'partenaire_space';
  }
  return 'home';
}

function getPathForView(view) {
  switch (view) {
    case 'admin_space': return '/admin';
    case 'manager_space': return '/manager';
    case 'client_space': return '/client';
    case 'partenaire_space': return '/partenaire';
    case 'login': return '/login';
    case 'register': return '/register';
    case 'home':
    default: return '/';
  }
}

function getViewFromPath(path, user) {
  const cleanPath = path.toLowerCase().replace(/\/+$/, '') || '/';
  if (cleanPath === '/login') return 'login';
  if (cleanPath === '/register') return 'register';
  if (cleanPath === '/admin') return 'admin_space';
  if (cleanPath === '/manager') return 'manager_space';
  if (cleanPath === '/client') return 'client_space';
  if (cleanPath === '/partenaire') return 'partenaire_space';
  if (cleanPath === '/' || cleanPath === '') {
    if (user) return getSpaceForUser(user);
    return 'home';
  }
  return user ? getSpaceForUser(user) : 'home';
}

// ── Action Toast ──────────────────────────────────────────────────────────────

function ActionToast({ message, onClose }) {
  return (
    <div className="action-toast" role="status">
      <span><Icon name="check" size={17} /></span>
      <div>
        <strong>Notification</strong>
        <small>{message}</small>
      </div>
      <button onClick={onClose} aria-label="Fermer">
        <Icon name="close" size={15} />
      </button>
    </div>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const stored = localStorage.getItem('user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [view, setView] = useState(() => {
    let initialUser = null;
    try {
      const stored = localStorage.getItem('user');
      if (stored) initialUser = JSON.parse(stored);
    } catch {
      // ignore
    }
    return getViewFromPath(window.location.pathname, initialUser);
  });

  const [toast, setToast] = useState('');

  const navigateTo = useCallback((targetView) => {
    const path = getPathForView(targetView);
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setView(targetView);
  }, []);

  // Synchronise avec les boutons suivant/précédent du navigateur
  useEffect(() => {
    const onPopState = () => {
      setView(getViewFromPath(window.location.pathname, currentUser));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [currentUser]);

  // Listen for demo-action events dispatched by child components
  useEffect(() => {
    const handler = (event) => {
      setToast(event.detail);
      window.setTimeout(() => setToast(''), 3500);
    };
    window.addEventListener('cbe-demo-action', handler);
    return () => window.removeEventListener('cbe-demo-action', handler);
  }, []);

  const handleLoginSuccess = (authData) => {
    const user = authData?.user || null;
    setCurrentUser(user);
    const targetSpace = getSpaceForUser(user);
    navigateTo(targetSpace);
    setToast(`Connecté en tant que ${user?.prenom || ''} ${user?.nom || ''}`);
  };

  const handleRegisterComplete = () => {
    navigateTo('home');
    setToast('Inscription complétée avec succès !');
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setCurrentUser(null);
    navigateTo('home');
    setToast('Déconnexion effectuée');
  };

  const renderView = () => {
    switch (view) {
      case 'home':
        return (
          <Home
            currentUser={currentUser}
            onLogin={() => navigateTo('login')}
            onRegister={() => navigateTo('register')}
            onGoToSpace={() => navigateTo(getSpaceForUser(currentUser))}
            onLogout={handleLogout}
          />
        );

      case 'login':
        return (
          <Login
            onLogin={(authData) => {
              handleLoginSuccess(authData);
            }}
            onHome={() => navigateTo('home')}
            onRegister={() => navigateTo('register')}
          />
        );

      case 'register':
        return (
          <Register
            onComplete={handleRegisterComplete}
            onLogin={() => navigateTo('login')}
            onHome={() => navigateTo('home')}
          />
        );

      case 'admin_space':
        return <AdminSpace user={currentUser} onLogout={handleLogout} />;

      case 'manager_space':
        return <ManagerSpace user={currentUser} onLogout={handleLogout} />;

      case 'client_space':
        return <ClientSpace user={currentUser} onLogout={handleLogout} />;

      case 'partenaire_space':
        return <PartenaireSpace user={currentUser} onLogout={handleLogout} />;

      default:
        return (
          <Home
            currentUser={currentUser}
            onLogin={() => navigateTo('login')}
            onRegister={() => navigateTo('register')}
            onGoToSpace={() => navigateTo(getSpaceForUser(currentUser))}
            onLogout={handleLogout}
          />
        );
    }
  };

  return (
    <>
      {renderView()}
      {toast && <ActionToast message={toast} onClose={() => setToast('')} />}
    </>
  );
}
