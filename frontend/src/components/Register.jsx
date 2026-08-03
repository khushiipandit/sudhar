import React, { useState, useEffect } from 'react';
import { buildApiUrl } from '../lib/api';
import { HardHat, Building2, ChevronRight } from 'lucide-react';
import registerBackground from '../assests/register.png';

const MINISTRIES = [
  'Ministry of Coal',
  'Ministry of Environment, Forest and Climate Change',
  'Ministry of Mines',
  'Central Mine Planning & Design Institute',
  'Coal India Limited – HQ',
];

export default function Register({ onRegistrationComplete }) {
  const [role, setRole] = useState(null);
  const [step, setStep] = useState(1);
  const [submitError, setSubmitError] = useState('');
  const [done, setDone] = useState(false);
  const [mines, setMines] = useState([]);
  const [formData, setFormData] = useState({
    fullName: '', dob: '', gender: 'Male', homeAddress: '',
    phone: '', personalEmail: '', password: '',
    employeeId: '', dept: 'Mining Operations', jobTitle: 'Miner', empType: 'Full-Time', mineId: '', mineName: '',
    officialId: '', designation: '', ministry: 'Ministry of Coal', assignedMineId: '', assignedMineName: '',
  });

  useEffect(() => {
    fetch(buildApiUrl('/api/mines/list'))
      .then(r => r.json())
      .then(data => {
        const list = data.mines || [];
        setMines(list);
        if (list.length > 0) {
          setFormData(prev => ({
            ...prev,
            mineId: list[0].id,
            mineName: list[0].name,
            assignedMineId: list[0].id,
            assignedMineName: list[0].name,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const set = (key, val) => setFormData(prev => ({ ...prev, [key]: val }));
  const totalSteps = 3;
  const inputCls = "w-full bg-white/10 border border-white/20 p-2.5 rounded-lg text-slate-100 outline-none focus:border-emerald-400 placeholder:text-slate-400 text-xs";
  const labelCls = "text-slate-200 font-semibold text-xs";

  const handleNext = async (e) => {
  console.log("HANDLE NEXT CALLED");
    e.preventDefault();
    setSubmitError('');
    if (step < totalSteps) { setStep(s => s + 1); return; }

    console.log("STEP 3 REACHED");

    const profile = {
      ...formData,
      role,
      mineId: role === 'worker' ? formData.mineId : formData.assignedMineId,
      mineName: role === 'worker' ? formData.mineName : formData.assignedMineName,
    };
    try {
      console.log("ABOUT TO CALL API");
      console.log(buildApiUrl('/api/register'));
      const res = await fetch(buildApiUrl('/api/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
  
      console.log("FETCH COMPLETED");

      const json = await res.json();
      if (!res.ok) { setSubmitError(json.error || 'Registration failed'); return; }
      setDone(true);
    } catch (err) {
      console.error(err);
      setSubmitError("Cannot connect to server. Is the backend running?");
}
  };
  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-4 p-10 bg-[#1a212b] rounded-3xl border border-slate-700 max-w-sm">
          <div className="text-4xl">✅</div>
          <h2 className="text-xl font-extrabold text-[#00FF00]">Registration Successful!</h2>
          <p className="text-xs text-slate-300">Your account has been created. Please login using your email and password.</p>
          <button
            onClick={onRegistrationComplete}
            className="px-6 py-2 bg-[#00FF00] hover:bg-[#00FF00] text-slate-950 text-xs font-bold rounded-lg"
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  if (!role) {
    return (
      <div
        className="min-h-screen flex items-center justify-center relative"
        style={{ backgroundImage: `url(${registerBackground})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
      >
        <div className="absolute inset-0 bg-[#11161d]/70 backdrop-blur-sm" />
        <div className="relative z-10 text-center space-y-8 px-4">
          <div>
            <h1 className="text-3xl font-extrabold italic text-[#00FF00]">Join SUDHAR</h1>
            <p className="text-xs text-slate-300 mt-2">Select your role to begin registration</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-6 justify-center">
            <button
              onClick={() => setRole('worker')}
              className="flex flex-col items-center gap-4 p-8 bg-white/10 hover:bg-white/20 border border-white/20 hover:border-amber-400 rounded-3xl transition-all w-64 group"
            >
              <div className="p-4 bg-amber-500/20 text-amber-400 rounded-2xl group-hover:scale-110 transition-transform">
                <HardHat className="w-10 h-10" />
              </div>
              <div>
                <p className="font-bold text-slate-100 text-sm">Coal Mine Worker</p>
                <p className="text-[11px] text-slate-400 mt-1">Submit daily extraction data</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-amber-400" />
            </button>

            <button
              onClick={() => setRole('official')}
              className="flex flex-col items-center gap-4 p-8 bg-white/10 hover:bg-white/20 border border-white/20 hover:border-[#00FF00] rounded-3xl transition-all w-64 group"
            >
              <div className="p-4 bg-emerald-500/20 text-[#00FF00] rounded-2xl group-hover:scale-110 transition-transform">
                <Building2 className="w-10 h-10" />
              </div>
              <div>
                <p className="font-bold text-slate-100 text-sm">Government Official</p>
                <p className="text-[11px] text-slate-400 mt-1">Monitor regional analytics</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-400" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center relative py-12"
      style={{ backgroundImage: `url(${registerBackground})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
    >
      <div className="absolute inset-0 bg-[#11161d]/70 backdrop-blur-sm" />
      <div className="relative z-10 w-full max-w-2xl px-4 space-y-6">
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-extrabold italic text-emerald-400">
            {role === 'worker' ? 'Coal Mine Worker Registration' : 'Government Official Registration'}
          </h1>
          <p className="text-xs text-slate-300">Fill in your details to access the monitoring system</p>
        </div>

        <div className="flex justify-between bg-white/10 p-2 rounded-xl border border-white/20 text-xs font-bold">
          {['Personal', 'Contact & Password', role === 'worker' ? 'Employment' : 'Official Details'].map((label, i) => (
            <div key={i} className={`flex-1 text-center py-2 rounded-lg transition ${step === i + 1 ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'}`}>
              Step {i + 1}: {label}
            </div>
          ))}
        </div>

        <form onSubmit={handleNext} className="bg-white/10 backdrop-blur-md p-8 rounded-3xl border border-white/20 space-y-6">
          {step === 1 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className={labelCls}>Full Name*</label>
                <input type="text" required placeholder="ex. John Doe" value={formData.fullName} onChange={e => set('fullName', e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Date of Birth*</label>
                <input type="date" required value={formData.dob} onChange={e => set('dob', e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Gender*</label>
                <select value={formData.gender} onChange={e => set('gender', e.target.value)} className={inputCls}>
                  <option>Male</option><option>Female</option><option>Other</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Home Address*</label>
                <input type="text" required placeholder="Street, City, State" value={formData.homeAddress} onChange={e => set('homeAddress', e.target.value)} className={inputCls} />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className={labelCls}>Primary Phone Number*</label>
                <input type="tel" required placeholder="+91 9876543210" value={formData.phone} onChange={e => set('phone', e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Personal Email Address*</label>
                <input type="email" required placeholder="name@domain.com" value={formData.personalEmail} onChange={e => set('personalEmail', e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className={labelCls}>Create Password*</label>
                <input type="password" required minLength={6} placeholder="Min. 6 characters" value={formData.password} onChange={e => set('password', e.target.value)} className={inputCls} />
              </div>
            </div>
          )}

          {step === 3 && role === 'worker' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className={labelCls}>Employee ID*</label>
                <input type="text" required placeholder="ex. EMP123456" value={formData.employeeId} onChange={e => set('employeeId', e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Job Title*</label>
                <input type="text" required placeholder="ex. Miner" value={formData.jobTitle} onChange={e => set('jobTitle', e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Department*</label>
                <select value={formData.dept} onChange={e => set('dept', e.target.value)} className={inputCls}>
                  <option>Mining Operations</option>
                  <option>Safety & Compliance</option>
                  <option>Logistics</option>
                  <option>Maintenance</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Employment Type*</label>
                <select value={formData.empType} onChange={e => set('empType', e.target.value)} className={inputCls}>
                  <option>Full-Time</option><option>Part-Time</option><option>Contract</option>
                </select>
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className={labelCls}>Assigned Coal Mine*</label>
                <select
                  value={formData.mineId}
                  onChange={e => {
                    const mine = mines.find(m => m.id === e.target.value);
                    set('mineId', e.target.value);
                    set('mineName', mine?.name || '');
                  }}
                  className={inputCls}
                >
                  {mines.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
            </div>
          )}

          {step === 3 && role === 'official' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className={labelCls}>Official ID*</label>
                <input type="text" required placeholder="ex. GOV123456" value={formData.officialId} onChange={e => set('officialId', e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Designation*</label>
                <input type="text" required placeholder="ex. Joint Secretary" value={formData.designation} onChange={e => set('designation', e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Ministry / Department*</label>
                <select value={formData.ministry} onChange={e => set('ministry', e.target.value)} className={inputCls}>
                  {MINISTRIES.map(m => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Assigned Coal Mine to Monitor*</label>
                <select
                  value={formData.assignedMineId}
                  onChange={e => {
                    const mine = mines.find(m => m.id === e.target.value);
                    set('assignedMineId', e.target.value);
                    set('assignedMineName', mine?.name || '');
                  }}
                  className={inputCls}
                >
                  {mines.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
            </div>
          )}

          {submitError && <p className="text-xs text-red-400 text-center">{submitError}</p>}

          <div className="flex justify-between pt-4 border-t border-white/20">
            <div className="flex gap-2">
              {step > 1 && (
                <button type="button" onClick={() => setStep(s => s - 1)} className="px-5 py-2 bg-white/10 hover:bg-white/20 text-xs font-bold rounded-lg text-slate-200">
                  Previous
                </button>
              )}
              <button type="button" onClick={() => { setRole(null); setStep(1); }} className="px-5 py-2 bg-white/10 hover:bg-white/20 text-xs font-bold rounded-lg text-slate-400">
                Change Role
              </button>
            </div>
            <button type="submit" className="px-6 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg shadow-md">
              {step === totalSteps ? 'Complete Registration' : 'Next'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
