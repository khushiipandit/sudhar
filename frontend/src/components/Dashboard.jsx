import React, { useState, useEffect } from 'react';
import { Calendar, Activity, Flame, ShieldAlert, BarChart3, MapPin, RefreshCw, Download, FileText, ClipboardCheck } from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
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
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [anomalies, setAnomalies] = useState([]);

  useEffect(() => {
    fetchData();
  }, [timeline]);

  useEffect(() => {
    if (selectedMine) fetchEntries(selectedMine.id);
  }, [selectedMine]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [minesRes, summaryRes, anomaliesRes] = await Promise.all([
        fetch(buildApiUrl(`/api/mines?timeline=${timeline}`)),
        fetch(buildApiUrl('/api/dashboard/summary')),
        fetch(buildApiUrl('/api/dashboard/anomalies')),
      ]);
      const json = await minesRes.json();
      const summaryJson = await summaryRes.json();
      const anomaliesJson = await anomaliesRes.json();
      setData(json);
      setDashboardSummary(summaryJson);
      setAnomalies(anomaliesJson.anomalies || []);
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
          <button
            onClick={() => setTimeline('all')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${timeline === 'all' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
          >
            All Time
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
            <p className="text-xs text-slate-400">Avg Carbon / Entry</p>
            <p className="text-xl font-extrabold text-indigo-400">
              {dashboardSummary?.summary?.averageCarbon ?? '—'} <span className="text-xs font-normal">tCO2e</span>
            </p>
          </div>
        </div>
      </div>

      {/* ── Analytics Section ── */}
      {dashboardSummary && dashboardSummary.mineWiseTotals.length > 0 && (() => {
        // A: Top Polluting Mines — sorted descending by totalCarbon
        const topPolluters = [...dashboardSummary.mineWiseTotals]
          .map(r => ({
            name: r.mineName.replace(' Coalfield', '').replace(' Collieries', ''),
            value: Number(r.totalCarbon || 0),
          }))
          .sort((a, b) => b.value - a.value)
          .slice(0, 8);

        // B: Carbon Source Breakdown — sum diesel/elec/coal CO2 across selected mines (fallback to summary totals)
        // Emission factors: coal 1.83 tCO2e/MT, diesel 2.68 kgCO2/L (/1000), elec 0.82 kgCO2/kWh (/1000)
        let totalDiesel = data.mines.reduce((s, m) => s + Number(m.totalDieselLiters || 0), 0);
        let totalElec   = data.mines.reduce((s, m) => s + Number(m.totalElectricityKWh || 0), 0);
        let totalCoalMT = data.mines.reduce((s, m) => s + Number(m.actualProductionMT || 0), 0);
        if (totalDiesel === 0 && totalElec === 0 && totalCoalMT === 0 && dashboardSummary.sourceTotals) {
          totalDiesel = Number(dashboardSummary.sourceTotals.totalDieselLiters || 0);
          totalElec   = Number(dashboardSummary.sourceTotals.totalElectricityKWh || 0);
          totalCoalMT = Number(dashboardSummary.sourceTotals.totalCoalTons || 0);
        }
        const coalCO2    = (totalCoalMT  / 1_000_000) * 1.83;
        const dieselCO2  = (totalDiesel  * 2.68) / 1000;
        const elecCO2    = (totalElec    * 0.82) / 1000;
        const totalCO2   = coalCO2 + dieselCO2 + elecCO2;
        const pieData = totalCO2 > 0
          ? [
              { name: 'Coal',        value: Math.round((coalCO2   / totalCO2) * 1000) / 10 },
              { name: 'Diesel',      value: Math.round((dieselCO2 / totalCO2) * 1000) / 10 },
              { name: 'Electricity', value: Math.round((elecCO2   / totalCO2) * 1000) / 10 },
            ].filter(item => item.value > 0)
          : [];
        const PIE_COLORS = ['#10b981', '#f59e0b', '#38bdf8'];

        // C: Carbon Intensity Ranking — averageCarbon per entry as proxy (tCO2e/entry)
        const intensityRows = [...dashboardSummary.mineWiseTotals]
          .filter(r => r.entries > 0)
          .map(r => ({ ...r, intensity: Math.round((Number(r.averageCarbon || 0)) * 100) / 100 }))
          .sort((a, b) => b.intensity - a.intensity)
          .map((r, i) => ({ ...r, rank: i + 1 }));
        const maxIntensity = intensityRows[0]?.intensity || 1;

        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

              {/* A: Top Polluting Mines */}
              <div className="bg-[#1a212b] p-5 rounded-2xl border border-slate-800">
                <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2 mb-4">
                  <Flame className="w-4 h-4 text-red-400" />
                  Top Polluting Mines
                </h3>
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topPolluters} layout="vertical" margin={{ left: 8, right: 24, top: 0, bottom: 0 }}>
                      <XAxis type="number" stroke="#64748b" fontSize={10} tickFormatter={v => `${v}`} />
                      <YAxis type="category" dataKey="name" stroke="#64748b" fontSize={9} width={90} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', fontSize: 11 }}
                        formatter={v => [`${v} tCO2e`, 'Total Carbon']}
                      />
                      <Bar dataKey="value" fill="#10b981" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* B: Carbon Source Breakdown */}
              <div className="bg-[#1a212b] p-5 rounded-2xl border border-slate-800">
                <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2 mb-4">
                  <Activity className="w-4 h-4 text-blue-400" />
                  Carbon Source Breakdown
                </h3>
                <div className="h-[260px]">
                  {pieData.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      No emission source data available for this period.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          cx="50%" cy="50%"
                          innerRadius={60} outerRadius={95}
                          paddingAngle={3}
                          minAngle={3}
                          dataKey="value"
                          label={({ name, value }) => `${name} ${value}%`}
                          labelLine={{ stroke: '#475569' }}
                        >
                          {pieData.map((entry, i) => (
                            <Cell
                              key={entry.name}
                              fill={
                                entry.name === 'Coal' ? PIE_COLORS[0]
                                  : entry.name === 'Diesel' ? PIE_COLORS[1]
                                  : PIE_COLORS[2]
                              }
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', fontSize: 11 }}
                          formatter={v => [`${v}%`, 'Share']}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px', color: '#94a3b8' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>

            {/* C: Carbon Intensity Ranking */}
            <div className="bg-[#1a212b] p-5 rounded-2xl border border-slate-800 space-y-3">
              <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-indigo-400" />
                Carbon Intensity Ranking
                <span className="text-[10px] text-slate-500 font-normal ml-1">(avg tCO2e per entry)</span>
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-slate-300">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-800">
                      <th className="text-left py-2 pr-4 w-8">Rank</th>
                      <th className="text-left py-2 pr-4">Mine</th>
                      <th className="text-right py-2 pr-4">Avg Carbon / Entry (tCO2e)</th>
                      <th className="text-right py-2">Entries</th>
                    </tr>
                  </thead>
                  <tbody>
                    {intensityRows.map(row => (
                      <tr key={row.mineId} className="border-b border-slate-800/50 hover:bg-slate-900/40">
                        <td className="py-2 pr-4">
                          <span className={`font-bold ${
                            row.rank === 1 ? 'text-red-400' :
                            row.rank === 2 ? 'text-amber-400' :
                            row.rank === 3 ? 'text-yellow-400' : 'text-slate-400'
                          }`}>#{row.rank}</span>
                        </td>
                        <td className="py-2 pr-4 text-emerald-400 font-medium">{row.mineName}</td>
                        <td className="py-2 pr-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <div className="h-1.5 rounded-full bg-slate-700 w-20 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-indigo-400"
                                style={{ width: `${Math.min((row.intensity / maxIntensity) * 100, 100)}%` }}
                              />
                            </div>
                            <span className="font-bold text-slate-100 w-12 text-right">{row.intensity}</span>
</div>
                        </td>
                        <td className="py-2 text-right text-slate-400">{row.entries}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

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
                {dashboardSummary && (
                  <>
                    <div className="flex justify-between border-t border-slate-800 pt-2">
                      <span className="text-slate-400">Highest Carbon (all):</span>
                      <span className="font-bold text-red-400">{dashboardSummary.summary.highestCarbon} tCO2e</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Lowest Carbon (all):</span>
                      <span className="font-bold text-emerald-400">{dashboardSummary.summary.lowestCarbon} tCO2e</span>
                    </div>
                  </>
                )}
              </div>
              <TrendChart trendData={selectedMine.trendData} />
            </div>
          )}
        </div>
      </div>

      {/* National Daily Trend */}
      {dashboardSummary && dashboardSummary.dailyTrend.length > 0 && (
        <div className="bg-[#1a212b] p-5 rounded-2xl border border-slate-800">
          <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            National Daily Carbon Trend (All Mines)
          </h3>
          <TrendChart
            trendData={dashboardSummary.dailyTrend.map(row => ({
              time: row.date,
              actualCO2: row.carbon,
              predictedCO2: null,
            }))}
          />
        </div>
      )}

      {/* Mine-wise Totals */}
      {dashboardSummary && dashboardSummary.mineWiseTotals.length > 0 && (
        <div className="bg-[#1a212b] p-5 rounded-2xl border border-slate-800 space-y-4">
          <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-400" />
            Mine-wise Carbon Totals
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-slate-300">
              <thead>
                <tr className="text-slate-500 border-b border-slate-800">
                  <th className="text-left py-2 pr-4">Mine</th>
                  <th className="text-right py-2 pr-4">Entries</th>
                  <th className="text-right py-2 pr-4">Total Carbon (tCO2e)</th>
                  <th className="text-right py-2">Avg Carbon (tCO2e)</th>
                </tr>
              </thead>
              <tbody>
                {dashboardSummary.mineWiseTotals.map(row => (
                  <tr key={row.mineId} className="border-b border-slate-800/50 hover:bg-slate-900/40">
                    <td className="py-2 pr-4 text-emerald-400 font-medium">{row.mineName}</td>
                    <td className="py-2 pr-4 text-right">{row.entries}</td>
                    <td className="py-2 pr-4 text-right font-bold text-amber-400">{row.totalCarbon}</td>
                    <td className="py-2 text-right text-slate-300">{row.averageCarbon}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Carbon Anomalies */}
      <div className="bg-[#1a212b] p-5 rounded-2xl border border-slate-800 space-y-4">
        <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-400" />
          ⚠ Carbon Anomalies
        </h3>
        {anomalies.length === 0 ? (
          <div className="flex items-center gap-2 px-3 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
            <span className="text-emerald-400 text-xs font-medium">✓ No abnormal carbon emissions detected.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {anomalies.map(a => {
              const isHigh = a.severity === 'High';
              const severityColor   = isHigh ? 'text-red-400'    : 'text-amber-400';
              const severityBg      = isHigh ? 'bg-red-500/10'   : 'bg-amber-500/10';
              const severityBorder  = isHigh ? 'border-red-500/20' : 'border-amber-500/20';
              return (
                <div key={a.mineId} className={`p-3 rounded-xl border ${severityBorder} ${severityBg} space-y-1.5`}>
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-100">{a.mineName}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${severityBg} ${severityColor} border ${severityBorder}`}>
                      {a.severity}
                    </span>
                  </div>
                  <div className="space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Current Footprint:</span>
                      <span className={`font-bold ${severityColor}`}>{a.currentFootprint} tCO2e</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Historical Avg:</span>
                      <span className="text-slate-300">{a.averageFootprint} tCO2e</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Z-Score:</span>
                      <span className={`font-bold ${severityColor}`}>{a.zScore}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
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
