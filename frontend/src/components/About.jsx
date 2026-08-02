import React from 'react';
import { Users } from 'lucide-react';
import aboutHero from '../assests/about_hero.png';
import visionImage from '../assests/vision.png';
import impactImage from '../assests/impact.png';



export default function About({ onNavigateRegister }) {
  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-20">

      {/* ── Hero Section ── */}
      <div className="space-y-6">
        <h1 className="text-4xl font-extrabold italic text-center text-slate-100">
          About <span className="text-[#00FF00]">SUDHAR</span>
        </h1>

        {/* Full hero image */}
        <div className="w-full rounded-2xl overflow-hidden shadow-2xl">
          <img src={aboutHero} alt="About SUDHAR" className="w-full h-auto object-cover" />
        </div>
      </div>

      <hr className="border-slate-700" />

      {/* ── Mission ── */}
      <div className="space-y-4 max-w-2xl">
        <h2 className="text-2xl font-bold">
          <span className="italic text-[#00FF00]">Our Mission</span> is to...
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          provide accurate and real-time data on the carbon footprint produced by coal mines across the nation, enabling informed decisions for a sustainable future.
        </p>
      </div>

      {/* ── Story Timeline ── */}
      <div className="space-y-6 text-center">
        <h2 className="text-3xl font-bold text-slate-100">Our Story</h2>
        <p className="text-xs text-slate-400 max-w-2xl mx-auto">
          Started as a small initiative, has now grown into a comprehensive tool used by government entities to monitor and reduce carbon footprints.
        </p>

        <div className="relative mt-8">
          <div className="absolute top-3 left-0 right-0 h-0.5 bg-slate-700" />
          <div className="flex justify-between relative z-10">
            {['February', 'March', 'April', 'May', 'June', 'July', 'August'].map((month, i) => (
              <div key={month} className="flex flex-col items-center gap-2">
                <div className={`w-3 h-3 rounded-full border-2 ${i === 0 ? 'bg-emerald-400 border-emerald-400' : 'bg-slate-700 border-slate-500'}`} />
                <span className="text-[10px] text-slate-400">{month}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#252d3a] p-6 rounded-2xl border border-slate-700 text-left max-w-2xl mx-auto space-y-2 mt-6">
          <span className="text-xs font-bold text-[#00FF00]">Conception of the Idea</span>
          <p className="text-xs text-slate-300 leading-relaxed">
            The rising global concern over carbon emissions and their impact on climate change led to the conception of our project. Our team recognized the need for a comprehensive platform to monitor the carbon footprint produced by coal mines, aiming to drive actionable insights and promote sustainability.
          </p>
        </div>
      </div>

      {/* ── Vision ── */}
      <div className="flex rounded-2xl overflow-hidden min-h-[420px]">
        {/* Left: image */}
        <div className="w-1/2 flex-shrink-0">
          <img src={visionImage} alt="Our Vision" className="w-full h-full object-cover" />
        </div>
        {/* Right: content */}
        <div className="w-1/2 bg-[#252d3a] flex flex-col justify-center px-10 py-10 space-y-8">
          <h2 className="text-4xl font-bold text-slate-100 text-center">Our Vision</h2>
          <p className="text-sm text-slate-300 leading-relaxed text-center italic">
            "At the heart of SUDHAR lies a deep commitment to sustainability and environmental stewardship. Our vision is not just about monitoring carbon footprints but about fostering a world where every decision is guided by an awareness of its impact on our planet. We believe in a future where technology and innovation lead the way to a healthier, more sustainable world for generations to come."
          </p>
          <div className="flex justify-between gap-4 pt-2">
            {[
              { label: 'Promoting Environmental Awareness' },
              { label: 'Empowering Informed Decisions' },
              { label: 'Driving Sustainable Innovation' },
              { label: 'Fostering Global Collaboration' },
              { label: 'Building a legacy for Future Generation' },
            ].map(({ label }) => (
              <div key={label} className="flex flex-col items-center gap-2 text-center flex-1">
                <div className="w-12 h-12 rounded-full bg-slate-600/40 flex items-center justify-center text-emerald-400 text-xl">🌿</div>
                <span className="text-[10px] text-emerald-400 font-semibold leading-tight">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Impact ── */}
      <div className="flex rounded-3xl overflow-hidden min-h-[320px]">
        {/* Left: content */}
        <div className="w-1/2 bg-[#1e2330] flex flex-col justify-center px-10 py-10 space-y-6">
          <h2 className="text-5xl font-extrabold text-slate-100">The Impact</h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            "Our platform has already been deployed in Many coal mines, allowing for real-time monitoring of carbon emissions. In just six months, these mines have collectively reduced their emissions by 7%, contributing to a cleaner, more sustainable future. Our goal is to expand this impact, aiming to reduce carbon emissions by 200 tons by 2025."
          </p>
          <div className="flex gap-16 pt-2">
            <div>
              <p className="text-5xl font-extrabold text-red-400">13+</p>
              <p className="text-sm text-red-400 mt-1">Coal Mines Registered</p>
            </div>
            <div>
              <p className="text-5xl font-extrabold text-red-400">7%</p>
              <p className="text-sm text-red-400 mt-1">Carbon Emmision reduction</p>
            </div>
          </div>
        </div>
        {/* Right: image */}
        <div className="w-1/2 flex-shrink-0">
          <img src={impactImage} alt="The Impact" className="w-full h-full object-cover" />
        </div>
      </div>

      {/* ── Team ── */}
      <div className="space-y-6">
        <h2 className="text-2xl font-bold text-center text-slate-100">Meet the Team behind SUDHAR</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { name: 'Abhay Anand', role: 'Lead Developer', desc: 'Full-stack developer specializing in React and GIS map visualizations.' },
            { name: 'Vaibhav Khandelwal', role: 'Lead Developer', desc: 'Backend engineer focused on carbon predictive modeling.' },
            { name: 'Priyanshu Roy', role: 'Data Analyst', desc: 'Data scientist analyzing IPCC emission factors for mining.' },
          ].map((member, idx) => (
            <div key={idx} className="bg-[#252d3a] p-6 rounded-2xl border border-slate-700 text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-slate-700 border border-slate-600 mx-auto flex items-center justify-center text-emerald-400">
                <Users className="w-8 h-8" />
              </div>
              <h3 className="text-sm font-bold text-slate-100">{member.name}</h3>
              <p className="text-xs text-emerald-400 font-medium">{member.role}</p>
              <p className="text-[11px] text-slate-400">{member.desc}</p>
            </div>
          ))}
        </div>
      </div>


    </div>
  );
}
