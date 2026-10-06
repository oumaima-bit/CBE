// src/pages/Home.jsx
import { useState } from 'react';
import Icon from '../components/Icon';
import Logo from '../components/Logo';

// ── Helpers ───────────────────────────────────────────────────────────────────

function demoAction(label) {
  window.dispatchEvent(new CustomEvent('cbe-demo-action', { detail: label }));
}

function Button({ children, variant = 'primary', icon, onClick, type = 'button' }) {
  const handleClick = onClick ?? (type === 'button' ? () => demoAction(typeof children === 'string' ? children : 'Action effectuée') : undefined);
  return (
    <button type={type} className={`btn btn-${variant}`} onClick={handleClick}>
      {icon && <Icon name={icon} size={16} />}
      <span>{children}</span>
    </button>
  );
}

// ── Public Header ──────────────────────────────────────────────────────────────

function PublicHeader({ onLogin, onRegister, currentUser, onGoToSpace, onLogout }) {
  return (
    <header className="public-header">
      <button className="public-logo" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
        <Logo />
        <span>Company Business Exchange</span>
      </button>
      <nav>
        <a href="#solution">Solution</a>
        <a href="#fonctionnalites">Fonctionnalités</a>
        <a href="#espaces">Espaces</a>
        <a href="#securite">Sécurité</a>
      </nav>
      <div className="header-cta">
        {currentUser ? (
          <>
            <Button onClick={onGoToSpace}>Mon Espace</Button>
            <Button variant="ghost" onClick={onLogout}>Se déconnecter</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onLogin}>Se connecter</Button>
            <Button onClick={onRegister}>Créer un compte</Button>
          </>
        )}
      </div>
    </header>
  );
}

// ── Hero Section ───────────────────────────────────────────────────────────────

