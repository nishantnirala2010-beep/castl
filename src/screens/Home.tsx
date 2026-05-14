import React, { useState, useEffect, useRef } from 'react';
import { collection, query, orderBy, limit, onSnapshot, where } from 'firebase/firestore';
import { db } from '../firebase';
import { Post, UserProfile } from '../types';
import PostCard from '../components/PostCard';
import { MapPin, Bell, Search, Filter, ChevronDown, Globe, Shield, RefreshCw } from 'lucide-react';
import { LayoutGroup, motion, useMotionValue, useTransform, animate, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { useLocation } from '../contexts/LocationContext';
import LocationModal from '../components/LocationModal';
import { useAIModeration } from '../hooks/useAIModeration';

interface HomeProps {
  profile: UserProfile | null;
  onPostClick?: () => void;
  onProfileClick?: (uid: string) => void;
  isTeamMember?: boolean;
  onCoordinationClick?: () => void;
}

export default function Home({ profile, onPostClick, onProfileClick, isTeamMember, onCoordinationClick }: HomeProps) {
  const [activeHomeTab, setActiveHomeTab] = useState('For You');
  const [posts, setPosts] = useState<Post[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const { city, mode, loading: locationLoading } = useLocation();
  const { triggerAIAutonomousPost } = useAIModeration();

  // Pull to Refresh State
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const pullY = useMotionValue(0);
  const pullOpacity = useTransform(pullY, [0, 80], [0, 1]);
  const pullRotate = useTransform(pullY, [0, 100], [0, 360]);

  // Autonomous AI Trigger
  useEffect(() => {
    if (loadingPosts || posts.length === 0) return;

    const lastAITrigger = localStorage.getItem('castl_last_ai_trigger');
    const now = Date.now();
    const SIX_HOURS = 6 * 60 * 60 * 1000;

    if (!lastAITrigger || (now - parseInt(lastAITrigger)) > SIX_HOURS) {
      const hasRecentAI = posts.some(p => p.isAI && p.timestamp && (now - (p.timestamp as any).toMillis()) < SIX_HOURS);
      
      if (!hasRecentAI) {
        console.log(`[AI_TRIGGER] No recent AI post found for ${city}. Generating autonomous report...`);
        localStorage.setItem('castl_last_ai_trigger', now.toString());
        // Use a subset of recent posts for context
        triggerAIAutonomousPost(posts.slice(0, 5), city || 'Global');
      }
    }
  }, [posts, loadingPosts]);

  const fetchPosts = () => {
    setLoadingPosts(true);
    let q = query(
      collection(db, 'posts'),
      orderBy('timestamp', 'desc'),
      limit(50)
    );

    // Filter by tab
    if (activeHomeTab === 'Nearby' || mode === 'local') {
      if (city && city !== 'Detecting...') {
        q = query(
          collection(db, 'posts'),
          where('city', '==', city.split(',')[0].trim()),
          orderBy('timestamp', 'desc'),
          limit(50)
        );
      }
    } else if (activeHomeTab === 'Verified') {
      q = query(
        collection(db, 'posts'),
        where('isVerified', '==', true),
        orderBy('timestamp', 'desc'),
        limit(50)
      );
    } else if (activeHomeTab === 'Politics') {
      // Simple tag-based filtering for demo
      q = query(
        collection(db, 'posts'),
        where('tags', 'array-contains', 'politics'),
        orderBy('timestamp', 'desc'),
        limit(50)
      );
    } else if (activeHomeTab === 'Colleges') {
       q = query(
        collection(db, 'posts'),
        where('tags', 'array-contains', 'college'),
        orderBy('timestamp', 'desc'),
        limit(50)
      );
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      console.log(`[HOME] LISTENER_CONNECTED: Feed updated with ${snapshot.size} reports.`);
      const docs = snapshot.docs.map(doc => ({
        postId: doc.id,
        ...doc.data()
      })) as Post[];
      
      // Secondary sorting to push misleading posts down
      const sortedDocs = [...docs].sort((a, b) => {
        const aTotal = (a.greenFlags || 0) + (a.redFlags || 0);
        const bTotal = (b.greenFlags || 0) + (b.redFlags || 0);
        const aIsMisleading = a.authorType === 'reader' && aTotal > 0 && (a.redFlags || 0) > aTotal / 2;
        const bIsMisleading = b.authorType === 'reader' && bTotal > 0 && (b.redFlags || 0) > bTotal / 2;
        
        if (aIsMisleading && !bIsMisleading) return 1;
        if (!aIsMisleading && bIsMisleading) return -1;
        return 0;
      });

      setPosts(sortedDocs);
      setLoadingPosts(false);
      setIsRefreshing(false);
      setLastUpdated(new Date());
    }, (error) => {
       console.error("Firestore error:", error);
       setLoadingPosts(false);
       setIsRefreshing(false);
    });

    return unsubscribe;
  };

  useEffect(() => {
    const unsub = fetchPosts();
    return () => unsub();
  }, [mode, city, activeHomeTab]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    
    // Simulate active sync with Firestore
    // In a real app with getDocs, we'd trigger the query here.
    // With onSnapshot, we're already live, but we provide the UX interaction.
    
    setTimeout(() => {
      setIsRefreshing(false);
      setLastUpdated(new Date());
      animate(pullY, 0, { type: "spring", stiffness: 300, damping: 30 });
    }, 1500);
  };

  const onDragEnd = () => {
    if (pullY.get() > 80) {
      handleRefresh();
    } else {
      animate(pullY, 0, { type: "spring", stiffness: 300, damping: 30 });
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-castl-black overflow-x-hidden relative">
      {/* Pull to Refresh Indicator - Native Style */}
      <motion.div 
        style={{ 
          y: useTransform(pullY, [0, 150], [-60, 40]),
          rotate: pullRotate,
          opacity: useTransform(pullY, [0, 80], [0, 1]),
          scale: useTransform(pullY, [0, 80], [0.5, 1]),
        }}
        className="absolute left-1/2 -ml-6 z-50 pointer-events-none"
      >
        <div className="w-12 h-12 bg-castl-surface rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.5)] border border-white/10 flex items-center justify-center">
          <div className="relative">
            <RefreshCw 
              size={22} 
              className={cn(
                "text-castl-blue transition-all",
                isRefreshing ? "animate-spin" : ""
              )} 
            />
            {!isRefreshing && (
              <motion.div 
                className="absolute inset-0 border-t-2 border-castl-blue rounded-full"
                style={{ rotate: pullRotate }}
              />
            )}
          </div>
        </div>
      </motion.div>

      {/* Header */}
      <header className="sticky top-0 z-[60] bg-castl-black/80 backdrop-blur-xl border-b border-white/5 px-6 py-4">
        <div className="flex items-center justify-between">
          <button 
            onClick={() => setIsLocationModalOpen(true)}
            className="flex items-center gap-3 active:scale-95 transition-all text-left"
          >
            <div className="w-10 h-10 bg-castl-blue/10 border border-castl-blue/20 rounded-xl flex items-center justify-center shadow-lg shadow-castl-blue/5">
               <MapPin size={20} className="text-castl-blue" fill={mode === 'local' ? 'currentColor' : 'none'} />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-white/40 uppercase tracking-[0.2em] font-black">
                  {mode === 'global' ? '🌍 World View' : '📍 Hyperlocal'}
                </span>
                {locationLoading && <div className="w-1 h-1 bg-castl-blue rounded-full animate-ping" />}
              </div>
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-sm font-black text-white italic truncate max-w-[180px]">
                  {mode === 'global' ? 'Global Feed' : city}
                </span>
                <ChevronDown size={14} className="text-white/20 shrink-0" />
              </div>
            </div>
          </button>

          <div className="flex items-center gap-3">
             {isTeamMember && (
               <button 
                 onClick={onCoordinationClick}
                 className="w-10 h-10 bg-indigo-500/10 rounded-full flex items-center justify-center hover:bg-indigo-500/20 transition-colors border border-indigo-500/20 shadow-lg shadow-indigo-500/5 group"
               >
                  <Shield size={18} className="text-indigo-400 group-active:scale-90 transition-transform" fill="currentColor" />
               </button>
             )}
             <button className="relative w-10 h-10 bg-white/5 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors border border-white/5">
                <Bell size={18} className="text-white/70" />
                <div className="absolute top-2 right-2 w-2 h-2 bg-castl-blue rounded-full border-2 border-castl-black" />
             </button>
             <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-castl-blue/20 shadow-lg" onClick={() => onProfileClick?.(profile?.uid || '')}>
                <img 
                  src={profile?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${profile?.uid}`} 
                  alt="Profile" 
                  className="w-full h-full object-cover" 
                />
             </div>
          </div>
        </div>

        {/* Quick search/tabs */}
        <div className="mt-5 flex gap-2 overflow-x-auto pb-1 no-scrollbar p-1">
          {['For You', 'Nearby', 'Verified', 'Politics', 'Colleges'].map((tab) => (
            <button 
              key={tab}
              onClick={() => setActiveHomeTab(tab)}
              className={cn(
                "whitespace-nowrap px-5 py-2.5 rounded-2xl text-[11px] font-black tracking-wider transition-all border",
                activeHomeTab === tab 
                  ? 'bg-white text-black border-white shadow-lg' 
                  : 'bg-white/5 text-white/40 border-white/5 hover:bg-white/10'
              )}
            >
              {tab.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      {/* Draggable Feed Content */}
      <motion.div 
        drag="y"
        dragConstraints={{ top: 0, bottom: 200 }}
        dragElastic={0.4}
        onDrag={(e, info) => {
          if (window.scrollY === 0) {
            pullY.set(Math.max(0, info.offset.y));
          } else {
            pullY.set(0);
          }
        }}
        onDragEnd={onDragEnd}
        style={{ y: pullY }}
        className="flex-1 z-30"
      >
        <div className="p-4 space-y-4">
          {/* Feed Feedback Banner (Subtle) */}
          <AnimatePresence mode="wait">
            {lastUpdated && (Date.now() - lastUpdated.getTime() < 3000) && !isRefreshing && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden mb-2"
              >
                <div className="flex justify-center py-2">
                  <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest text-castl-blue/60">
                    <div className="w-1 h-1 bg-castl-blue rounded-full" />
                    <span>Feed Sync Complete • Optimized for {city?.split(',')[0]}</span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {loadingPosts ? (
            Array(3).fill(0).map((_, i) => (
              <div key={i} className="bg-castl-surface p-4 rounded-[2.5rem] h-72 animate-pulse border border-white/5" />
            ))
          ) : posts.length > 0 ? (
            <LayoutGroup>
              {posts.map((post) => (
                <PostCard key={post.postId} post={post} onProfileClick={onProfileClick} />
              ))}
            </LayoutGroup>
          ) : (
            <div className="flex flex-col items-center justify-center py-32 text-center space-y-6 px-12">
              <div className="relative">
                <div className="w-24 h-24 bg-white/5 rounded-[2.5rem] flex items-center justify-center text-white/10 border border-white/5">
                  <Globe size={48} strokeWidth={1} />
                </div>
                <div className="absolute -bottom-2 -right-2 w-10 h-10 bg-castl-blue rounded-2xl flex items-center justify-center text-white shadow-xl shadow-castl-blue/20">
                  <MapPin size={20} />
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-black tracking-tight text-white italic">SILENT REGION.</h3>
                <p className="text-sm text-white/40 leading-relaxed font-medium">
                  {mode === 'global' 
                    ? "The world is quiet right now. Check back soon for viral updates."
                    : `No one has reported from ${city.split(',')[0]} yet. Be the scout your city needs.`
                  }
                </p>
              </div>
              <button 
                onClick={onPostClick}
                className="bg-castl-blue text-white px-8 py-4 rounded-2xl font-black text-xs tracking-widest shadow-xl shadow-castl-blue/20 active:scale-95 transition-all"
              >
                START BROADCASTING
              </button>
            </div>
          )}
        </div>
      </motion.div>

      <LocationModal 
        isOpen={isLocationModalOpen} 
        onClose={() => setIsLocationModalOpen(false)} 
      />
    </div>
  );
}

// End of file cleanup
