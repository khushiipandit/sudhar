import React from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend } from 'recharts';

export default function TrendChart({ trendData }) {
  return (
    <div className="mt-4">
      <h4 className="text-xs font-semibold text-slate-300 mb-2">Historical vs Predicted Trend</h4>
      <div className="h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={trendData}>
            <XAxis dataKey="time" stroke="#64748b" fontSize={10} />
            <YAxis stroke="#64748b" fontSize={10} />
            <Tooltip contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155' }} />
            <Legend wrapperStyle={{ fontSize: '10px' }} />
            <Line type="monotone" dataKey="actualCO2" name="Actual CO2" stroke="#38bdf8" strokeWidth={2} />
            <Line type="monotone" dataKey="predictedCO2" name="Predicted CO2" stroke="#10b981" strokeDasharray="4 4" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}