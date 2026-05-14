import React, { useState } from 'react';
import { Search as SearchIcon, TrendingUp, Hash, Users, MapPin, ChevronRight } from 'lucide-react';
import { TOPICS, CITIES } from '../constants';

export default function Search() {
  const [query, setQuery] = useState('');

  return (
    <div className="flex flex-col min-h-screen bg-castl-black p-6 space-y-8">
      <header className="space-y-4">
        <h2 className="text-3xl font-bold tracking-tighter">Search</h2>
        <div className="relative">
          <SearchIcon size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20" />
          <input 
            type="text" 
            placeholder="Cities, Reporters, Topics..."
            className="w-full bg-white/5 border border-white/5 py-4 pl-12 pr-4 rounded-2xl focus:outline-none focus:border-castl-blue/50 transition-all font-medium"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </header>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-widest text-white/40">Trending in India</h3>
          <TrendingUp size={16} className="text-castl-blue" />
        </div>
        <div className="space-y-2">
          {['#DelhiPolice', '#CUET2026', '#IPLHighlights', '#LocalElections', '#MetroNews'].map((tag) => (
             <div key={tag} className="flex items-center justify-between p-4 bg-castl-surface border border-white/5 rounded-2xl hover:bg-white/5 transition-all cursor-pointer">
                <div className="flex items-center gap-3">
                   <div className="w-10 h-10 bg-white/5 rounded-full flex items-center justify-center text-castl-blue">
                      <Hash size={18} />
                   </div>
                   <div>
                      <p className="font-bold">{tag}</p>
                      <p className="text-[10px] text-white/40">12.4K reports today</p>
                   </div>
                </div>
                <ChevronRight size={16} className="text-white/20" />
             </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-widest text-white/40">Hot Communities</h3>
          <Users size={16} className="text-castl-blue" />
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
          {TOPICS.map((topic) => (
            <div key={topic} className="min-w-[140px] p-4 bg-castl-surface border border-white/5 rounded-3xl space-y-3">
               <div className="w-12 h-12 bg-castl-blue/20 rounded-2xl flex items-center justify-center text-castl-blue">
                  <Waves size={24} className="" />
               </div>
               <div>
                  <p className="font-bold text-sm tracking-tight">{topic}</p>
                  <p className="text-[10px] text-white/40 tracking-tight">8.5K members</p>
               </div>
               <button className="w-full py-2 bg-white/5 rounded-xl text-[10px] font-bold hover:bg-white/10 transition-all">Join</button>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4 pb-20">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-widest text-white/40">Nearby Cities</h3>
          <MapPin size={16} className="text-castl-blue" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {CITIES.slice(0, 4).map((city) => (
            <div key={city} className="p-4 bg-castl-surface border border-white/5 rounded-2xl flex items-center justify-between group cursor-pointer hover:border-castl-blue/30 transition-all">
               <span className="font-bold text-sm">{city}</span>
               <div className="w-2 h-2 bg-castl-accent rounded-full group-hover:animate-ping" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Waves({ size, className }: { size: number, className: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M2 6c.6.5 1.2 1 2.5 1C5.8 7 7 6 7 6s1.2-1 2.5-1c1.3 0 2.5 1 2.5 1s1.2 1 2.5 1c1.3 0 2.5-1 2.5-1s1.2-1 2.5-1 2.5 1 2.5 1" />
      <path d="M2 12c.6.5 1.2 1 2.5 1 1.3 0 2.5-1 2.5-1s1.2-1 2.5-1c1.3 0 2.5 1 2.5 1s1.2 1 2.5 1c1.3 0 2.5-1 2.5-1s1.2-1 2.5-1 2.5 1 2.5 1" />
      <path d="M2 18c.6.5 1.2 1 2.5 1 1.3 0 2.5-1 2.5-1s1.2-1 2.5-1c1.3 0 2.5 1 2.5 1s1.2 1 2.5 1c1.3 0 2.5-1 2.5-1s1.2-1 2.5-1 2.5 1 2.5 1" />
    </svg>
  );
}
