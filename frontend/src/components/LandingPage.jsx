import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Mail, Phone, MapPin, Twitter, Instagram, Github } from 'lucide-react';

const capabilities = [
  {
    title: "Real-Time Monitoring",
    desc: "Live carbon emission tracking directly from mine extraction metrics, enabling prompt responses to any spike or anomaly.",
    // IMAGE: rename your image to 'cap_realtime.png' and place in /src/assests/
    img: "/src/assests/cap_realtime.png",
    left: true,
  },
  {
    title: "Automated Reporting",
    desc: "Automatically generates detailed reports on emissions, compliance, and plant performance, ensuring seamless regulatory oversight.",
    // IMAGE: rename your image to 'cap_reporting.png' and place in /src/assests/
    img: "/src/assests/cap_reporting.png",
    left: false,
  },
  {
    title: "Nationwide Compliance Tracking",
    desc: "Monitor and enforce compliance with environmental regulations, standards, and private mandates nationwide.",
    // IMAGE: rename your image to 'cap_compliance.png' and place in /src/assests/
    img: "/src/assests/cap_compliance.png",
    left: true,
  },
  {
    title: "Data Verification and Accuracy",
    desc: "Ensure the integrity and reliability of all data with built-in verification processes that flag inconsistencies and errors.",
    // IMAGE: rename your image to 'cap_data.png' and place in /src/assests/
    img: "/src/assests/cap_data.png",
    left: false,
  },
  {
    title: "Historical Data Analysis",
    desc: "Access and analyze historical emission data to identify trends, patterns, and opportunities for improvement.",
    // IMAGE: rename your image to 'cap_history.png' and place in /src/assests/
    img: "/src/assests/cap_history.png",
    left: true,
  },
  {
    title: "User-Friendly Dashboard",
    desc: "Navigate effortlessly with an intuitive dashboard designed for both government officials and mine operators.",
    // IMAGE: rename your image to 'cap_dashboard.png' and place in /src/assests/
    img: "/src/assests/cap_dashboard.png",
    left: false,
  },
  {
    title: "Custom Alerts and Notification",
    desc: "Receive custom alerts for critical events, such as emission spikes or non-compliance, ensuring timely action.",
    // IMAGE: rename your image to 'cap_alerts.png' and place in /src/assests/
    img: "/src/assests/cap_alerts.png",
    left: true,
  },
];

const impactStats = [
  {
    value: "500+",
    label: "Coal Mines Monitored Nationwide.",
    // IMAGE: rename your image to 'impact_500.png' and place in /src/assests/
    img: "/src/assests/impact_500.png",
  },
  {
    value: "10%",
    label: "Reduction in Carbon Emissions Over 2 Years.",
    // IMAGE: rename your image to 'impact_10.png' and place in /src/assests/
    img: "/src/assests/impact_10.png",
  },
  {
    value: "100%",
    label: "Compliance rate Achieved in 2023.",
    // IMAGE: rename your image to 'impact_100.png' and place in /src/assests/
    img: "/src/assests/impact_100.png",
  },
];

const testimonials = [
  {
    quote: "Thanks to SUDHAR, we've significantly reduced our carbon emissions and improved compliance.",
    name: "Rosita Roy",
    role: "Plant Manager",
    company: "XYZ Coal Mine",
    // IMAGE: rename your image to 'testimonial_1.png' and place in /src/assests/
    avatar: "/src/assests/testimonial_1.png",
  },
];

