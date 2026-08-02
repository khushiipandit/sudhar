import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, HardHat, Building2, LogOut, User, X } from 'lucide-react';

export default function Header({ currentPage, setCurrentPage, userRole, userProfile, onSelectRole, onLogout }) {
  const [loginDropdown, setLoginDropdown] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const navItems = [
    { label: 'Home', page: 'landing' },
    { label: 'About Us', page: 'about' },
    { label: 'Dashboard', page: userRole === 'worker' ? 'worker_dashboard' : 'dashboard' },
    { label: 'Registration', page: 'register' },
  ];

  return (
    <header className="sticky top-4 z-50 max-w-7xl mx-auto px-4">
      <div className="bg-[#1a212b]/80 backdrop-blur-md border border-slate-700/60 rounded-full px-6 py-2.5 flex justify-between items-center shadow-2xl">
        {/* Brand */}
        <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setCurrentPage('landing')}>
          <img src="/src/assests/logo.png" alt="Sudhar Logo" className="w-8 h-8 rounded-full object-cover border border-emerald-400/40 shadow-[0_0_12px_rgba(16,185,129,0.3)]" />
          <h1 className="text-base font-bold text-slate-100 tracking-wider flex items-center gap-1.5">
            SUDHAR <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-500/30">v1.0</span>
          </h1>
        </div>

        {/* Nav */}
        <nav className="hidden md:flex items-center space-x-1 bg-slate-900/50 p-1 rounded-full border border-slate-800">
          {navItems.map(({ label, page }) => (
            <button
              key={page}
              onClick={() => {
                if ((page === 'dashboard' || page === 'worker_dashboard') && !userRole) {
                  onSelectRole('official');
                }
                setCurrentPage(page);
              }}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${
                currentPage === page ? 'bg-emerald-500 text-slate-950 font-bold shadow-md' : 'text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Auth */}
        <div className="relative" ref={profileRef}>
          {userRole ? (
            <button
              onClick={() => setProfileOpen(o => !o)}
              className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 px-3 py-1.5 rounded-full text-xs font-bold transition"
            >
              <div className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
                <User className="w-3.5 h-3.5" />
              </div>
              <span className="text-slate-200 hidden sm:block">{userProfile?.fullName || (userRole === 'official' ? 'Official' : 'Worker')}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
          ) : (
            <button
              onClick={() => setLoginDropdown(o => !o)}
              className="bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 px-5 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-2"
            >
              Login <ChevronDown className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Login Dropdown */}
          {loginDropdown && !userRole && (
            <div className="absolute right-0 mt-2 w-56 bg-[#1a212b] border border-slate-700 rounded-xl shadow-2xl p-2 z-50 space-y-1">
              <button
                onClick={() => { onSelectRole('official'); setLoginDropdown(false); }}
                className="w-full text-left p-2.5 hover:bg-slate-800 rounded-lg flex items-center gap-2.5 text-xs text-slate-200"
              >
                <Building2 className="w-4 h-4 text-emerald-400" />
                <div>
                  <p className="font-bold">Ministry Official</p>
                  <p className="text-[10px] text-slate-400">View Regional Maps & Analytics</p>
                </div>
              </button>
              <button
                onClick={() => { onSelectRole('worker'); setLoginDropdown(false); }}
                className="w-full text-left p-2.5 hover:bg-slate-800 rounded-lg flex items-center gap-2.5 text-xs text-slate-200"
              >
                <HardHat className="w-4 h-4 text-amber-400" />
                <div>
                  <p className="font-bold">Coal Mine Worker</p>
                  <p className="text-[10px] text-slate-400">Submit Daily Extraction Data</p>
                </div>
              </button>
            </div>
          )}

          {/* Profile Dropdown */}
          {profileOpen && userRole && (
            <div className="absolute right-0 mt-2 w-72 bg-[#1a212b] border border-slate-700 rounded-2xl shadow-2xl z-50 overflow-hidden">
              <div className="p-4 bg-slate-900/60 border-b border-slate-800 flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400 shrink-0">
                  {userRole === 'worker' ? <HardHat className="w-6 h-6" /> : <Building2 className="w-6 h-6" />}
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-100">{userProfile?.fullName || 'User'}</p>
                  <p className="text-[10px] text-emerald-400 capitalize">{userRole === 'official' ? 'Government Official' : 'Coal Mine Worker'}</p>
                </div>
                <button onClick={() => setProfileOpen(false)} className="ml-auto text-slate-500 hover:text-slate-300">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-2 text-xs">
                {userProfile && Object.entries({
                  'Email': userProfile.personalEmail,
                  'Phone': userProfile.phone,
                  'Gender': userProfile.gender,
                  'Date of Birth': userProfile.dob,
                  'Address': userProfile.homeAddress,
                  ...(userRole === 'worker' ? {
                    'Employee ID': userProfile.employeeId,
                    'Job Title': userProfile.jobTitle,
                    'Department': userProfile.dept,
                    'Employment Type': userProfile.empType,
                    'Assigned Mine': userProfile.mineName,
                  } : {
                    'Official ID': userProfile.officialId,
                    'Designation': userProfile.designation,
                    'Ministry': userProfile.ministry,
                    'Monitoring Mine': userProfile.assignedMineName,
                  })
                }).filter(([, v]) => v).map(([key, val]) => (
                  <div key={key} className="flex justify-between gap-2 py-1 border-b border-slate-800/60">
                    <span className="text-slate-400 shrink-0">{key}</span>
                    <span className="text-slate-200 text-right truncate max-w-[160px]">{val}</span>
                  </div>
                ))}
              </div>

              <div className="p-3 border-t border-slate-800">
                <button
                  onClick={() => { onLogout(); setProfileOpen(false); }}
                  className="w-full flex items-center justify-center gap-2 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-xl text-xs font-bold transition"
                >
                  <LogOut className="w-4 h-4" /> Logout
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