function HeroSection({ onRegister, onLogin }) {
  return (
    <section className="public-hero">
      {/* Copy */}
      <div className="hero-copy">
        <div className="hero-label">
          <span />
          PLATEFORME DE COLLABORATION B2B
        </div>
        <h1>
          Vos échanges professionnels.<br />
          <em>Unifiés, tracés, maîtrisés.</em>
        </h1>
        <p>
          CBE centralise les projets, workflows et communications entre votre entreprise,
          vos clients et vos partenaires dans des espaces sécurisés et indépendants.
        </p>
        <div className="hero-actions">
          <Button onClick={onRegister}>
            Démarrer gratuitement <Icon name="arrow" size={15} />
          </Button>
          <Button variant="secondary" onClick={onLogin}>Découvrir la plateforme</Button>
        </div>
        <div className="hero-proof">
          <span><Icon name="check" size={14} /> Sans carte bancaire</span>
          <span><Icon name="check" size={14} /> Configuration immédiate</span>
          <span><Icon name="shield" size={14} /> Données sécurisées</span>
        </div>
      </div>

      {/* Visual */}
      <div className="hero-visual">
        <img
          src="https://images.unsplash.com/photo-1522071820081-009f0129c71c?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=1200"
          alt="Équipe professionnelle collaborant autour d'un projet"
        />
        <div className="visual-overlay" />

        {/* Floating card – project */}
        <div className="floating-card fc-project">
          <span className="project-mark mark-blue">M</span>
          <div>
            <small>PROJET EN COURS</small>
            <strong>Migration Cloud</strong>
            <span className="progress"><i style={{ width: '72%' }} /></span>
          </div>
          <b>72%</b>
        </div>

        {/* Floating card – validation */}
        <div className="floating-card fc-validation">
          <span><Icon name="check" size={16} /></span>
          <div>
            <strong>Étape validée</strong>
            <small>Recette fonctionnelle · à l'instant</small>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Trust Strip ────────────────────────────────────────────────────────────────

function TrustStrip() {
  return (
    <section className="trust-strip">
      <span>UNE PLATEFORME POUR TOUT VOTRE ÉCOSYSTÈME</span>
      <div>
        <strong>Entreprise</strong>
        <i />
        <strong>Clients</strong>
        <i />
        <strong>Partenaires</strong>
        <i />
        <strong>Managers</strong>
      </div>
    </section>
  );
}

// ── Solution Section ───────────────────────────────────────────────────────────

const solutionItems = [
  { num: '01', title: 'Structurez vos projets', desc: 'Un espace isolé pour chaque client' },
  { num: '02', title: 'Séparez les volets', desc: 'Client et partenaires indépendants' },
  { num: '03', title: 'Suivez chaque décision', desc: 'Une traçabilité nominative' },
];

function SolutionSection() {
  const [active, setActive] = useState(0);

  return (
    <section className="public-section solution-section" id="solution">
      <div className="section-intro">
        <span>UNE VISION À 360°</span>
        <h2>Un seul espace pour chaque relation projet</h2>
        <p>
          Remplacez la dispersion des emails, fichiers et réunions par une source
          d'information structurée et fiable.
        </p>
      </div>

      <div className="solution-layout">
        {/* Nav */}
        <div className="solution-nav">
          {solutionItems.map((item, i) => (
            <button
              key={item.num}
              className={active === i ? 'active' : ''}
              onClick={() => setActive(i)}
            >
              <span>{item.num}</span>
              <div>
                <strong>{item.title}</strong>
                <small>{item.desc}</small>
              </div>
            </button>
          ))}
        </div>

        {/* Product preview mockup */}
        <div className="product-preview">
          <div className="preview-top">
            <Logo />
            <span /><span /><span />
          </div>
          <div className="preview-body">
            <aside>
              <i /><i /><i /><i /><i />
            </aside>
            <div>
              <span className="preview-eyebrow" />
              <h3>Vue d'ensemble</h3>
              <div className="preview-stats">
                <i /><i /><i /><i />
              </div>
              <div className="preview-panels">
                <span /><span />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Feature Section ────────────────────────────────────────────────────────────

const features = [
  { icon: 'workflow', title: 'Workflows indépendants', text: 'Pilotez chaque volet client ou partenaire avec ses propres étapes et validations.' },
  { icon: 'message', title: 'Échanges centralisés', text: 'Conservez messages, décisions et pièces jointes dans leur contexte projet.' },
  { icon: 'shield', title: 'Traçabilité complète', text: 'Identifiez chaque action, chaque auteur et chaque événement important.' },
  { icon: 'chart', title: 'Pilotage en temps réel', text: 'Visualisez les priorités, retards et progrès depuis un tableau de bord unique.' },
  { icon: 'calendar', title: 'Réunions maîtrisées', text: 'Planifiez les rendez-vous, invitations, rappels et comptes rendus.' },
  { icon: 'file', title: 'Documents organisés', text: 'Classez les livrables par projet et volet avec un accès strictement contrôlé.' },
];

function FeatureSection() {
  return (
    <section className="public-section feature-section" id="fonctionnalites">
      <div className="section-intro">
        <span>CONÇU POUR L'EXÉCUTION</span>
        <h2>Tout ce qu'il faut pour collaborer efficacement</h2>
        <p>Des fonctionnalités professionnelles pensées pour fluidifier les échanges sans alourdir la gestion.</p>
      </div>
      <div className="feature-grid">
        {features.map(f => (
          <article key={f.title}>
            <span><Icon name={f.icon} size={20} /></span>
            <h3>{f.title}</h3>
            <p>{f.text}</p>
            <button onClick={() => demoAction('En savoir plus')}>
              En savoir plus <Icon name="arrow" size={14} />
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

// ── Role Section ───────────────────────────────────────────────────────────────

const roles = [
  { role: 'Admin', desc: 'Vision globale et gouvernance', icon: 'shield' },
  { role: 'Manager', desc: 'Projets assignés et opérations', icon: 'manager' },
  { role: 'Client', desc: 'Suivi, validation et échanges', icon: 'users' },
  { role: 'Partenaire', desc: 'Collaboration sur son volet', icon: 'partner' },
];

function RoleSection({ onLogin }) {
  const [activeRole, setActiveRole] = useState(0);

  return (
    <section className="role-section" id="espaces">
      <div>
        <span className="section-kicker">UN ACCÈS ADAPTÉ À CHACUN</span>
        <h2>Chaque rôle voit exactement<br />ce dont il a besoin.</h2>
        <p>
          Les permissions sont appliquées par entreprise, projet et volet afin
          de garantir une collaboration fluide sans compromettre la confidentialité.
        </p>
        <Button variant="secondary" onClick={onLogin}>Voir les espaces</Button>
      </div>
      <div className="role-cards">
        {roles.map((r, i) => (
          <article
            key={r.role}
            className={activeRole === i ? 'active' : ''}
            onClick={() => setActiveRole(i)}
          >
            <span><Icon name={r.icon} size={20} /></span>
            <div>
              <small>ESPACE {r.role.toUpperCase()}</small>
              <strong>{r.desc}</strong>
            </div>
            <Icon name="arrow" size={16} />
          </article>
        ))}
      </div>
    </section>
  );
}

// ── Security Section ───────────────────────────────────────────────────────────

function SecuritySection() {
  return (
    <section className="security-section" id="securite">
      <div>
        <span><Icon name="lock" size={26} /></span>
        <div>
          <small>SÉCURITÉ ET CONFIDENTIALITÉ</small>
          <h2>Vos données restent dans le bon périmètre.</h2>
        </div>
      </div>
      <p>
        Cloisonnement par entreprise, contrôle par rôle et journal d'audit nominatif
        protègent chaque échange à tous les niveaux.
      </p>
      <div className="security-points">
        <span><Icon name="check" size={16} /> Contrôle d'accès granulaire</span>
        <span><Icon name="check" size={16} /> Historique immuable</span>
        <span><Icon name="check" size={16} /> Authentification sécurisée</span>
      </div>
    </section>
  );
}

// ── CTA Section ────────────────────────────────────────────────────────────────

function CtaSection({ onRegister, onLogin }) {
  return (
    <section className="cta-section">
      <span>PRÊT À CENTRALISER VOS ÉCHANGES ?</span>
      <h2>Transformez votre collaboration<br />dès aujourd'hui.</h2>
      <p>Créez l'espace de votre entreprise et invitez votre équipe en quelques minutes.</p>
      <div>
        <Button onClick={onRegister}>Créer mon espace entreprise</Button>
        <Button variant="secondary" onClick={onLogin}>J'ai déjà un compte</Button>
      </div>
    </section>
  );
}

// ── Footer ─────────────────────────────────────────────────────────────────────

function Footer() {
  return (
    <footer className="public-footer">
      <div>
        <Logo />
        <p>La plateforme professionnelle qui organise les échanges entre entreprises, clients et partenaires.</p>
      </div>
      <div>
        <strong>Produit</strong>
        <a href="#solution">Solution</a>
        <a href="#fonctionnalites">Fonctionnalités</a>
        <a href="#securite">Sécurité</a>
      </div>
      <div>
        <strong>Entreprise</strong>
        <a href="#espaces">À propos</a>
        <a href="#espaces">Contact</a>
        <a href="#espaces">Centre d'aide</a>
      </div>
      <div>
        <strong>Légal</strong>
        <a href="#securite">Confidentialité</a>
        <a href="#securite">Conditions</a>
        <a href="#securite">Mentions légales</a>
      </div>
      <small>© 2027 CBE. Tous droits réservés.</small>
    </footer>
  );
}

// ── Home Page (default export) ─────────────────────────────────────────────────

export default function Home({ onLogin, onRegister, currentUser, onGoToSpace, onLogout }) {
  return (
    <div className="public-page">
      <PublicHeader
        onLogin={onLogin}
        onRegister={onRegister}
        currentUser={currentUser}
        onGoToSpace={onGoToSpace}
        onLogout={onLogout}
      />
      <HeroSection onRegister={onRegister} onLogin={currentUser ? onGoToSpace : onLogin} />
      <TrustStrip />
      <SolutionSection />
      <FeatureSection />
      <RoleSection onLogin={currentUser ? onGoToSpace : onLogin} />
      <SecuritySection />
      <CtaSection onRegister={onRegister} onLogin={currentUser ? onGoToSpace : onLogin} />
      <Footer />
    </div>
  );
}
