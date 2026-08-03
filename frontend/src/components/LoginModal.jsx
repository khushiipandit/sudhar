import React, { useState } from 'react';
import { buildApiUrl } from '../lib/api';
import { X } from 'lucide-react';

export default function LoginModal({ onLogin, onClose, onGoRegister }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(buildApiUrl('/api/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personalEmail: email, password }),
      });
      const json = await res.json();
      if (!res.ok) { setError(json.error || 'Login failed'); return; }
      console.log(json);
      onLogin(json);
    } catch {
      setError('Cannot connect to server. Is the backend running?');
    } finally {
      setLoading(false);
    }
  };

  const inputCls = "w-full bg-slate-800 border border-slate-700 p-2.5 rounded-lg text-slate-100 outline-none focus:border-emerald-400 placeholder:text-slate-500 text-xs";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-[#1a212b] border border-slate-700 rounded-2xl p-8 w-full max-w-sm shadow-2xl space-y-5 relative">
        <button onClick={onClose} className="absolute top-4 right-4 text-slate-500 hover:text-slate-300">
          <X className="w-4 h-4" />
        </button>

        <div className="text-center space-y-1">
          <h2 className="text-xl font-extrabold text-emerald-400">Login to SUDHAR</h2>
          <p className="text-xs text-slate-400">Use your registered email and password</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Email Address</label>
            <input type="email" required placeholder="name@domain.com" value={email} onChange={e => setEmail(e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Password</label>
            <input type="password" required placeholder="Your password" value={password} onChange={e => setPassword(e.target.value)} className={inputCls} />
          </div>

          {error && <p className="text-xs text-red-400 text-center">{error}</p>}

          <button type="submit" disabled={loading} className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold rounded-lg">
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Don't have an account?{' '}
          <button onClick={onGoRegister} className="text-emerald-400 hover:underline font-semibold">Register here</button>
        </p>
      </div>
    </div>
  );
}
