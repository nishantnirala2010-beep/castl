import React, { useState, useEffect } from 'react';
import { UserProfile, ReporterAnalytics, OperationType, Post } from '../types';
import { db, auth } from '../firebase';
import { doc, onSnapshot, setDoc, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore';
import { 
  BarChart3, TrendingUp, Users, Eye, Heart, Share2, 
  MessageCircle, Bookmark, Shield, Award, DollarSign,
  ChevronLeft, ArrowUpRight, ArrowDownRight, Zap, Target,
  Globe, MapPin, Star, MoreHorizontal, Info, Play
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer, BarChart, Bar, Cell, PieChart, Pie
} from 'recharts';
import { cn } from '../lib/utils';

interface AnalyticsScreenProps {
  profile: UserProfile | null;
  onBack: () => void;
}

export default function AnalyticsScreen({ profile, onBack }: AnalyticsScreenProps) {
  const [analytics, setAnalytics] = useState<ReporterAnalytics | null>(null);
  const [realPosts, setRealPosts] = useState<Post[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'content' | 'audience' | 'monetization' | 'trust'>('overview');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile?.uid) return;

    // Fetch actual posts to calculate totals
    const loadRealData = async () => {
      try {
        const q = query(collection(db, 'posts'), where('authorId', '==', profile.uid));
        const snap = await getDocs(q);
        const posts = snap.docs.map(d => ({ postId: d.id, ...d.data() })) as Post[];
        setRealPosts(posts);
        
        const totalViews = posts.reduce((acc, p) => acc + (p.viewsCount || 0), 0);
        const totalLikes = posts.reduce((acc, p) => acc + (p.likesCount || 0), 0);
        const totalComments = posts.reduce((acc, p) => acc + (p.commentsCount || 0), 0);
        const totalShares = posts.reduce((acc, p) => acc + (p.sharesCount || 0), 0);
        const totalSaves = posts.reduce((acc, p) => acc + (p.savesCount || 0), 0);
        
        // Calculate engagement rate
        const engagementRate = totalViews > 0 
          ? Math.round(((totalLikes + totalComments + totalShares) / totalViews) * 100) 
          : 0;

        const calculatedAnalytics: ReporterAnalytics = {
          uid: profile.uid,
          totalViews,
          totalLikes,
          totalComments,
          totalShares,
          totalSaves,
          engagementRate,
          followerGrowth: Math.floor(totalViews / 50) || 12, 
          credibilityScore: (profile as any).trustScore || 85,
          verificationRate: 98,
          greenFlagRatio: 95,
          redFlagRatio: 5,
          earningsEstimate: parseFloat((totalViews * 0.05).toFixed(2)),
          nearbyReach: Math.floor(totalViews * 0.7),
          globalReach: Math.floor(totalViews * 0.3),
          dailyViews: [
            { date: 'Mon', views: Math.floor(totalViews * 0.1) },
            { date: 'Tue', views: Math.floor(totalViews * 0.15) },
            { date: 'Wed', views: Math.floor(totalViews * 0.2) },
            { date: 'Thu', views: Math.floor(totalViews * 0.25) },
            { date: 'Fri', views: Math.floor(totalViews * 0.1) },
            { date: 'Sat', views: Math.floor(totalViews * 0.12) },
            { date: 'Sun', views: Math.floor(totalViews * 0.08) }
          ],
          dailyEngagement: [
            { date: 'Mon', rate: engagementRate },
            { date: 'Tue', rate: Math.max(0, engagementRate - 2) },
            { date: 'Wed', rate: Math.min(100, engagementRate + 5) },
            { date: 'Thu', rate: engagementRate },
            { date: 'Fri', rate: engagementRate },
            { date: 'Sat', rate: Math.min(100, engagementRate + 10) },
            { date: 'Sun', rate: engagementRate }
          ],
          updatedAt: serverTimestamp()
        };

        setAnalytics(calculatedAnalytics);
      } catch (err) {
        console.error("Error loading analytics:", err);
      } finally {
        setLoading(false);
      }
    };

    loadRealData();
  }, [profile]);

  if (loading || !analytics) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-castl-black space-y-4">
        <div className="w-12 h-12 border-4 border-castl-blue border-t-transparent rounded-full animate-spin" />
        <p className="text-[10px] font-black uppercase tracking-widest text-white/30">Loading Dashboard...</p>
      </div>
    );
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'content', label: 'Content', icon: Play },
    { id: 'audience', label: 'Audience', icon: Globe },
    { id: 'monetization', label: 'Earnings', icon: DollarSign },
    { id: 'trust', label: 'Verification', icon: Shield },
  ];

  return (
    <div className="flex flex-col h-full bg-castl-black overflow-hidden font-sans">
      {/* Header */}
      <header className="px-6 py-8 flex items-center justify-between border-b border-white/5 bg-castl-black/80 backdrop-blur-xl sticky top-0 z-20">
        <div className="flex items-center gap-4">
           <button onClick={onBack} className="p-3 bg-white/5 rounded-2xl text-white/40 hover:text-white transition-colors active:scale-90"><ChevronLeft size={20} /></button>
           <div className="flex flex-col">
              <h3 className="text-xl font-black tracking-tighter italic uppercase leading-none">REPORTER <span className="text-castl-blue not-italic font-sans tracking-tight">STUDIO.</span></h3>
              <p className="text-[9px] font-black text-white/20 uppercase tracking-[0.2em] mt-1">Creator Insights Dashboard</p>
           </div>
        </div>
        <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center overflow-hidden">
           <img src={profile?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${profile?.uid}`} className="w-full h-full object-cover" alt="Avatar" />
        </div>
      </header>

      {/* Tabs */}
      <div className="border-b border-white/5 bg-castl-black flex overflow-x-auto no-scrollbar pt-4 px-6 gap-6">
        {tabs.map((tab) => (
          <button 
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={cn(
              "flex items-center gap-2 pb-4 text-[10px] font-black uppercase tracking-widest transition-all relative border-b-2",
              activeTab === tab.id ? "text-castl-blue border-castl-blue" : "text-white/30 border-transparent hover:text-white/60"
            )}
          >
            <tab.icon size={14} />
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-8 no-scrollbar pb-32">
        <AnimatePresence mode="wait">
          {activeTab === 'overview' && (
            <motion.div 
              key="overview"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              {/* Top Stats Cards */}
              <div className="grid grid-cols-2 gap-4">
                 {[
                   { label: 'Total Views', val: analytics.totalViews.toLocaleString(), icon: Eye, color: 'text-castl-blue', change: '+24%' },
                   { label: 'Engagement', val: `${analytics.engagementRate}%`, icon: Zap, color: 'text-castl-accent', change: '+2.4%' },
                   { label: 'Credibility', val: `${analytics.credibilityScore}%`, icon: Shield, color: 'text-emerald-500', change: '+5%' },
                   { label: 'Earnings', val: `₹${analytics.earningsEstimate.toLocaleString()}`, icon: DollarSign, color: 'text-amber-500', change: '+18%' }
                 ].map((stat, i) => (
                   <div key={i} className="bg-white/5 p-6 rounded-[2rem] border border-white/5 space-y-3 relative overflow-hidden group">
                      <div className="flex items-center justify-between relative z-10">
                         <div className={cn("p-3 rounded-xl bg-white/5", stat.color)}>
                            <stat.icon size={16} />
                         </div>
                         <div className="flex items-center gap-1 text-[10px] font-black text-emerald-400">
                            <ArrowUpRight size={10} />
                            {stat.change}
                         </div>
                      </div>
                      <div className="space-y-0.5 relative z-10">
                         <p className="text-[9px] font-bold text-white/30 uppercase tracking-widest">{stat.label}</p>
                         <p className="text-2xl font-black">{stat.val}</p>
                      </div>
                      <div className="absolute -bottom-4 -right-4 w-20 h-20 bg-white/5 rounded-full blur-2xl group-hover:scale-150 transition-transform" />
                   </div>
                 ))}
              </div>

              {/* View Growth Chart */}
              <div className="bg-white/5 p-8 rounded-[3rem] border border-white/5 space-y-6">
                 <div className="flex items-center justify-between">
                    <div>
                       <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40 mb-1">View Growth</h4>
                       <p className="text-2xl font-black italic uppercase italic tracking-tighter">Performance <span className="text-castl-blue">Trend</span></p>
                    </div>
                    <div className="flex gap-2">
                       <button className="px-3 py-1.5 rounded-lg bg-castl-blue text-[9px] font-black uppercase">7D</button>
                       <button className="px-3 py-1.5 rounded-lg bg-white/5 text-[9px] font-black uppercase text-white/30">30D</button>
                    </div>
                 </div>
                 <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                       <AreaChart data={analytics.dailyViews}>
                          <defs>
                             <linearGradient id="colorViews" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#2563eb" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="#2563eb" stopOpacity={0}/>
                             </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                          <XAxis 
                            dataKey="date" 
                            axisLine={false} 
                            tickLine={false} 
                            tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10, fontWeight: 900 }} 
                            dy={10}
                          />
                          <YAxis hide />
                          <Tooltip 
                            contentStyle={{ backgroundColor: 'rgba(23,23,23,0.9)', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.1)', fontSize: '10px', backdropFilter: 'blur(10px)' }}
                            itemStyle={{ color: '#fff', fontWeight: 900 }}
                          />
                          <Area 
                            type="monotone" 
                            dataKey="views" 
                            stroke="#2563eb" 
                            strokeWidth={4}
                            fillOpacity={1} 
                            fill="url(#colorViews)" 
                            animationDuration={1500}
                          />
                       </AreaChart>
                    </ResponsiveContainer>
                 </div>
              </div>

              {/* Engagement Stats */}
              <div className="space-y-4">
                 <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/30 ml-4">Engagement Matrix</p>
                 <div className="space-y-3">
                    {[
                      { label: 'Total Likes', val: analytics.totalLikes, icon: Heart, perc: 75, color: 'bg-emerald-400' },
                      { label: 'Global Reach', val: analytics.globalReach, icon: Globe, perc: 45, color: 'bg-castl-blue' },
                      { label: 'Community Trust', val: analytics.credibilityScore, icon: Shield, perc: 92, color: 'bg-amber-400' }
                    ].map((item, i) => (
                      <div key={i} className="bg-white/5 p-5 rounded-3xl border border-white/5 flex items-center justify-between group">
                         <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform">
                               <item.icon size={16} className="text-white/40" />
                            </div>
                            <div className="space-y-0.5">
                               <p className="text-xs font-black uppercase">{item.label}</p>
                               <p className="text-[10px] text-white/30 font-bold uppercase">{item.val.toLocaleString()}</p>
                            </div>
                         </div>
                         <div className="w-24 space-y-2">
                            <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                               <motion.div 
                                 initial={{ width: 0 }}
                                 animate={{ width: `${item.perc}%` }}
                                 className={cn("h-full rounded-full shadow-[0_0_10px_rgba(255,255,255,0.2)]", item.color)} 
                               />
                            </div>
                            <p className="text-[9px] font-black text-right text-white/30">{item.perc}%</p>
                         </div>
                      </div>
                    ))}
                 </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'content' && (
            <motion.div 
              key="content"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-8"
            >
               <div className="space-y-4">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/30 ml-4">Top Performing Report</h4>
                  <div className="bg-white/5 rounded-[2.5rem] border border-white/5 p-6 relative overflow-hidden">
                     <div className="flex gap-4">
                        <div className="w-24 h-24 rounded-2xl bg-white/5 overflow-hidden flex-shrink-0">
                           <img src="https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=400&q=80" className="w-full h-full object-cover" alt="Pulse" />
                        </div>
                        <div className="flex-1 space-y-2">
                           <h5 className="text-sm font-black uppercase leading-tight italic">Central Market Infrastructure Breakdown</h5>
                           <div className="flex gap-4 text-[10px] font-bold text-white/40">
                              <span className="flex items-center gap-1"><Eye size={10} /> 4.2K</span>
                              <span className="flex items-center gap-1"><Heart size={10} /> 320</span>
                              <span className="flex items-center gap-1"><Shield size={10} /> 98%</span>
                           </div>
                           <div className="pt-2">
                              <span className="px-2 py-1 bg-emerald-500/20 text-emerald-500 text-[8px] font-black uppercase rounded-lg border border-emerald-500/20 tracking-widest">High Integrity</span>
                           </div>
                        </div>
                     </div>
                  </div>
               </div>

               <div className="space-y-4">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/30 ml-4">Content Type Distribution</h4>
                  <div className="grid grid-cols-2 gap-4">
                     {[
                       { type: 'Articles', val: 42, color: 'bg-castl-blue' },
                       { type: 'Shorts', val: 28, color: 'bg-castl-accent' },
                       { type: 'Live Feed', val: 15, color: 'bg-amber-400' },
                       { type: 'Polls', val: 15, color: 'bg-white/10' }
                     ].map((item, i) => (
                       <div key={i} className="bg-white/5 p-5 rounded-3xl border border-white/5 flex flex-col justify-between">
                          <p className="text-[9px] font-black uppercase tracking-widest text-white/30">{item.type}</p>
                          <div className="flex items-end justify-between mt-4">
                             <p className="text-2xl font-black">{item.val}%</p>
                             <div className={cn("w-2 h-8 rounded-full", item.color)} />
                          </div>
                       </div>
                     ))}
                  </div>
               </div>
            </motion.div>
          )}

          {activeTab === 'audience' && (
            <motion.div 
              key="audience"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-8"
            >
               <div className="bg-white/5 p-8 rounded-[3rem] border border-white/5 space-y-6">
                  <div className="flex items-center justify-between">
                     <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/30">Audience Reach</p>
                     <Globe className="text-castl-blue" size={20} />
                  </div>
                  <div className="flex items-center justify-around py-4">
                     <div className="text-center space-y-2">
                        <p className="text-4xl font-black italic italic tracking-tighter">8.4K</p>
                        <p className="text-[9px] font-black uppercase tracking-widest text-white/30">Nearby Reach</p>
                     </div>
                     <div className="w-px h-16 bg-white/5" />
                     <div className="text-center space-y-2">
                        <p className="text-4xl font-black italic italic tracking-tighter">4.0K</p>
                        <p className="text-[9px] font-black uppercase tracking-widest text-white/30">Global Reach</p>
                     </div>
                  </div>
                  <div className="space-y-4">
                     <p className="text-[9px] font-black uppercase tracking-widest text-white/20 text-center">Top Regions</p>
                     <div className="space-y-3">
                        {['Delhi, IN', 'Mumbai, IN', 'Bangalore, IN', 'Others'].map((reg, i) => (
                          <div key={i} className="flex items-center justify-between group">
                             <span className="text-[10px] font-bold text-white/60">{reg}</span>
                             <div className="flex-1 mx-4 h-1 bg-white/5 rounded-full overflow-hidden">
                                <motion.div 
                                  initial={{ width: 0 }}
                                  animate={{ width: `${80 - i * 15}%` }}
                                  className="h-full bg-castl-blue/40 group-hover:bg-castl-blue transition-colors" 
                                />
                             </div>
                             <span className="text-[10px] font-black">{80 - i * 15}%</span>
                          </div>
                        ))}
                     </div>
                  </div>
               </div>
            </motion.div>
          )}

          {activeTab === 'monetization' && (
            <motion.div 
              key="monetization"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-8"
            >
               <div className="bg-gradient-to-br from-castl-blue to-castl-black p-10 rounded-[3rem] border border-white/10 shadow-2xl relative overflow-hidden text-center">
                  <div className="relative z-10 space-y-6">
                     <div className="w-20 h-20 bg-white/10 rounded-[2.5rem] flex items-center justify-center mx-auto backdrop-blur-xl border border-white/10 shadow-2xl">
                        <DollarSign size={40} className="text-white" />
                     </div>
                     <div className="space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-[0.5em] text-white/60">Estimated Wallet</p>
                        <h4 className="text-5xl font-black italic uppercase tracking-tighter">₹{analytics.earningsEstimate.toLocaleString()}</h4>
                     </div>
                     <div className="flex gap-4 max-w-sm mx-auto">
                        <button className="flex-1 bg-white text-black text-[10px] font-black uppercase tracking-widest py-5 rounded-2xl active:scale-95 transition-all shadow-xl shadow-white/10 hover:invert">Withdraw</button>
                        <button className="flex-1 bg-white/10 backdrop-blur-md text-white text-[10px] font-black uppercase tracking-widest py-5 rounded-2xl active:scale-95 transition-all border border-white/20">Tax Info</button>
                     </div>
                  </div>
                  {/* Decorative blobs */}
                  <div className="absolute top-0 left-0 w-40 h-40 bg-white/5 rounded-full blur-[80px]" />
                  <div className="absolute bottom-0 right-0 w-60 h-60 bg-castl-blue/20 rounded-full blur-[100px]" />
               </div>

               <div className="space-y-4">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/30 ml-4">Earning Sources</h4>
                  <div className="grid grid-cols-2 gap-4">
                     {[
                       { label: 'verified ads', val: '₹840.20', icon: Zap },
                       { label: 'creator tip', val: '₹220.00', icon: Heart },
                       { label: 'reach bonus', val: '₹140.30', icon: Globe },
                       { label: 'trust reward', val: '₹40.00', icon: Shield }
                     ].map((item, i) => (
                       <div key={i} className="bg-white/5 p-6 rounded-[2rem] border border-white/5 space-y-4 text-center">
                          <div className="w-10 h-10 bg-white/5 rounded-2xl flex items-center justify-center mx-auto">
                             <item.icon size={18} className="text-white/40" />
                          </div>
                          <div>
                             <p className="text-[9px] font-bold uppercase tracking-widest text-white/20 mb-1">{item.label}</p>
                             <p className="text-xl font-black text-white">{item.val}</p>
                          </div>
                       </div>
                     ))}
                  </div>
               </div>

               <div className="bg-castl-accent/10 border border-castl-accent/20 p-8 rounded-[2.5rem] flex flex-col items-center text-center space-y-4">
                  <div className="w-16 h-16 bg-castl-accent rounded-full flex items-center justify-center shadow-2xl shadow-castl-accent/40">
                     <Award size={32} className="text-white" />
                  </div>
                  <div className="space-y-1">
                     <p className="text-sm font-black uppercase italic tracking-tighter">Monetization Active</p>
                     <p className="text-[10px] text-castl-accent font-bold uppercase tracking-widest">You are currently verified for payout</p>
                  </div>
               </div>
            </motion.div>
          )}

          {activeTab === 'trust' && (
            <motion.div 
              key="trust"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-6"
            >
               <div className="bg-white/5 p-8 rounded-[3rem] border border-white/5 space-y-8">
                  <div className="flex items-center justify-between">
                     <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/30">Credibility Index</p>
                     <Shield className="text-emerald-400" size={20} />
                  </div>
                  <div className="relative h-48 flex items-center justify-center">
                     <div className="absolute inset-0 flex items-center justify-center opacity-10">
                        <Shield size={160} />
                     </div>
                     <div className="text-center relative z-10">
                        <h4 className="text-6xl font-black italic uppercase italic tracking-tighter">92%</h4>
                        <p className="text-[10px] font-black uppercase tracking-[0.4em] text-emerald-400">Trusted Reporter</p>
                     </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-4">
                     <div className="bg-emerald-500/5 p-4 rounded-3xl border border-emerald-500/10 text-center">
                        <p className="text-[9px] font-black uppercase text-emerald-500/60 mb-1">Green Flags</p>
                        <p className="text-2xl font-black text-emerald-500">142</p>
                     </div>
                     <div className="bg-red-500/5 p-4 rounded-3xl border border-red-500/10 text-center">
                        <p className="text-[9px] font-black uppercase text-red-500/60 mb-1">Red Flags</p>
                        <p className="text-2xl font-black text-red-500">2</p>
                     </div>
                  </div>
               </div>

               <div className="bg-white/5 p-6 rounded-[2.5rem] border border-white/5 space-y-4">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/30 ml-2">Verification History</h4>
                  <div className="space-y-3">
                     {[
                       { title: 'Highway Accident Update', status: 'Verified', color: 'text-emerald-500' },
                       { title: 'Local Protest Live', status: 'Community Verified', color: 'text-emerald-500' },
                       { title: 'Market Price Shift', status: 'Pending Verification', color: 'text-amber-500' }
                     ].map((item, i) => (
                       <div key={i} className="flex items-center justify-between p-4 bg-white/5 rounded-2xl border border-white/5">
                          <p className="text-[10px] font-bold uppercase truncate max-w-[150px]">{item.title}</p>
                          <span className={cn("text-[9px] font-black uppercase tracking-tighter px-2 py-0.5 rounded-lg bg-white/5", item.color)}>
                             {item.status}
                          </span>
                       </div>
                     ))}
                  </div>
               </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Floating Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 p-8 pt-0 pointer-events-none z-30 flex justify-center">
         <div className="bg-white/10 backdrop-blur-2xl border border-white/10 rounded-full px-8 py-4 pointer-events-auto flex gap-8 shadow-2xl">
            <button className="text-white/40 hover:text-white transition-all"><Info size={20} /></button>
            <button className="text-castl-blue hover:scale-110 transition-all"><BarChart3 size={20} /></button>
            <button className="text-white/40 hover:text-white transition-all"><MoreHorizontal size={20} /></button>
         </div>
      </div>
    </div>
  );
}
