import React, { useState, useEffect } from 'react';
import { X, FileText, AlertTriangle, TrendingUp, TrendingDown, Minus, CheckCircle2, Download } from 'lucide-react';
import { buildApiUrl } from '../lib/api';

const RISK_STYLES = {
  High:   { bg: 'bg-red-500/15',    border: 'border-red-500/40',    text: 'text-red-400'    },
  Medium: { bg: 'bg-amber-500/15',  border: 'border-amber-500/40',  text: 'text-amber-400'  },
  Low:    { bg: 'bg-emerald-500/15',border: 'border-emerald-500/40',text: 'text-emerald-400' },
};

const TREND_ICON = {
  Increasing:         <TrendingUp  className="w-3.5 h-3.5 text-red-400"     />,
  Decreasing:         <TrendingDown className="w-3.5 h-3.5 text-emerald-400" />,
  Stable:             <Minus        className="w-3.5 h-3.5 text-amber-400"   />,
  'Insufficient Data':<Minus        className="w-3.5 h-3.5 text-slate-400"   />,
};

const TREND_COLOR = {
  Increasing:          'text-red-400',
  Decreasing:          'text-emerald-400',
  Stable:              'text-amber-400',
  'Insufficient Data': 'text-slate-400',
};

function Row({ label, value, valueClass = 'text-slate-100', dim = false }) {
  return (
    <div className={`flex justify-between items-start py-2 border-b border-slate-800/60 ${dim ? 'opacity-60' : ''}`}>
      <span className="text-slate-400 text-xs shrink-0 pr-4">{label}</span>
      <span className={`text-xs font-semibold text-right ${valueClass}`}>{value}</span>
    </div>
  );
}

