import React, { useState, useRef } from 'react';
import { Home, Play, PlusSquare, Search, User, PenTool, Radio, Shapes, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { pendingMedia } from '../lib/pending-media';

interface BottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export default function BottomNav({ activeTab, setActiveTab }: BottomNavProps) {
  const [showMenu, setShowMenu] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const tabs = [
    { id: 'home', icon: Home, label: 'Home' },
    { id: 'shorts', icon: Play, label: 'Shorts' },
    { id: 'post', icon: PlusSquare, label: 'Post', special: true },
    { id: 'search', icon: Search, label: 'Search' },
    { id: 'profile', icon: User, label: 'Profile' },
  ];

  const creatorOptions = [
    { 
      id: 'write', 
      label: 'Write', 
      icon: PenTool, 
      color: 'bg-castl-blue',
      desc: 'reddit-style updates',
      mode: 'text'
    },
    { 
      id: 'media', 
      label: 'Post Media', 
      icon: Shapes, 
      color: 'bg-purple-500',
      desc: 'VIDEOS • PHOTOS • FILES',
      mode: 'media'
    },
    { 
      id: 'live', 
      label: 'Live (Beta)', 
      icon: Radio, 
      color: 'bg-red-500',
      desc: 'coming soon',
      mode: 'live'
    },
  ];

  const handleOptionClick = (option: typeof creatorOptions[0]) => {
    if (option.id === 'live') {
      alert("Live broadcasting coming soon.");
      return;
    }
    
    if (option.id === 'media') {
       fileInputRef.current?.click();
       return;
    }

    // Store selected mode in a way PostScreen can read it
    localStorage.setItem('castl_creator_mode', option.mode);
    setActiveTab('post');
    setShowMenu(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      pendingMedia.files = files;
      localStorage.setItem('castl_creator_mode', 'media');
      setActiveTab('post');
      setShowMenu(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {showMenu && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowMenu(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60]"
            />
            <motion.div 
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-[#0a0a0a] rounded-t-[3rem] p-8 pb-12 z-[70] border-t border-white/10"
            >
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-xl font-black italic uppercase tracking-tighter">Creator <span className="text-castl-blue not-italic">Menu.</span></h3>
                <button 
                  onClick={() => setShowMenu(false)}
                  className="p-3 bg-white/5 rounded-2xl text-white/40"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4">
                {creatorOptions.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => handleOptionClick(opt)}
                    className="w-full group flex items-center justify-between p-6 bg-white/5 border border-white/5 rounded-[2rem] hover:bg-white/10 transition-all active:scale-[0.98]"
                  >
                    <div className="flex items-center gap-5">
                      <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg", opt.color)}>
                        <opt.icon size={24} className="text-white" />
                      </div>
                      <div className="text-left">
                        <p className="font-black italic uppercase text-sm tracking-widest">{opt.label}</p>
                        <p className="text-[10px] text-white/30 font-bold uppercase tracking-tighter">{opt.desc}</p>
                      </div>
                    </div>
                    {opt.id === 'live' && (
                      <span className="text-[8px] font-black bg-red-500/20 text-red-500 px-2 py-1 rounded-md uppercase">Beta</span>
                    )}
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-castl-black/80 backdrop-blur-xl border-t border-white/10 px-6 py-3 flex items-center justify-between z-50">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              onClick={() => {
                if (tab.special) {
                  setShowMenu(true);
                } else {
                  setActiveTab(tab.id);
                }
              }}
              className={cn(
                "flex flex-col items-center justify-center transition-all duration-300",
                isActive ? "text-castl-blue scale-110" : "text-white/40 hover:text-white/70",
                tab.special && "bg-castl-blue text-white p-2 rounded-xl -mt-8 shadow-lg shadow-castl-blue/20"
              )}
            >
              <Icon size={tab.special ? 28 : 24} strokeWidth={isActive ? 2.5 : 2} />
              {!tab.special && <span className="text-[10px] mt-1 font-medium">{tab.label}</span>}
            </button>
          );
        })}
      </nav>
      <input 
        type="file" 
        multiple 
        ref={fileInputRef} 
        className="hidden" 
        onChange={handleFileChange} 
        accept="image/*,video/*,application/*"
      />
    </>
  );
}
