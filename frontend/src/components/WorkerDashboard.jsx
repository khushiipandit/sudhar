import React, { useState, useEffect } from 'react';
import { HardHat, Send, CheckCircle2, User, BarChart3, ClipboardList } from 'lucide-react';
import { buildApiUrl } from '../lib/api';

export default function WorkerDashboard({ userProfile }) {
  const [activeTab, setActiveTab] = useState('entry');
  const [mines, setMines] = useState([]);
  const [mineId, setMineId] = useState(userProfile?.mineId || '');
  const [coalExtractedTons, setCoalExtractedTons] = useState('');
  const [dieselUsedLiters, setDieselUsedLiters] = useState('');
  const [electricityKWh, setElectricityKWh] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedEntries, setSubmittedEntries] = useState([]);

  useEffect(() => {
    fetch(buildApiUrl('/api/mines/list'))
      .then(r => r.json())
      .then(data => {
        setMines(data.mines || []);
        if (!mineId && data.mines.length > 0) setMineId(data.mines[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => { if (mineId) fetchHistory(); }, [mineId]);

  const fetchHistory = async () => {
    try {
      const res = await fetch(buildApiUrl(`/api/entries?mineId=${userProfile?.mineId || mineId}`));
      const data = await res.json();
      setSubmittedEntries(data.entries || []);
    } catch {}
  };
  
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(buildApiUrl('/api/entry'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mineId,
          coalExtractedTons: Number(coalExtractedTons),
          dieselUsedLiters: Number(dieselUsedLiters),
          electricityKWh: Number(electricityKWh),
          date,
          submittedBy: userProfile?.fullName || 'Worker',
          employeeId: userProfile?.employeeId || '',
        })
      });
      const data = await res.json();
      if (data.success) {
        setSuccessMsg(`Entry submitted! Footprint: ${data.entryRecord.calculatedFootprinttCO2e} tCO2e`);
        fetchHistory();
        setCoalExtractedTons('');
        setDieselUsedLiters('');
        setElectricityKWh('');
      } else {
        setErrorMsg(data.message || 'Submission failed. Please check your inputs.');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Cannot connect to server.');
    }
  };

  const inputCls = "w-full bg-slate-900 border border-slate-700 p-2.5 rounded-lg text-slate-200 outline-none focus:border-emerald-500 text-xs";

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      {/* Header Card */}
      <div className="bg-[#1a212b] p-6 rounded-2xl border border-slate-800 flex items-center gap-4">
        <div className="p-3 bg-amber-500/10 text-amber-400 rounded-xl">
          <HardHat className="w-8 h-8" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-100">
            Welcome, {userProfile?.fullName || 'Coal Mine Worker'}
          </h1>
          <p className="text-xs text-slate-400">
            {userProfile?.mineName || 'Coal Mine'} · {userProfile?.jobTitle || 'Worker'}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 bg-[#1a212b] p-1.5 rounded-xl border border-slate-800">
        {[
          { id: 'entry', label: 'Data Entry', icon: ClipboardList },
          { id: 'history', label: 'My Submissions', icon: BarChart3 },
          { id: 'profile', label: 'My Profile', icon: User },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition ${
              activeTab === id ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* Data Entry Tab */}
      {activeTab === 'entry' && (
        <div className="space-y-4">
          {errorMsg && (
            <div className="p-4 bg-red-500/10 border border-red-500/30 text-red-400 text-xs rounded-xl flex items-center gap-2">
              ⚠ {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs rounded-xl flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> {successMsg}
            </div>
          )}
          <form onSubmit={handleSubmit} className="bg-[#1a212b] p-6 rounded-2xl border border-slate-800 space-y-4 text-xs">
            <div className="space-y-1">
              <label className="text-slate-300 font-semibold">Coal Mine</label>
              <select value={mineId} onChange={e => setMineId(e.target.value)} className={inputCls}>
                {mines.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-slate-300 font-semibold">Date of Entry*</label>
              <input type="date" required value={date} onChange={e => setDate(e.target.value)} className={inputCls} />
            </div>
            <div className="space-y-1">
              <label className="text-slate-300 font-semibold">Daily Coal Extracted (Tonnes)*</label>
              <input type="number" required placeholder="e.g. 15000" value={coalExtractedTons} onChange={e => setCoalExtractedTons(e.target.value)} className={inputCls} />
            </div>
            <div className="space-y-1">
              <label className="text-slate-300 font-semibold">Diesel Consumed by Heavy Machinery (Liters)*</label>
              <input type="number" required placeholder="e.g. 4500" value={dieselUsedLiters} onChange={e => setDieselUsedLiters(e.target.value)} className={inputCls} />
            </div>
            <div className="space-y-1">
              <label className="text-slate-300 font-semibold">Electricity Grid Consumption (kWh)*</label>
              <input type="number" required placeholder="e.g. 12000" value={electricityKWh} onChange={e => setElectricityKWh(e.target.value)} className={inputCls} />
            </div>
            <button type="submit" className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20">
              <Send className="w-4 h-4" /> Submit Extraction Entry
            </button>
          </form>
        </div>
      )}

      {/* History Tab */}
      {activeTab === 'history' && (
        <div className="bg-[#1a212b] p-6 rounded-2xl border border-slate-800 space-y-4">
          <h2 className="text-sm font-bold text-slate-200">My Submitted Entries</h2>
          {submittedEntries.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">No entries submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {submittedEntries.map(entry => (
                <div key={entry.id} className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 text-xs space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-emerald-400">{entry.mineName}</span>
                    <span className="text-slate-400">{entry.date}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-slate-300">
                    <span>Coal: <strong>{entry.coalExtractedTons} T</strong></span>
                    <span>Diesel: <strong>{entry.dieselUsedLiters} L</strong></span>
                    <span>Electricity: <strong>{entry.electricityKWh} kWh</strong></span>
                    <span>Footprint: <strong className="text-amber-400">{entry.calculatedFootprinttCO2e} tCO2e</strong></span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Profile Tab */}
      {activeTab === 'profile' && (
        <div className="bg-[#1a212b] p-6 rounded-2xl border border-slate-800 space-y-4">
          <div className="flex items-center gap-4 pb-4 border-b border-slate-800">
            <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-400/30 flex items-center justify-center text-amber-400">
              <HardHat className="w-8 h-8" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-100">{userProfile?.fullName || 'Worker'}</h2>
              <p className="text-xs text-emerald-400">Coal Mine Worker</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {userProfile && Object.entries({
              'Full Name': userProfile.fullName,
              'Date of Birth': userProfile.dob,
              'Gender': userProfile.gender,
              'Home Address': userProfile.homeAddress,
              'Phone': userProfile.phone,
              'Email': userProfile.personalEmail,
              'Employee ID': userProfile.employeeId,
              'Job Title': userProfile.jobTitle,
              'Department': userProfile.dept,
              'Employment Type': userProfile.empType,
              'Assigned Mine': userProfile.mineName,
            }).filter(([, v]) => v).map(([key, val]) => (
              <div key={key} className="bg-slate-900/60 p-3 rounded-xl border border-slate-800">
                <p className="text-slate-400 text-[10px] mb-1">{key}</p>
                <p className="text-slate-200 font-semibold">{val}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