export default function ComplianceReport({ selectedMine, timeline, customDates, onClose }) {
  const [report, setReport]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  useEffect(() => {
    if (!selectedMine) { setError('No mine selected.'); setLoading(false); return; }
    const params = new URLSearchParams({ mineId: selectedMine.id });
    if (customDates?.start && customDates?.end) {
      params.set('startDate', customDates.start);
      params.set('endDate',   customDates.end);
    } else {
      params.set('timeline', timeline || 'last_month');
    }
    fetch(buildApiUrl(`/api/reports/compliance?${params}`))
      .then(r => r.json())
      .then(data => {
        if (data.error) { setError(data.error); } else { setReport(data); }
        setLoading(false);
      })
      .catch(() => { setError('Could not load compliance report.'); setLoading(false); });
  }, []);

  const handlePdfDownload = () => {
    if (!selectedMine) return;
    const params = new URLSearchParams({ mineId: selectedMine.id });
    if (customDates?.start && customDates?.end) {
      params.set('startDate', customDates.start);
      params.set('endDate',   customDates.end);
    } else {
      params.set('timeline', timeline || 'last_month');
    }
    window.open(buildApiUrl(`/api/reports/compliance/pdf?${params}`), '_blank');
  };

  const risk = report ? (RISK_STYLES[report.riskCategory] || RISK_STYLES.Medium) : null;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[#1a212b] border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl">

        {/* Modal header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-400" />
            <span className="text-sm font-bold text-slate-100">Compliance Report</span>
            {report && (
              <span className="text-[10px] text-slate-500 font-mono ml-2">{report.reportId}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {report && (
              <button
                onClick={handlePdfDownload}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/30 hover:bg-indigo-500/20 transition"
              >
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
            )}
            <button onClick={onClose} className="text-slate-500 hover:text-slate-300 transition">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">

          {loading && (
            <p className="text-center text-emerald-400 text-sm py-12">Generating compliance report…</p>
          )}

          {error && (
            <div className="flex items-center gap-2 p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          {report && (
            <>
              {/* Risk + Trend banner */}
              <div className="flex gap-3">
                <div className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border ${risk.bg} ${risk.border}`}>
                  <AlertTriangle className={`w-4 h-4 ${risk.text}`} />
                  <div className="text-center">
                    <p className={`text-base font-extrabold ${risk.text}`}>{report.riskCategory}</p>
                    <p className="text-[10px] text-slate-400">Risk Category</p>
                  </div>
                </div>
                <div className="flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border border-slate-700 bg-slate-900/40">
                  {TREND_ICON[report.trend]}
                  <div className="text-center">
                    <p className={`text-base font-extrabold ${TREND_COLOR[report.trend]}`}>{report.trend}</p>
                    <p className="text-[10px] text-slate-400">Emission Trend</p>
                  </div>
                </div>
                <div className="flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border border-slate-700 bg-slate-900/40">
                  <div className="text-center">
                    <p className="text-base font-extrabold text-slate-100">{report.entriesSubmitted}</p>
                    <p className="text-[10px] text-slate-400">Entries Submitted</p>
                  </div>
                </div>
              </div>

              {/* Mine identification */}
              <section>
                <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Mine Identification</h4>
                <div className="bg-slate-900/50 rounded-xl px-4 py-1 border border-slate-800">
                  <Row label="Mine Name"          value={report.mineName} />
                  <Row label="Mine ID"            value={report.mineId} valueClass="text-slate-400 font-mono" />
                  <Row label="Region"             value={report.region} />
                  <Row label="State"              value={report.state} />
                  <Row label="Methane Risk Class" value={report.methaneRisk}
                       valueClass={RISK_STYLES[report.methaneRisk]?.text || 'text-slate-100'} />
                  <Row label="Reporting Period"   value={report.reportingPeriod} />
                  <Row label="Generated At"       value={new Date(report.generatedAt).toLocaleString('en-IN')} dim />
                </div>
              </section>

              {/* Operational metrics */}
              <section>
                <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Operational Metrics</h4>
                <div className="bg-slate-900/50 rounded-xl px-4 py-1 border border-slate-800">
                  <Row label="Total Coal Production"
                       value={`${report.totalCoalProductionT.toLocaleString('en-IN')} T`} />
                  <Row label="Total Carbon Footprint"
                       value={`${report.totalCarbonFootprinttCO2e} tCO2e`}
                       valueClass="text-amber-400" />
                  <Row label="Average Daily Footprint"
                       value={`${report.avgDailyFootprinttCO2e} tCO2e / day`} />
                  <Row label="Highest Emission Day"
                       value={report.highestEmissionDay
                         ? `${report.highestEmissionDay.date}  (${report.highestEmissionDay.value} tCO2e)`
                         : 'N/A'}
                       valueClass="text-red-400" />
                  <Row label="Lowest Emission Day"
                       value={report.lowestEmissionDay
                         ? `${report.lowestEmissionDay.date}  (${report.lowestEmissionDay.value} tCO2e)`
                         : 'N/A'}
                       valueClass="text-emerald-400" />
                </div>
              </section>

              {/* Compliance status */}
              <section>
                <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Compliance Status</h4>
                <div className="bg-slate-900/50 rounded-xl px-4 py-1 border border-slate-800">
                  <Row label="Entries Submitted"      value={`${report.entriesSubmitted} day(s)`} />
                  <Row label="Missing Submission Days"
                       value={report.missingSubmissionDays.length === 0
                         ? 'None — Full Compliance ✓'
                         : `${report.missingSubmissionDays.length} day(s) missing`}
                       valueClass={report.missingSubmissionDays.length === 0 ? 'text-emerald-400' : 'text-red-400'} />
                  {report.missingSubmissionDays.length > 0 && (
                    <div className="py-2 border-b border-slate-800/60">
                      <p className="text-slate-400 text-xs mb-1">Missing Dates</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {report.missingSubmissionDays.slice(0, 20).map(d => (
                          <span key={d} className="text-[10px] px-1.5 py-0.5 bg-red-500/10 border border-red-500/20 text-red-400 rounded font-mono">{d}</span>
                        ))}
                        {report.missingSubmissionDays.length > 20 && (
                          <span className="text-[10px] text-slate-500">+{report.missingSubmissionDays.length - 20} more</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* Recommendations */}
              <section>
                <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Recommendations</h4>
                <div className="space-y-2">
                  {report.recommendations.map((rec, i) => (
                    <div key={i} className="flex gap-3 p-3 bg-slate-900/50 rounded-xl border border-slate-800">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <p className="text-xs text-slate-300 leading-relaxed">{rec}</p>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-800 shrink-0">
          <p className="text-[10px] text-slate-600 text-center">
            Generated by SUDHAR Carbon Monitoring System · Government of India
          </p>
        </div>
      </div>
    </div>
  );
}
