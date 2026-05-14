import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, MapPin, Globe, Navigation, Search, Map as MapIcon, 
  ChevronRight, Check, Loader2, Globe2
} from 'lucide-react';
import { useLocation } from '../contexts/LocationContext';
import { cn } from '../lib/utils';

interface LocationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function LocationModal({ isOpen, onClose }: LocationModalProps) {
  const { mode, city, setMode, setManualCity, refreshLocation, loading } = useLocation();
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    if (!searchQuery || searchQuery.length < 3) {
      setSuggestions([]);
      return;
    }

    const timeoutId = setTimeout(async () => {
      setIsSearching(true);
      try {
        const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=5&addressdetails=1`);
        const data = await response.json();
        
        // Map Nominatim data to a format we can use
        const mappedSuggestions = data.map((item: any) => ({
          place_id: item.place_id,
          display_name: item.display_name,
          city: item.address.city || item.address.town || item.address.village || item.address.state_district || item.display_name.split(',')[0],
          secondary: item.display_name.split(',').slice(1).join(',').trim(),
          lat: parseFloat(item.lat),
          lon: parseFloat(item.lon)
        }));
        
        setSuggestions(mappedSuggestions);
      } catch (err) {
        console.error("Nominatim search failed:", err);
      } finally {
        setIsSearching(false);
      }
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  const handleSelectSuggestion = (suggestion: any) => {
    setManualCity(suggestion.city, { lat: suggestion.lat, lng: suggestion.lon });
    setSearchQuery('');
    setSuggestions([]);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
          />
          <motion.div 
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-castl-surface border-t border-white/10 rounded-t-[2.5rem] z-[101] overflow-hidden flex flex-col max-h-[85vh]"
          >
            {/* Handle bar */}
            <div className="w-12 h-1.5 bg-white/10 rounded-full mx-auto mt-4 mb-6" />

            <div className="px-8 pb-4 flex items-center justify-between">
              <h2 className="text-2xl font-black tracking-tighter text-white">SET YOUR <span className="text-castl-blue">VIBE.</span></h2>
              <button onClick={onClose} className="w-10 h-10 bg-white/5 rounded-full flex items-center justify-center text-white/40">
                <X size={20} />
              </button>
            </div>

            <div className="px-8 space-y-4 mb-6">
              <div className="relative group">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-castl-blue transition-colors">
                  <Search size={18} />
                </div>
                <input 
                  type="text"
                  placeholder="Enter city or locality..."
                  className="w-full bg-white/5 border border-white/5 p-4 pl-12 rounded-2xl focus:outline-none focus:border-castl-blue/50 transition-all font-bold text-white"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {isSearching && (
                  <div className="absolute right-4 top-1/2 -translate-y-1/2">
                    <Loader2 size={18} className="text-castl-blue animate-spin" />
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-12 no-scrollbar space-y-6">
              {suggestions.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold text-white/20 uppercase tracking-[0.2em] ml-2">City Suggestions</p>
                  {suggestions.map((p) => (
                    <button 
                      key={p.place_id}
                      onClick={() => handleSelectSuggestion(p)}
                      className="w-full text-left bg-white/5 p-4 rounded-3xl flex items-center justify-between group hover:bg-castl-blue/10 transition-all border border-transparent hover:border-castl-blue/20"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-white/5 rounded-2xl flex items-center justify-center text-white/20 group-hover:text-castl-blue">
                          <MapIcon size={18} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-sm text-white truncate">{p.city}</p>
                          <p className="text-[10px] text-white/30 truncate">{p.secondary}</p>
                        </div>
                      </div>
                      <ChevronRight size={16} className="text-white/10 group-hover:text-castl-blue" />
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    <p className="text-[10px] font-bold text-white/20 uppercase tracking-[0.2em] ml-2">Location Feed</p>
                    
                    <button 
                      onClick={() => {
                        setMode('local');
                        onClose();
                      }}
                      className={cn(
                        "w-full text-left p-5 rounded-3xl border transition-all flex items-center justify-between group",
                        mode === 'local' ? "bg-castl-blue border-castl-blue text-white shadow-lg shadow-castl-blue/20" : "bg-white/5 border-white/5 text-white/60 hover:bg-white/10"
                      )}
                    >
                      <div className="flex items-center gap-4">
                        <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center", mode === 'local' ? "bg-white/20" : "bg-white/5")}>
                          <Navigation size={22} className={cn(mode === 'local' ? "text-white" : "text-castl-blue")} fill={mode === 'local' ? 'white' : 'transparent'} />
                        </div>
                        <div>
                          <p className="font-black text-base italic">Local Pulse</p>
                          <p className={cn("text-xs font-medium", mode === 'local' ? "text-white/70" : "text-white/30")}>Your current GPS location</p>
                        </div>
                      </div>
                      {mode === 'local' && <div className="w-6 h-6 bg-white/20 rounded-full flex items-center justify-center"><Check size={14} /></div>}
                    </button>

                    <button 
                      onClick={() => {
                        setMode('global');
                        onClose();
                      }}
                      className={cn(
                        "w-full text-left p-5 rounded-3xl border transition-all flex items-center justify-between group",
                        mode === 'global' ? "bg-castl-blue border-castl-blue text-white shadow-lg shadow-castl-blue/20" : "bg-white/5 border-white/5 text-white/60 hover:bg-white/10"
                      )}
                    >
                      <div className="flex items-center gap-4">
                        <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center", mode === 'global' ? "bg-white/20" : "bg-white/5")}>
                          <Globe2 size={22} className={cn(mode === 'global' ? "text-white" : "text-castl-blue")} />
                        </div>
                        <div>
                          <p className="font-black text-base italic leading-none mb-1 text-white">Global Feed 🌍</p>
                          <p className={cn("text-xs font-medium", mode === 'global' ? "text-white/70" : "text-white/30")}>India-wide trends & World news</p>
                        </div>
                      </div>
                      {mode === 'global' && <div className="w-6 h-6 bg-white/20 rounded-full flex items-center justify-center"><Check size={14} /></div>}
                    </button>
                  </div>

                  {mode === 'manual' && (
                    <div className="space-y-2">
                       <p className="text-[10px] font-bold text-white/20 uppercase tracking-[0.2em] ml-2">Active City</p>
                       <div className="bg-castl-blue/20 border border-castl-blue/30 p-5 rounded-3xl flex items-center justify-between">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-castl-blue rounded-2xl flex items-center justify-center text-white">
                              <MapPin size={22} />
                            </div>
                            <div>
                               <p className="font-black text-base italic text-white uppercase tracking-tighter">{city}</p>
                               <p className="text-[10px] uppercase font-bold text-castl-blue tracking-widest">Manual Mode Active</p>
                            </div>
                          </div>
                          <button 
                            onClick={refreshLocation}
                            className="text-white/40 hover:text-white transition-colors"
                          >
                             <Loader2 size={20} className={loading ? "animate-spin" : ""} />
                          </button>
                       </div>
                    </div>
                  )}

                  <div className="pt-4">
                    <p className="text-center text-[10px] font-bold text-white/20 uppercase tracking-[0.3em] leading-tight px-8">
                       Selecting a city updates your news feed, local communities, and verified reporters.
                    </p>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
