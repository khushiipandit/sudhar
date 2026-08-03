import React, { useState } from 'react';
import Header from './components/Header';
import LandingPage from './components/LandingPage';
import Dashboard from './components/Dashboard';
import About from './components/About';
import Register from './components/Register';
import WorkerDashboard from './components/WorkerDashboard';
import LoginModal from './components/LoginModal';

export default function App() {
  const [currentPage, setCurrentPage] = useState('landing');
  const [userRole, setUserRole] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [showLogin, setShowLogin] = useState(false);

  const handleLogin = (loginResponse) => {
    setUserRole(loginResponse.role);
    setUserProfile(loginResponse.profile);
    setShowLogin(false);
    if (loginResponse.role === 'worker') setCurrentPage('worker_dashboard');
    else setCurrentPage('dashboard');
  };

  const handleLogout = () => {
    setUserRole(null);
    setUserProfile(null);
    setCurrentPage('landing');
  };

  // Called when user clicks a protected nav item without being logged in
  const requireLogin = () => setShowLogin(true);

  return (
    <div className="min-h-screen bg-[#11161d] text-slate-100 font-sans selection:bg-emerald-500 selection:text-slate-950">
      <Header
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
        userRole={userRole}
        userProfile={userProfile}
        onRequireLogin={requireLogin}
        onLogout={handleLogout}
      />
      <main className="pb-16">
        {currentPage === 'landing' && <LandingPage onEnterDashboard={requireLogin} onNavigateRegister={() => setCurrentPage('register')} />}
        {currentPage === 'dashboard' && userRole === 'official' && <Dashboard userProfile={userProfile} />}
        {currentPage === 'about' && <About onNavigateRegister={() => setCurrentPage('register')} />}
        {currentPage === 'register' && <Register onRegistrationComplete={() => { setCurrentPage('landing'); setShowLogin(true); }} />}
        {currentPage === 'worker_dashboard' && userRole === 'worker' && <WorkerDashboard userProfile={userProfile} />}
      </main>

      {showLogin && (
        <LoginModal
          onLogin={handleLogin}
          onClose={() => setShowLogin(false)}
          onGoRegister={() => { setShowLogin(false); setCurrentPage('register'); }}
        />
      )}
    </div>
  );
}