export default function LandingPage({ onEnterDashboard, onNavigateRegister }) {
  const [slide, setSlide] = useState(0);

  const heroSlides = [
    { image: "/src/assests/c1.png" },
    { image: "/src/assests/c2.png" },
    { image: "/src/assests/c3.png" },
  ];

  return (
    <div className="bg-[#0d1117] text-white">

      {/* ── HERO ── */}
      <section className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden">
        {/* Background image */}
        <div
          className="absolute inset-0 bg-cover bg-center brightness-40 transition-all duration-700"
          style={{ backgroundImage: `url(${heroSlides[slide].image})` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-[#0d1117]" />

        {/* Prev / Next */}
        <button
          onClick={() => setSlide(p => (p === 0 ? heroSlides.length - 1 : p - 1))}
          className="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 bg-black/50 hover:bg-black/80 rounded-full flex items-center justify-center border border-slate-700"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          onClick={() => setSlide(p => (p === heroSlides.length - 1 ? 0 : p + 1))}
          className="absolute right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 bg-black/50 hover:bg-black/80 rounded-full flex items-center justify-center border border-slate-700"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        <div className="relative z-10 text-center max-w-3xl px-6 space-y-6 mt-16">
          <h1 className="text-4xl sm:text-6xl font-extrabold leading-tight">
            Ensuring Accountability,track<br />across the Nation
          </h1>
          <p className="text-slate-300 text-sm max-w-xl mx-auto">
            A comprehensive platform for real-time data entry and monitoring, enabling government oversight of carbon emissions at coal mines nationwide.
          </p>
          <div className="flex justify-center gap-4">
            <button
              onClick={onNavigateRegister}
              className="px-6 py-2.5 bg-black/70 hover:bg-black text-white font-semibold rounded-full border border-slate-600 transition text-sm"
            >
              Register
            </button>
            <button
              onClick={onEnterDashboard}
              className="px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-black font-semibold rounded-full transition text-sm"
            >
              Learn More
            </button>
          </div>
        </div>

        {/* CTA buttons row */}
        <div className="relative z-10 flex flex-col sm:flex-row gap-4 mt-16 px-6">
          <button className="flex items-center gap-3 bg-emerald-500 hover:bg-emerald-400 text-black font-bold px-8 py-4 rounded-xl text-sm transition">
            Calculate carbon footprint
            {/* IMAGE: rename icon to 'icon_carbon.png' */}
            <img src="/src/assests/icon_carbon.png" alt="" className="w-8 h-8 object-contain" onError={e => e.target.style.display='none'} />
          </button>
          <button className="flex items-center gap-3 bg-emerald-500 hover:bg-emerald-400 text-black font-bold px-8 py-4 rounded-xl text-sm transition">
            Monitor carbon footprint
            {/* IMAGE: rename icon to 'icon_monitor.png' */}
            <img src="/src/assests/icon_monitor.png" alt="" className="w-8 h-8 object-contain" onError={e => e.target.style.display='none'} />
          </button>
        </div>
      </section>

      {/* ── WHAT IS SUDHAR ── */}
      <section className="py-20 px-6 max-w-6xl mx-auto text-center space-y-10">
        <h2 className="text-3xl font-bold">What is Sudhar</h2>
        <div className="grid md:grid-cols-2 gap-10 items-center text-left">
          <div className="space-y-4 text-slate-300 text-sm leading-relaxed">
            <p>
              It reflects our platform's <span className="text-emerald-400 font-semibold">mission</span> to help coal plants reduce their carbon footprint, leading to a more sustainable future.
            </p>
            <p>
              <strong className="text-white">S</strong>ustainable <strong className="text-white">U</strong>tilization of <strong className="text-white">D</strong>ata for <strong className="text-white">H</strong>olistic <strong className="text-white">A</strong>ssessment and <strong className="text-white">R</strong>ecommendations.
            </p>
            <p>
              Through <span className="text-emerald-400 font-semibold">real-time monitoring, data-driven insights</span> and <span className="text-emerald-400 font-semibold">actionable recommendations</span>, Sudhar empowers coal mines to mitigate their environmental impacts by suggesting practical measures such as <em>afforestation, adoption of electric vehicles</em> and other <em>green initiatives</em>.
            </p>
            <p className="text-center text-slate-400 italic text-xs">Sudhar is not just a name it’s a Vision</p>
          </div>

          {/* Circular image cluster */}
          <div className="relative flex items-center justify-center h-64">
            {/* IMAGE: rename to 'what_center.png', 'what_left.png', 'what_right.png', 'what_top.png', 'what_bottom.png' */}
            <div className="w-24 h-24 rounded-full border-2 border-emerald-500/40 overflow-hidden bg-slate-800 z-10">
              <img src="/src/assests/v5.png" alt="" className="w-full h-full object-cover" onError={e => { e.target.parentElement.style.background='#1e293b'; }} />
            </div>
            {[
              { cls: "absolute top-0 left-1/4 w-16 h-16", img: "v1.png" },
              { cls: "absolute bottom-0 left-1/4 w-16 h-16", img: "v2.png" },
              { cls: "absolute top-4 right-1/4 w-14 h-14", img: "v3.png" },
              { cls: "absolute bottom-4 right-1/4 w-14 h-14", img: "v4.png" },
            ].map(({ cls, img }) => (
              <div key={img} className={`${cls} rounded-full border border-emerald-500/30 overflow-hidden bg-slate-800`}>
                <img src={`/src/assests/${img}`} alt="" className="w-full h-full object-cover" onError={e => { e.target.parentElement.style.background='#1e293b'; }} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── KEY CAPABILITIES ── */}
      <section className="py-16 px-6 max-w-5xl mx-auto space-y-12">
        <h2 className="text-3xl font-bold text-center">Key Capabilities</h2>
        {capabilities.map((cap, i) => (
          <div key={i} className={`flex flex-col md:flex-row ${cap.left ? '' : 'md:flex-row-reverse'} items-center gap-8`}>
            {/* Text card */}
            <div className="flex-1 bg-[#1a212b] border border-slate-700 rounded-2xl p-6 space-y-2">
              <div className="flex items-center gap-3">
                <span className="w-3 h-3 rounded-full bg-slate-600 border border-slate-500" />
                <h3 className="font-bold text-slate-100 text-sm">{cap.title}</h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{cap.desc}</p>
            </div>
            {/* Connector dot */}
            <div className="hidden md:flex w-4 h-4 rounded-full bg-slate-600 border-2 border-slate-500 shrink-0" />
            {/* Image */}
            <div className="flex-1 flex justify-center">
              <div className="w-40 h-32 rounded-xl overflow-hidden bg-slate-800">
                <img src={cap.img} alt={cap.title} className="w-full h-full object-cover" onError={e => { e.target.parentElement.style.background='#1e293b'; }} />
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* ── MAKING A DIFFERENCE ── */}
      <section className="py-16 px-6 max-w-5xl mx-auto space-y-10">
        <h2 className="text-3xl font-bold text-center">Making a Difference</h2>
        <p className="text-center text-slate-400 text-sm font-semibold">Impact Statistics</p>
        <div className="grid md:grid-cols-3 gap-6">
          {impactStats.map((stat, i) => (
            <div key={i} className="bg-[#1a212b] border border-slate-700 rounded-2xl p-6 flex flex-col items-center gap-4 text-center">
              <p className="text-2xl font-extrabold text-slate-100">{stat.value}</p>
              <p className="text-xs text-slate-400">{stat.label}</p>
              <div className="w-20 h-20 rounded-xl overflow-hidden bg-slate-800">
                <img src={stat.img} alt={stat.label} className="w-full h-full object-cover" onError={e => { e.target.parentElement.style.background='#1e293b'; }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── TESTIMONIALS ── */}
      <section className="py-16 px-6 max-w-5xl mx-auto space-y-8">
        <h2 className="text-3xl font-bold text-center">What Our Users say</h2>
        <div className="bg-[#1a212b] border border-slate-700 rounded-3xl p-10 flex flex-col md:flex-row items-center gap-8">
          <div className="flex-1 space-y-4">
            <p className="text-xl italic text-slate-200 leading-relaxed">
              "Thanks to <span className="text-emerald-400 font-bold not-italic">SUDHAR</span>, we've significantly reduced our carbon emissions and improved compliance."
            </p>
            <div>
              <p className="font-bold text-slate-100 text-sm">{testimonials[0].name}</p>
              <p className="text-xs text-slate-400">{testimonials[0].role}</p>
              <p className="text-xs text-slate-400">{testimonials[0].company}</p>
            </div>
          </div>
          {/* IMAGE: rename to 'testimonial_1.png' */}
          <div className="w-32 h-32 rounded-full overflow-hidden bg-slate-800 shrink-0 border-2 border-emerald-500/30">
            <img src={testimonials[0].avatar} alt="User" className="w-full h-full object-cover" onError={e => { e.target.parentElement.style.background='#1e293b'; }} />
          </div>
        </div>
        {/* Dots */}
        <div className="flex justify-center gap-2">
          {[0, 1, 2].map(i => (
            <span key={i} className={`w-2 h-2 rounded-full ${i === 0 ? 'bg-emerald-400' : 'bg-slate-600'}`} />
          ))}
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="bg-[#0a0f15] border-t border-slate-800 pt-12 pb-6 px-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8 text-xs text-slate-400">
          {/* Logo + desc */}
          <div className="space-y-3 md:col-span-1">
            <div className="flex items-center gap-2">
              <img src="/src/assests/logo.png" alt="Sudhar" className="w-8 h-8 object-contain" />
              <span className="text-emerald-400 font-bold text-sm">Sudhar</span>
            </div>
            <p className="leading-relaxed">
              Our platform is dedicated to empowering coal mines and government entities to monitor, manage, and reduce carbon emissions effectively. Together, we can build a more sustainable future.
            </p>
          </div>

          {/* Nav links */}
          <div className="space-y-2">
            <p className="font-bold text-slate-200 mb-3">Home</p>
            {['About Us', 'Services', 'Contact Us', 'FAQs'].map(l => (
              <p key={l} className="hover:text-slate-200 cursor-pointer">{l}</p>
            ))}
          </div>

          {/* Contact */}
          <div className="space-y-2">
            <p className="font-bold text-slate-200 mb-3">Contact Details</p>
            <p className="flex items-center gap-2"><Mail className="w-3 h-3 text-emerald-400" /> sudhar453@gmail.com</p>
            <p className="flex items-center gap-2"><Phone className="w-3 h-3 text-emerald-400" /> +91 1800-123-5673</p>
            <p className="flex items-center gap-2"><MapPin className="w-3 h-3 text-emerald-400" /> Sudhar Sustainability<br />New Delhi, India</p>
          </div>

          {/* Language + Newsletter */}
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="font-bold text-slate-200">Language & Currency</p>
              <select className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-300 w-full outline-none">
                <option>English</option>
                <option>Hindi</option>
              </select>
              <select className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-300 w-full outline-none">
                <option>INR</option>
                <option>USD</option>
              </select>
            </div>
          </div>
        </div>

        {/* Newsletter */}
        <div className="max-w-6xl mx-auto mt-8 border-t border-slate-800 pt-6 space-y-3">
          <p className="text-xs font-bold text-slate-200">Subscribe to our newsletter</p>
          <p className="text-xs text-slate-500">The latest news, articles, and resources, sent to your inbox weekly.</p>
          <div className="flex gap-2 max-w-sm">
            <input
              type="email"
              placeholder="Enter your email"
              className="bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-lg text-xs text-slate-200 w-full outline-none"
            />
            <button className="bg-emerald-500 hover:bg-emerald-400 text-black px-4 py-1.5 rounded-lg font-bold text-xs">Subscribe</button>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="max-w-6xl mx-auto mt-6 pt-4 border-t border-slate-800/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-500">
          <p>© 2025 Zika, Inc. All rights reserved.</p>
          <div className="flex gap-4">
            <Twitter className="w-4 h-4 hover:text-slate-300 cursor-pointer" />
            <Instagram className="w-4 h-4 hover:text-slate-300 cursor-pointer" />
            <Github className="w-4 h-4 hover:text-slate-300 cursor-pointer" />
          </div>
        </div>
      </footer>
    </div>
  );
}
