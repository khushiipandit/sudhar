import React, { useState } from 'react';
import Header from './components/Header';
import LandingPage from './components/LandingPage';
import Dashboard from './components/Dashboard';
import About from './components/About';
import Register from './components/Register';
import WorkerDashboard from './components/WorkerDashboard';

export default function App() {
  const [currentPage, setCurrentPage] = useState('landing');
  const [userRole, setUserRole] = useState(null); // 'official' | 'worker' | null
  const [userProfile, setUserProfile] = useState(null);

  const handleRegistrationComplete = (role, profile) => {
    setUserRole(role);
    setUserProfile(profile);
    if (role === 'worker') setCurrentPage('worker_dashboard');
    else setCurrentPage('dashboard');
  };

  const handleLoginRole = (role) => {
    setUserRole(role);
    if (role === 'worker') setCurrentPage('worker_dashboard');
    else setCurrentPage('dashboard');
  };

  const handleLogout = () => {
    setUserRole(null);
    setUserProfile(null);
    setCurrentPage('landing');
  };

  return (
    <div className="min-h-screen bg-[#11161d] text-slate-100 font-sans selection:bg-emerald-500 selection:text-slate-950">
      <Header
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
        userRole={userRole}
        userProfile={userProfile}
        onSelectRole={handleLoginRole}
        onLogout={handleLogout}
      />
      <main className="pb-16">
        {currentPage === 'landing' && <LandingPage onEnterDashboard={() => handleLoginRole('official')} onNavigateRegister={() => setCurrentPage('register')} />}
        {currentPage === 'dashboard' && <Dashboard userProfile={userProfile} />}
        {currentPage === 'about' && <About onNavigateRegister={() => setCurrentPage('register')} />}
        {currentPage === 'register' && <Register onRegistrationComplete={handleRegistrationComplete} />}
        {currentPage === 'worker_dashboard' && <WorkerDashboard userProfile={userProfile} />}
      </main>
    </div>
  );
}
