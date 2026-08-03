import React, { useState, useEffect } from 'react';
import { Calendar, Activity, Flame, ShieldAlert, BarChart3, MapPin, RefreshCw, Download, FileText, ClipboardCheck } from 'lucide-react';
import IndiaMap from './IndiaMap';
import TrendChart from './TrendChart';
import ComplianceReport from './ComplianceReport';
import { buildApiUrl } from '../lib/api';

export default function Dashboard({ userProfile }) {
  const [timeline, setTimeline] = useState('last_month');
  const [customDates, setCustomDates] = useState({ start: '', end: '' });
  const [data, setData] = useState(null);
  const [selectedMine, setSelectedMine] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [entries, setEntries] = useState([]);
  const [showCompliance, setShowCompliance] = useState(false);

  useEffect(() => {
    fetchData();
  }, [timeline]);

  useEffect(() => {
    if (selectedMine) fetchEntries(selectedMine.id);
  }, [selectedMine]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch(buildApiUrl(`/api/mines?timeline=${timeline}`));
      const json = await res.json();
      setData(json);
      if (json.mines.length > 0) {
        const nextSelectedMine = selectedMine
          ? json.mines.find(mine => mine.id === selectedMine.id)
          : json.mines[0];

        setSelectedMine(nextSelectedMine || json.mines[0]);
      }
    } catch (err) {
      console.error("Error connecting to backend:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const fetchEntries = async (mineId) => {
    try {
      const url = mineId ? buildApiUrl(`/api/entries?mineId=${mineId}`) : buildApiUrl('/api/entries');
      const res = await fetch(url);
      const json = await res.json();
      setEntries(json.entries || []);
    } catch (err) {
      console.error(err);
    }
  };

  const buildReportUrl = (format) => {
    const params = new URLSearchParams();
    if (selectedMine) params.set('mineId', selectedMine.id);
    if (customDates.start && customDates.end) {
      params.set('startDate', customDates.start);
      params.set('endDate', customDates.end);
    } else {
      params.set('timeline', timeline);
    }
    return buildApiUrl(`/api/reports/${format}?${params.toString()}`);
  };

  const handleDownload = (format) => {
    window.open(buildReportUrl(format), '_blank');
  };

  if (loading) return <div className="text-center py-20 text-emerald-400 font-medium text-sm">Loading Live Carbon Analytics...</div>;
  if (error || !data) return (
      <div className="text-center py-20 space-y-3">
      <p className="text-red-400 font-medium text-sm">⚠ Could not connect to the API service</p>
      <p className="text-slate-400 text-xs">For local development, make sure the backend server is running: <code className="text-emerald-400">cd backend && node server.js</code></p>
      <button onClick={() => { setError(false); setLoading(true); fetchData(); }} className="mt-2 px-4 py-2 bg-emerald-500 text-slate-950 text-xs font-bold rounded-lg">Retry</button>
    </div>
  );

  const displayMines = data.mines;
  const displaySummary = selectedMine
    ? {
        totalMines: data.summary.totalMines,
        totalProductionMT: selectedMine.actualProductionMT,
        totalFootprinttCO2e: selectedMine.currentFootprinttCO2e,
        carbonReductionTarget: data.summary.carbonReductionTarget,
      }
    : data.summary;

  return (
    <div className="max-w-7xl mx-auto space-y-6 pt-4 px-4">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-center bg-[#1a212b] p-4 rounded-2xl border border-slate-800 gap-4">
        <div>
          <h2 className="text-lg font-bold text-emerald-400 flex items-center gap-2">
            <Activity className="w-5 h-5" />
            {selectedMine
              ? `${selectedMine.name} — Carbon Monitoring`
              : 'National Carbon Footprint Monitoring'}
          </h2>
          <p className="text-[11px] text-slate-400">
            {userProfile?.ministry || 'Ministry Official'} · Interactive Dashboard
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setTimeline('last_week')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${timeline === 'last_week' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
          >
            Last Week
          </button>
          <button
            onClick={() => setTimeline('last_month')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${timeline === 'last_month' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
          >
            Last Month
          </button>
          <div className="flex items-center gap-2 bg-slate-900 px-3 py-1 rounded-lg border border-slate-800">
            <Calendar className="w-3.5 h-3.5 text-emerald-400" />
            <input type="date" className="bg-transparent text-xs text-slate-200 outline-none" value={customDates.start} onChange={e => setCustomDates({ ...customDates, start: e.target.value })} />
            <span className="text-xs text-slate-500">to</span>
            <input type="date" className="bg-transparent text-xs text-slate-200 outline-none" value={customDates.end} onChange={e => setCustomDates({ ...customDates, end: e.target.value })} />
          </div>
          <button onClick={() => setShowCompliance(true)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-slate-800 text-amber-400 border border-slate-700 hover:bg-slate-700 transition" title="Compliance Report">
            <ClipboardCheck className="w-3.5 h-3.5" /> Compliance
          </button>
          <button onClick={() => handleDownload('csv')} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-slate-800 text-emerald-400 border border-slate-700 hover:bg-slate-700 transition" title="Download CSV">
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button onClick={() => handleDownload('pdf')} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-slate-800 text-indigo-400 border border-slate-700 hover:bg-slate-700 transition" title="Download PDF">
            <FileText className="w-3.5 h-3.5" /> PDF
          </button>
          <button onClick={() => { fetchData(); if (selectedMine) fetchEntries(selectedMine.id); }} className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 text-slate-300" title="Refresh">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#1a212b] p-4 rounded-2xl border border-slate-800 flex items-center gap-4">
          <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl"><Flame className="w-6 h-6" /></div>
          <div>
            <p className="text-xs text-slate-400">Total Carbon Footprint</p>
            <p className="text-xl font-extrabold text-slate-100">{displaySummary.totalFootprinttCO2e} <span className="text-xs font-normal">tCO2e</span></p>
          </div>
        </div>
        <div className="bg-[#1a212b] p-4 rounded-2xl border border-slate-800 flex items-center gap-4">
          <div className="p-3 bg-blue-500/10 text-blue-400 rounded-xl"><BarChart3 className="w-6 h-6" /></div>
          <div>
            <p className="text-xs text-slate-400">Total Coal Production</p>
            <p className="text-xl font-extrabold text-slate-100">{displaySummary.totalProductionMT} <span className="text-xs font-normal">MT</span></p>
          </div>
        </div>
        <div className="bg-[#1a212b] p-4 rounded-2xl border border-slate-800 flex items-center gap-4">
          <div className="p-3 bg-amber-500/10 text-amber-400 rounded-xl"><ShieldAlert className="w-6 h-6" /></div>
          <div>
            <p className="text-xs text-slate-400">Monitored Mines</p>
            <p className="text-xl font-extrabold text-slate-100">{displaySummary.totalMines}</p>
          </div>
        </div>
        <div className="bg-[#1a212b] p-4 rounded-2xl border border-slate-800 flex items-center gap-4">
          <div className="p-3 bg-indigo-500/10 text-indigo-400 rounded-xl"><Activity className="w-6 h-6" /></div>
          <div>
            <p className="text-xs text-slate-400">Efficiency Target</p>
            <p className="text-xl font-extrabold text-emerald-400">{displaySummary.carbonReductionTarget}</p>
          </div>
        </div>
      </div>

      {/* Map & Mine Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#1a212b] p-4 rounded-2xl border border-slate-800">
          <h3 className="text-xs font-bold text-slate-300 mb-3 uppercase tracking-wider">Interactive Regional Coal Mine Map</h3>
          <IndiaMap mines={displayMines} selectedMine={selectedMine} onSelectMine={setSelectedMine} />
        </div>

        <div className="bg-[#1a212b] p-5 rounded-2xl border border-slate-800 flex flex-col justify-between">
          {selectedMine && (
            <div className="space-y-4">
              <div className="flex justify-between items-start border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-lg font-extrabold text-emerald-400">{selectedMine.name}</h3>
                  <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5"><MapPin className="w-3.5 h-3.5" /> {selectedMine.region}</p>
                </div>
                <span className="text-[10px] px-2 py-1 bg-amber-500/20 text-amber-300 rounded font-bold border border-amber-500/30">
                  {selectedMine.methaneRisk} Risk
                </span>
              </div>
              <div className="space-y-2 bg-slate-900/60 p-3 rounded-xl border border-slate-800 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Actual Footprint:</span>
                  <span className="font-bold text-slate-100">{selectedMine.currentFootprinttCO2e} tCO2e</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Predicted (Next Month):</span>
                  <span className="font-bold text-emerald-400">{selectedMine.predictedNextMonthtCO2e} tCO2e</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Coal Output:</span>
                  <span className="font-bold text-slate-100">{selectedMine.actualProductionMT} MT</span>
                </div>
              </div>
              <TrendChart trendData={selectedMine.trendData} />
            </div>
          )}
        </div>
      </div>

      {/* Worker Entries for this mine */}
      {entries.length > 0 && (
        <div className="bg-[#1a212b] p-5 rounded-2xl border border-slate-800 space-y-4">
          <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-400" />
            Recent Worker Submissions{selectedMine ? ` — ${selectedMine.name}` : ' (All Mines)'}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-slate-300">
              <thead>
                <tr className="text-slate-500 border-b border-slate-800">
                  <th className="text-left py-2 pr-4">Mine</th>
                  <th className="text-left py-2 pr-4">Date</th>
                  <th className="text-right py-2 pr-4">Coal (T)</th>
                  <th className="text-right py-2 pr-4">Diesel (L)</th>
                  <th className="text-right py-2 pr-4">Electricity (kWh)</th>
                  <th className="text-right py-2">Footprint (tCO2e)</th>
                </tr>
              </thead>
              <tbody>
                {entries.slice(0, 10).map(entry => (
                  <tr key={entry.id} className="border-b border-slate-800/50 hover:bg-slate-900/40">
                    <td className="py-2 pr-4 text-emerald-400 font-medium">{entry.mineName}</td>
                    <td className="py-2 pr-4 text-slate-400">{entry.date}</td>
                    <td className="py-2 pr-4 text-right">{entry.coalExtractedTons?.toLocaleString()}</td>
                    <td className="py-2 pr-4 text-right">{entry.dieselUsedLiters?.toLocaleString()}</td>
                    <td className="py-2 pr-4 text-right">{entry.electricityKWh?.toLocaleString()}</td>
                    <td className="py-2 text-right font-bold text-amber-400">{entry.calculatedFootprinttCO2e}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {showCompliance && (
        <ComplianceReport
          selectedMine={selectedMine}
          timeline={timeline}
          customDates={customDates}
          onClose={() => setShowCompliance(false)}
        />
      )}
    </div>
  );
}
