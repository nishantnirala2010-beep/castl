import React, { useState, useEffect } from 'react';
import { UserProfile, ReporterProfile, Post } from '../types';
import { db } from '../firebase';
import { doc, getDoc, collection, query, where, getDocs, orderBy, onSnapshot, setDoc, serverTimestamp, increment } from 'firebase/firestore';
import { Settings, Shield, Award, TrendingUp, BarChart3, LogOut, ChevronRight, Bookmark, Heart, Grid, Layout, MapPin, Star, Video, User, Send, CheckCircle2, Clock } from 'lucide-react';
import { cn } from '../lib/utils';
import { motion } from 'motion/react';
import { auth } from '../firebase';

interface ProfileProps {
  profile?: UserProfile | null;
  profileId?: string;
  onLogout: () => void;
  onNavigate?: (tab: string) => void;
  isOtherProfile?: boolean;
  onBack?: () => void;
}

export default function Profile({ profile: ownProfile, profileId, onLogout, onNavigate, isOtherProfile, onBack }: ProfileProps) {
  const [otherProfileData, setOtherProfileData] = useState<UserProfile | null>(null);
  const [reporterStats, setReporterStats] = useState<ReporterProfile | null>(null);
  const [earningsData, setEarningsData] = useState<{ earnings: number } | null>(null);
  const [activeTab, setActiveTab] = useState<'posts' | 'shorts' | 'analytics' | 'earnings' | 'saved'>('posts');
  const [loading, setLoading] = useState(true);

  const profile = isOtherProfile ? otherProfileData : ownProfile;

  // Reset active tab if it's a restricted tab on someone else's profile
  useEffect(() => {
    if (isOtherProfile && ['analytics', 'earnings', 'saved'].includes(activeTab)) {
      setActiveTab('posts');
    }
  }, [isOtherProfile, activeTab]);

  // Load other profile data if needed
  useEffect(() => {
    if (isOtherProfile && profileId && db) {
      const unsub = onSnapshot(doc(db, 'users', profileId), (snap) => {
        if (snap.exists()) {
          setOtherProfileData(snap.data() as UserProfile);
        }
        setLoading(false);
      });
      return () => unsub();
    } else {
      setLoading(false);
    }
  }, [profileId, isOtherProfile]);

  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [userShorts, setUserShorts] = useState<Post[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);

  // Profile View Tracking
  useEffect(() => {
    if (!profile?.uid || !db) return;
    
    const trackProfileView = async () => {
      const viewerId = auth.currentUser?.uid;
      // Don't track own views
      if (viewerId === profile.uid) return;

      const sessionKey = `viewed_profile_${profile.uid}`;
      if (sessionStorage.getItem(sessionKey)) return;

      try {
        const analyticsRef = doc(db, 'reporterAnalytics', profile.uid);
        const viewId = `${profile.uid}_${viewerId || 'anon_' + Math.random().toString(36).substring(2, 9)}`;
        const viewRef = doc(db, `profileViews`, viewId);

        await setDoc(analyticsRef, { 
          totalViews: increment(1),
          updatedAt: serverTimestamp()
        }, { merge: true });

        await setDoc(viewRef, {
          profileId: profile.uid,
          viewerId: viewerId || null,
          timestamp: serverTimestamp()
        });

        sessionStorage.setItem(sessionKey, 'true');
      } catch (err) {
        console.warn("Silent profile view track fail:", err);
      }
    };

    trackProfileView();
  }, [profile?.uid]);

  useEffect(() => {
    if (!profile?.uid || !db) return;

    const postsQuery = query(
      collection(db, 'posts'),
      where('authorId', '==', profile.uid),
      orderBy('timestamp', 'desc')
    );

    const unsubscribe = onSnapshot(postsQuery, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({
        postId: doc.id,
        ...doc.data()
      })) as Post[];
      
      setUserPosts(docs.filter(p => p.type !== 'shorts'));
      setUserShorts(docs.filter(p => p.type === 'shorts'));
      setLoadingPosts(false);
    }, (error) => {
      console.error("Error fetching user posts:", error);
      setLoadingPosts(false);
    });

    return () => unsubscribe();
  }, [profile?.uid]);

  useEffect(() => {
    async function loadStats() {
      if (profile?.uid && profile?.userType === 'reporter' && db) {
        try {
          const statsDoc = await getDoc(doc(db, 'reporterProfiles', profile.uid));
          if (statsDoc.exists()) {
            setReporterStats(statsDoc.data() as ReporterProfile);
          } else {
            // Real initial stats for new reporters
            setReporterStats({
              uid: profile.uid,
              trustScore: 75,
              verifiedReports: 0,
              accuracyRating: 5.0,
              greenFlags: 0,
              redFlags: 0,
              earnings: 0
            });
          }

          // Fetch earnings ONLY if viewing own profile
          if (!isOtherProfile) {
            const earningsDoc = await getDoc(doc(db, 'reporterEarnings', profile.uid));
            if (earningsDoc.exists()) {
              setEarningsData(earningsDoc.data() as { earnings: number });
            } else {
              setEarningsData({ earnings: 0 });
            }
          }
        } catch (err) {
          console.error("Failed to load reporter stats:", err);
        }
      }
      setLoading(false);
    }
    loadStats();
  }, [profile?.uid, profile?.userType]);

  const isReporter = profile?.userType === 'reporter' || profile?.role === 'reporter';

  return (
    <div className="flex flex-col min-h-screen bg-castl-black overflow-x-hidden font-sans">
      {/* Header / Banner */}
      <div className="relative min-h-[18rem] bg-gradient-to-br from-castl-blue/40 via-castl-black to-castl-black overflow-hidden px-8 pt-12 pb-8">
         {/* Animated background elements */}
         <div className="absolute top-0 left-0 w-full h-full opacity-20 pointer-events-none">
            <div className="absolute top-10 left-10 w-48 h-48 bg-castl-blue rounded-full blur-[100px] animate-pulse" />
            <div className="absolute bottom-10 right-10 w-64 h-64 bg-castl-accent rounded-full blur-[120px] opacity-30" />
         </div>

         <div className="absolute top-0 right-0 p-6 flex gap-3 z-10">
            {isOtherProfile && (
              <button 
                onClick={onBack}
                className="bg-white/5 backdrop-blur-xl p-3 rounded-2xl text-white border border-white/10 hover:bg-white/10 transition-colors"
              >
                 <ChevronRight size={20} className="rotate-180" />
              </button>
            )}
            {!isOtherProfile && (
              <>
                <button 
                  onClick={() => onNavigate?.('settings')}
                  className="bg-white/5 backdrop-blur-xl p-3 rounded-2xl text-white border border-white/10 hover:bg-white/10 transition-colors"
                >
                   <Settings size={20} />
                </button>
                <button onClick={onLogout} className="bg-white/5 backdrop-blur-xl p-3 rounded-2xl text-white border border-white/10 hover:bg-white/10 transition-colors">
                   <LogOut size={20} />
                </button>
              </>
            )}
         </div>
         
         <div className="relative flex items-end gap-6 mt-16 z-10">
            <div className="w-28 h-28 rounded-[2.5rem] bg-castl-surface border-4 border-castl-black overflow-hidden shadow-[0_20px_60px_rgba(37,99,235,0.3)] relative shrink-0">
               <img 
                 src={profile?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${profile?.uid}`} 
                 alt="Avatar" 
                 className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
               />
               {(isReporter || profile?.isAnonymous) && (
                 <div className="absolute -bottom-1 -right-1 bg-castl-black p-1.5 rounded-2xl border-2 border-castl-black">
                   <div className={cn(
                     "w-8 h-8 rounded-xl flex items-center justify-center shadow-xl animate-pulse",
                     profile?.isAnonymous ? "bg-white/10 text-white/40" : "bg-gradient-to-br from-castl-blue to-castl-accent text-white"
                   )}>
                      {profile?.isAnonymous ? <LogOut size={14} className="rotate-180" /> : <Star size={14} className="fill-white" />}
                   </div>
                 </div>
               )}
            </div>
            <div className="flex-1 space-y-1 py-1">
               <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-3xl font-black tracking-tighter italic uppercase leading-none text-white">
                    {profile?.isAnonymous ? "Anonymous Citizen" : profile?.displayName}
                  </h2>
                  {profile?.isAI && (
                    <span className="bg-castl-blue/20 text-castl-blue text-[8px] font-black uppercase px-2 py-0.5 rounded-full border border-castl-blue/20 tracking-widest leading-none">
                      AI LOCAL BOT
                    </span>
                  )}
                  {isReporter && !profile?.isAnonymous && !profile?.isAI && (
                    <motion.div 
                      layoutId="reporter-verified-badge"
                      className="bg-castl-blue p-1 rounded-lg shadow-[0_0_15px_rgba(37,99,235,0.5)] border border-white/20 flex items-center justify-center shrink-0"
                    >
                      <Star size={12} className="text-white fill-white" />
                    </motion.div>
                  )}
               </div>
               
               <p className="text-[11px] font-black uppercase tracking-[0.2em] text-white/40">
                 {profile?.isAnonymous ? "@anonymous" : (profile?.originalHandle || (profile?.username ? (profile.username.startsWith('@') ? profile.username : `@${profile.username}`) : '...')) }
               </p>

               <div className="flex flex-col gap-3 items-start mt-4 w-full">
                  {profile?.isAnonymous ? (
                    <span className="text-[9px] font-black uppercase tracking-[0.3em] bg-white/5 text-white/40 px-4 py-2 rounded-2xl border border-white/10">
                      Incognito Mode
                    </span>
                  ) : isReporter ? (
                    <div className="inline-flex items-center gap-2 bg-castl-blue text-white px-5 py-2 rounded-2xl shadow-xl shadow-castl-blue/30 border border-white/20">
                      <CheckCircle2 size={10} className="text-white" />
                      <span className="text-[10px] font-black uppercase tracking-[0.2em]">
                        The People's Reporter
                      </span>
                    </div>
                  ) : profile?.verificationStatus === 'pending' ? (
                    <div className="inline-flex items-center gap-2 bg-castl-accent/10 text-castl-accent px-5 py-2 rounded-2xl border border-castl-accent/20">
                      <Clock size={12} className="text-castl-accent" />
                      <span className="text-[10px] font-black uppercase tracking-[0.2em]">
                        Application Pending
                      </span>
                    </div>
                  ) : (
                    <span className="text-[9px] font-black uppercase tracking-widest bg-white/5 border border-white/5 px-4 py-2 rounded-2xl text-white/30">
                      Citizen Reader
                    </span>
                  )}
                  
                  {/* Location - Guaranteed visible below banner */}
                  <div className="flex items-center gap-2 bg-white/5 border border-white/10 px-4 py-2 rounded-2xl max-w-full hover:bg-white/10 transition-all group">
                    <MapPin size={11} className="text-castl-blue shrink-0 group-hover:scale-110 transition-transform" />
                    <span className="text-[10px] text-white font-black tracking-tight uppercase truncate">
                      📍 {profile?.address || profile?.selectedCity || profile?.city || 'Delhi, IN'}
                    </span>
                  </div>
               </div>
            </div>
         </div>
      </div>

      <div className="flex-1 bg-castl-black pt-12 px-6 space-y-8">
        {/* Reporter Trust Dashboard */}
        {isReporter && reporterStats && (
          <div className="bg-castl-surface border border-white/5 rounded-[32px] p-6 space-y-6 shadow-xl relative overflow-hidden">
             <div className="absolute top-0 right-0 p-4 opacity-5">
                <Shield size={120} />
             </div>
             
             <div className="flex items-center justify-between relative">
                <div className="space-y-1">
                   <h3 className="text-sm font-bold uppercase tracking-widest text-white/40">Trust Profile</h3>
                   <div className="flex items-center gap-2">
                      <Award className="text-castl-accent" size={20} />
                      <span className="text-2xl font-black">{reporterStats.trustScore}%</span>
                   </div>
                </div>
                <div className="text-right">
                   <p className="text-[10px] uppercase font-bold text-white/40">Accuracy Rating</p>
                   <p className="text-xl font-bold text-castl-accent">{reporterStats.accuracyRating}/5.0</p>
                </div>
             </div>

             <div className="grid grid-cols-2 gap-4 relative">
                <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                   <p className="text-[10px] uppercase font-bold text-white/40 mb-1">Green Flags</p>
                   <p className="text-2xl font-bold text-castl-accent">{reporterStats.greenFlags}</p>
                </div>
                <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                   <p className="text-[10px] uppercase font-bold text-white/40 mb-1">Red Flags</p>
                   <p className="text-2xl font-bold text-castl-dispute">{reporterStats.redFlags}</p>
                </div>
             </div>

             {!isOtherProfile && (
               <div className="bg-castl-blue rounded-2xl p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                     <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                        <TrendingUp size={20} className="text-white" />
                     </div>
                     <div>
                        <p className="text-[10px] font-bold text-white/60">Estimated Earnings</p>
                        <p className="font-black">₹{(earningsData?.earnings || 0).toLocaleString()}</p>
                     </div>
                  </div>
                  <ChevronRight size={16} />
               </div>
             )}
          </div>
        )}

        {/* User Content Sections */}
        <div className="space-y-4 pb-24">
          <div className="flex items-center justify-between border-b border-white/5 scrollbar-hide overflow-x-auto">
             <div className="flex gap-8 px-2">
                {(isReporter ? [
                  { id: 'posts', icon: Grid, label: 'Posts' },
                  { id: 'shorts', icon: Video, label: 'Shorts' },
                  ...(!isOtherProfile ? [
                    { id: 'analytics', icon: BarChart3, label: 'Analytics' },
                    { id: 'earnings', icon: TrendingUp, label: 'Earnings' },
                    { id: 'saved', icon: Bookmark, label: 'Saved' }
                  ] : [])
                ] : [
                  { id: 'posts', icon: Grid, label: 'Activity' },
                  ...(!isOtherProfile ? [{ id: 'saved', icon: Bookmark, label: 'Saved' }] : []),
                  { id: 'communities', icon: Layout, label: 'Groups' }
                ]).map((tab) => (
                  <button 
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={cn(
                      "pb-4 text-[10px] font-black uppercase tracking-widest transition-all relative whitespace-nowrap",
                      activeTab === tab.id ? "text-white" : "text-white/30"
                    )}
                  >
                    <div className="flex items-center gap-2">
                       <tab.icon size={12} className={cn(activeTab === tab.id ? "text-castl-blue" : "")} />
                       {tab.label}
                    </div>
                    {activeTab === tab.id && (
                      <motion.div layoutId="activeTabProfile" className="absolute bottom-0 left-0 right-0 h-0.5 bg-castl-blue shadow-[0_0_10px_#2563eb]" />
                    )}
                  </button>
                ))}
             </div>
          </div>

          <div className="grid grid-cols-1 gap-4 pt-4">
             {activeTab === 'posts' ? (
                <div className="space-y-4">
                   {loadingPosts ? (
                      Array(2).fill(0).map((_, i) => (
                        <div key={i} className="bg-white/5 h-48 rounded-3xl animate-pulse" />
                      ))
                   ) : userPosts.length > 0 ? (
                      userPosts.map(post => (
                        <div key={post.postId} className="bg-white/5 p-4 rounded-3xl border border-white/5 space-y-3">
                           {post.mediaUrl && (
                             <div className="aspect-video rounded-2xl overflow-hidden bg-black">
                                <img src={post.mediaUrl} className="w-full h-full object-cover" alt="" />
                             </div>
                           )}
                           <h4 className="text-sm font-black uppercase italic truncate">{post.title || 'Untitled Update'}</h4>
                           <div className="flex items-center gap-4 text-[9px] font-black text-white/30 uppercase tracking-widest">
                              <span className="flex items-center gap-1"><TrendingUp size={10} /> {post.viewsCount || 0} VIEWS</span>
                              <span className="flex items-center gap-1"><Heart size={10} /> {post.likesCount || 0} LIKES</span>
                           </div>
                        </div>
                      ))
                   ) : (
                    <div className="flex flex-col items-center justify-center py-16 text-center space-y-6">
                       <div className="w-20 h-20 bg-white/5 rounded-[2.5rem] flex items-center justify-center border border-white/5">
                          <Grid size={32} className="text-white/20" />
                       </div>
                       <div className="space-y-1">
                          <p className="text-sm font-black uppercase tracking-widest">No Posts Yet</p>
                          <p className="text-[10px] text-white/30 font-bold uppercase tracking-tighter">Your truth will appear here.</p>
                       </div>
                    </div>
                   )}
                </div>
             ) : activeTab === 'shorts' ? (
                <div className="grid grid-cols-2 gap-3 pb-24">
                   {loadingPosts ? (
                      Array(4).fill(0).map((_, i) => (
                        <div key={i} className="bg-white/5 aspect-[9/16] rounded-3xl animate-pulse" />
                      ))
                   ) : userShorts.length > 0 ? (
                      userShorts.map(short => (
                        <div key={short.postId} className="relative aspect-[9/16] bg-white/5 rounded-3xl overflow-hidden group shadow-lg border border-white/10">
                           <video src={short.mediaUrl} className="w-full h-full object-cover" />
                           <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-4">
                              <p className="text-[10px] font-black uppercase text-white truncate">{short.title || 'Short'}</p>
                              <div className="flex items-center gap-2 mt-1">
                                 <TrendingUp size={10} className="text-castl-blue" />
                                 <span className="text-[8px] font-black text-white/60">{short.viewsCount || 0}</span>
                              </div>
                           </div>
                        </div>
                      ))
                   ) : (
                    <div className="col-span-2 flex flex-col items-center justify-center py-16 text-center space-y-6">
                       <div className="w-20 h-20 bg-white/5 rounded-[2.5rem] flex items-center justify-center border border-white/5">
                          <Video size={32} className="text-white/20" />
                       </div>
                       <div className="space-y-1">
                          <p className="text-sm font-black uppercase tracking-widest">No Shorts Yet</p>
                          <p className="text-[10px] text-white/30 font-bold uppercase tracking-tighter">Vertical stories go here.</p>
                       </div>
                    </div>
                   )}
                </div>
             ) : activeTab === 'analytics' ? (
                <div className="space-y-6">
                   <div className="grid grid-cols-2 gap-4">
                      {[
                        { label: 'Weekly Reach', val: '2.4K', change: '+12%', icon: TrendingUp },
                        { label: 'Engagement', val: '18%', change: '+2%', icon: Heart },
                        { label: 'Followers', val: '142', change: '+8', icon: User },
                        { label: 'Shares', val: '56', change: '+14', icon: Send },
                      ].map((stat, i) => (
                        <div key={i} className="bg-white/5 p-5 rounded-3xl border border-white/5">
                           <div className="flex items-center justify-between mb-4">
                              <div className="w-8 h-8 bg-castl-blue/10 rounded-xl flex items-center justify-center">
                                 <stat.icon size={14} className="text-castl-blue" />
                              </div>
                              <span className="text-[10px] font-black text-castl-accent">{stat.change}</span>
                           </div>
                           <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest">{stat.label}</p>
                           <p className="text-2xl font-black">{stat.val}</p>
                        </div>
                      ))}
                   </div>
                   <div className="bg-white/5 p-6 rounded-[2.5rem] border border-white/5 flex flex-col items-center justify-center text-center space-y-4">
                      <div className="w-16 h-16 bg-castl-blue rounded-[1.5rem] flex items-center justify-center shadow-lg shadow-castl-blue/20">
                         <BarChart3 className="text-white" size={32} />
                      </div>
                      <div className="space-y-1">
                         <p className="text-sm font-black uppercase tracking-widest">Creator Studio Insights</p>
                         <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">Open full dashboard for detailed metrics</p>
                      </div>
                      <button 
                        onClick={() => onNavigate?.('analytics')}
                        className="w-full bg-white text-black text-[10px] font-black uppercase tracking-[0.3em] py-4 rounded-2xl active:scale-95 transition-all shadow-xl shadow-white/5"
                      >
                         Open Dashboard
                      </button>
                   </div>
                </div>
             ) : activeTab === 'earnings' ? (
                <div className="space-y-6">
                   <div className="bg-gradient-to-br from-castl-blue to-castl-black p-8 rounded-[3rem] border border-white/10 shadow-2xl relative overflow-hidden">
                      <div className="relative z-10">
                        <p className="text-[10px] font-black uppercase tracking-[0.4em] text-white/60 mb-2">Total Balance</p>
                        <h4 className="text-4xl font-black italic italic uppercase tracking-tighter mb-8">₹{(earningsData?.earnings || 0).toLocaleString()}</h4>
                        <div className="flex gap-3">
                           <button className="flex-1 bg-white text-black text-[10px] font-black uppercase tracking-widest py-4 rounded-2xl active:scale-95 transition-all">Withdraw</button>
                           <button className="flex-1 bg-white/20 backdrop-blur-md text-white text-[10px] font-black uppercase tracking-widest py-4 rounded-2xl active:scale-95 transition-all">History</button>
                        </div>
                      </div>
                      <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-3xl" />
                   </div>
                   
                   <div className="space-y-4">
                      <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/30 ml-4">Monthly Breakdown</p>
                      {[
                        { month: 'May 2024', val: '₹420.50', status: 'Pending' },
                        { month: 'April 2024', val: '₹820.00', status: 'Paid' }
                      ].map((row, i) => (
                        <div key={i} className="flex items-center justify-between p-5 bg-white/5 rounded-3xl border border-white/5">
                           <div>
                              <p className="text-xs font-black uppercase">{row.month}</p>
                              <p className="text-[10px] text-white/20 font-bold uppercase">{row.status}</p>
                           </div>
                           <p className="font-bold text-castl-accent">{row.val}</p>
                        </div>
                      ))}
                   </div>
                </div>
             ) : activeTab === 'saved' ? (
                <div className="flex flex-col items-center justify-center py-16 text-center space-y-6 opacity-30">
                   <Bookmark size={40} />
                   <p className="text-[10px] font-black uppercase tracking-widest">No saved content</p>
                </div>
             ) : (
                <div className="flex flex-col items-center justify-center py-16 text-center space-y-6 opacity-30">
                   <Layout size={40} />
                   <p className="text-[10px] font-black uppercase tracking-widest">No communities</p>
                </div>
             )}
          </div>
        </div>
      </div>
    </div>
  );
}
