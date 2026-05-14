import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, doc, updateDoc, getDocs, where, deleteDoc, limit } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { UserProfile, TeamMember, Role, ModerationLog, AICommand, Post } from '../types';
import { Shield, Zap, Users, Terminal, MessageSquare, Trash2, ArrowRight, Check, X, AlertTriangle, Plus, Layout, History, Command, Send, Bot, Sparkles, Loader2, Info } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatDate } from '../lib/utils';
import { aiReporterService } from '../services/aiReporterService';
import { AIConversationMessage } from '../types';

interface CoordinationHubProps {
  profile: UserProfile;
  onBack: () => void;
}

export default function CoordinationHub({ profile, onBack }: CoordinationHubProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'members' | 'ai' | 'modlog' | 'broadcast'>('overview');
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [modLogs, setModLogs] = useState<ModerationLog[]>([]);
  const [pendingCommands, setPendingCommands] = useState<AICommand[]>([]);
  const [loading, setLoading] = useState(true);
  const [newInviteRole, setNewInviteRole] = useState<Role>('team_member');
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [broadcastHeadline, setBroadcastHeadline] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [broadcastStatus, setBroadcastStatus] = useState<string | null>(null);

  // Conversational AI State
  const [aiChat, setAiChat] = useState<AIConversationMessage[]>([]);
  const [commandInput, setCommandInput] = useState('');
  const [isAiProcessing, setIsAiProcessing] = useState(false);

  useEffect(() => {
    // Load AI Chat History
    const loadHistory = async () => {
      const history = await aiReporterService.getCommandHistory(profile.uid);
      if (history.length > 0) {
        setAiChat(history);
      } else {
        setAiChat([{
          id: 'welcome',
          role: 'ai',
          text: `System Online. Authorized Admin @${profile.username} confirmed. Send a natural language command to initiate moderation or local operations. ⚡`,
          timestamp: new Date()
        }]);
      }
    };
    
    if (activeTab === 'ai') {
      loadHistory();
    }
  }, [activeTab, profile.uid, profile.username]);

  useEffect(() => {
    // Check if user is authorized team member
    const isAuthorized = profile.username === 'nishantnirala' || (profile as any).isTeamMember;
    
    if (!isAuthorized && !loading) {
      console.warn("[HUB] Unauthorized access attempt detected. Aborting listeners.");
      onBack();
      return;
    }

    console.log("[HUB] LISTENER_CONNECTED: Initializing secure team data stream...");

    const qMembers = query(collection(db, 'teamMembers'));
    const unsubMembers = onSnapshot(qMembers, (snap) => {
      const members = snap.docs.map(doc => doc.data() as TeamMember);
      setTeamMembers(members);
      
      const isMember = members.some(m => m.uid === auth.currentUser?.uid) || profile.username === 'nishantnirala';
      if (!isMember) {
        console.error("[HUB] RULE_CHECK_FAILED: User no longer has team permissions.");
        onBack();
      }
    }, (err) => {
      if (err.code === 'permission-denied') {
        console.error("[HUB] LISTENER_PERMISSION_DENIED: Access to teamMembers revoked.");
      } else {
        console.error("[HUB] Members listen error:", err);
      }
      onBack();
    });

    const qLogs = query(collection(db, 'moderationLogs'), orderBy('timestamp', 'desc'), limit(20));
    const unsubLogs = onSnapshot(qLogs, (snap) => {
      console.log("[HUB] Logs update received");
      setModLogs(snap.docs.map(doc => ({ id: doc.id, ...doc.data() }) as ModerationLog));
    }, (err) => {
      if (err.code === 'permission-denied') {
        console.error("[HUB] LISTENER_PERMISSION_DENIED: Access to moderationLogs denied.");
      } else {
        console.error("[HUB] Logs listen error:", err);
      }
    });

    const qCommands = query(collection(db, 'aiCommands'), where('status', '==', 'pending'), orderBy('timestamp', 'desc'));
    const unsubCommands = onSnapshot(qCommands, (snap) => {
      console.log("[HUB] AI Commands queue updated");
      setPendingCommands(snap.docs.map(doc => ({ id: doc.id, ...doc.data() }) as AICommand));
    }, (err) => {
      if (err.code === 'permission-denied') {
        console.error("[HUB] LISTENER_PERMISSION_DENIED: Access to aiCommands denied.");
      } else {
        console.error("[HUB] Commands listen error:", err);
      }
    });

    setLoading(false);

    return () => {
      console.log("[HUB] Terminating coordination listeners...");
      unsubMembers();
      unsubLogs();
      unsubCommands();
    };
  }, [profile.uid]);

  const generateInvite = async () => {
    const token = Math.random().toString(36).substring(2, 15);
    await addDoc(collection(db, 'teamInvites'), {
      token,
      role: newInviteRole,
      createdBy: profile.uid,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h
      used: false
    });
    setInviteToken(token);
  };

  const sendAICommand = async (command: string, payload: any = {}) => {
    await addDoc(collection(db, 'aiCommands'), {
      command,
      payload,
      issuedBy: profile.uid,
      targetBotId: 'castl_ai_reporter',
      status: 'pending',
      timestamp: serverTimestamp()
    });

    await addDoc(collection(db, 'moderationLogs'), {
      action: `AI_COMMAND_${command.toUpperCase()}`,
      targetId: 'castl_ai_reporter',
      targetType: 'user',
      actorId: profile.uid,
      actorType: 'user',
      timestamp: serverTimestamp(),
      details: payload
    });
  };

  const handleModeration = async (post: Post, action: 'DELETE_POST' | 'HIDE_POST' | 'LOCK_COMMENTS' | 'ADD_NOTICE' | 'REDUCE_VISIBILITY') => {
    try {
      const user = auth.currentUser;
      if (!user) return;
      const idToken = await user.getIdToken();
      
      const response = await fetch('/api/admin/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken,
          action,
          targetId: post.postId,
          reason: 'Manual moderation from Central Hub'
        })
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || "Moderation failed");
      }
      
      console.log("[HUB] Manual moderation successful:", action);
    } catch (err) {
      console.error("[HUB] Moderation error:", err);
      alert(`Moderation Failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const processNaturalCommand = async () => {
    if (!commandInput.trim() || isAiProcessing) return;

    const adminMessage: AIConversationMessage = {
      id: Math.random().toString(36).substring(7),
      role: 'admin',
      text: commandInput,
      timestamp: new Date()
    };

    setAiChat(prev => [...prev, adminMessage]);
    const currentInput = commandInput;
    setCommandInput('');
    setIsAiProcessing(true);

    try {
      const result = await aiReporterService.processAdminCommand(currentInput, profile.uid, aiChat);
      
      const aiResponse: AIConversationMessage = {
        id: Math.random().toString(36).substring(7),
        role: 'ai',
        text: result.response,
        timestamp: new Date(),
        status: result.success ? 'completed' : 'failed',
        action: result.actionTaken
      };

      setAiChat(prev => [...prev, aiResponse]);
    } catch (err) {
      console.error("[CORTEX] AI Execution Error:", err);
    } finally {
      setIsAiProcessing(false);
    }
  };

  const handleBroadcast = async () => {
    if (!broadcastHeadline || !broadcastMessage || isBroadcasting) return;
    setIsBroadcasting(true);
    setBroadcastStatus('publishing');
    try {
      const user = auth.currentUser;
      if (!user) throw new Error("Auth required");
      const idToken = await user.getIdToken();

      const response = await fetch('/api/admin/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken,
          action: 'ANNOUNCE',
          reason: `${broadcastHeadline.toUpperCase()}: ${broadcastMessage}`
        })
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || "Announcement failed");
      }
      
      setBroadcastHeadline('');
      setBroadcastMessage('');
      setBroadcastStatus('success');
      setTimeout(() => setBroadcastStatus(null), 3000);
    } catch (err: any) {
      console.error("Broadcast failed:", err);
      setBroadcastStatus('error');
      alert(`Broadcast Failed: ${err.message}`);
    } finally {
      setIsBroadcasting(false);
    }
  };

  const userRole = teamMembers.find(m => m.uid === profile.uid)?.role || (profile.username === 'nishantnirala' ? 'admin' : null);

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-hidden">
      {/* Header */}
      <header className="shrink-0 p-5 bg-slate-900/50 backdrop-blur-xl border-b border-white/5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/20 rounded-xl">
              <Shield className="text-indigo-400" size={18} />
            </div>
            <div>
              <h1 className="text-base font-black tracking-tighter uppercase italic">CastL Hub</h1>
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.4)]" />
                <span className="text-[8px] font-black text-indigo-400/60 tracking-widest uppercase">Mesh Active</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex -space-x-1.5 mr-2">
              {teamMembers.slice(0, 2).map(m => (
                <div key={m.uid} className="w-5 h-5 rounded-full bg-slate-800 border border-slate-950 flex items-center justify-center text-[7px] font-bold ring-1 ring-white/5">
                  {m.username.charAt(0).toUpperCase()}
                </div>
              ))}
            </div>
            <button onClick={onBack} className="p-2 bg-white/5 rounded-lg hover:bg-white/10 transition-colors">
              <X size={18} />
            </button>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex gap-2 p-4 overflow-x-auto no-scrollbar border-b border-white/5">
         {[
           { id: 'overview', icon: Layout, label: 'Overview' },
           { id: 'broadcast', icon: Zap, label: 'Announcements' },
           { id: 'members', icon: Users, label: 'Team' },
           { id: 'ai', icon: Terminal, label: 'AI Ops' },
           { id: 'modlog', icon: History, label: 'Audit Log' }
         ].map(tab => (
           <button 
             key={tab.id}
             onClick={() => setActiveTab(tab.id as any)}
             className={cn(
               "flex items-center gap-2 px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all",
               activeTab === tab.id ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20" : "bg-white/5 text-slate-400 border border-white/5"
             )}
           >
             <tab.icon size={14} />
             {tab.label}
           </button>
         ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 scroll-smooth">
        <AnimatePresence mode="wait">
          {activeTab === 'overview' && (
            <motion.div 
               initial={{ opacity: 0, y: 10 }}
               animate={{ opacity: 1, y: 0 }}
               exit={{ opacity: 0, y: -10 }}
               className="space-y-6"
            >
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-900 rounded-3xl p-6 border border-white/5">
                   <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Active Team</p>
                   <h3 className="text-3xl font-black italic">{teamMembers.length} Members</h3>
                </div>
                <div className="bg-slate-900 rounded-3xl p-6 border border-white/5">
                   <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">System Health</p>
                   <h3 className="text-3xl font-black italic text-emerald-400">NOMINAL</h3>
                </div>
              </div>

              <div className="bg-gradient-to-br from-indigo-900/50 to-slate-900 rounded-[2.5rem] p-8 border border-white/10 relative overflow-hidden">
                 <div className="absolute top-0 right-0 p-8">
                    <Shield size={64} className="text-indigo-400/10" />
                 </div>
                 <div className="relative z-10 space-y-4">
                    <h2 className="text-2xl font-black italic uppercase tracking-tighter">Vision Control</h2>
                    <p className="text-xs text-slate-400 leading-relaxed max-w-[280px]">
                       You are currently in the Root Authorization Layer. Every action is signed and tied to your identity as a CastL founder.
                    </p>
                    <div className="flex gap-2 pt-4">
                       <span className="bg-indigo-500 text-[8px] font-black uppercase px-3 py-1 rounded-full tracking-widest">
                         {userRole}
                       </span>
                       <span className="bg-white/10 text-[8px] font-black uppercase px-3 py-1 rounded-full tracking-widest">
                         Root Admin: @nishantnirala
                       </span>
                    </div>
                 </div>
              </div>

              <div className="space-y-4">
                 <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">Recent Activity</h4>
                 <div className="space-y-3">
                    {modLogs.slice(0, 5).map(log => (
                      <div key={log.id} className="bg-slate-900/50 p-4 rounded-2xl border border-white/5 flex items-center justify-between">
                         <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center">
                               {log.action.includes('AI') ? <Terminal size={14} /> : <Shield size={14} />}
                            </div>
                            <div>
                               <p className="text-[11px] font-bold">{log.action}</p>
                               <p className="text-[9px] text-slate-500">{formatDate(log.timestamp)}</p>
                            </div>
                         </div>
                         <ArrowRight size={14} className="text-slate-700" />
                      </div>
                    ))}
                 </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'members' && (
            <motion.div 
               initial={{ opacity: 0, x: 20 }}
               animate={{ opacity: 1, x: 0 }}
               className="space-y-6"
            >
              <div className="bg-slate-900 rounded-[2.5rem] p-6 border border-white/5 space-y-6">
                <div className="flex items-center justify-between">
                   <h3 className="text-sm font-black uppercase tracking-widest italic">Invite New Specialist</h3>
                   <Terminal size={16} className="text-indigo-400" />
                </div>
                
                <div className="flex gap-2">
                   {(['moderator', 'analyst', 'ai_ops', 'team_member'] as Role[]).map(role => (
                     <button 
                       key={role}
                       onClick={() => setNewInviteRole(role)}
                       className={cn(
                         "flex-1 py-3 px-2 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all border",
                         newInviteRole === role ? "bg-white text-black border-white" : "bg-white/5 text-slate-400 border-white/5"
                       )}
                     >
                        {role.replace('_', ' ')}
                     </button>
                   ))}
                </div>

                <button 
                  onClick={generateInvite}
                  className="w-full bg-indigo-600 font-black py-4 rounded-2xl text-[10px] uppercase tracking-widest shadow-xl shadow-indigo-600/20 active:scale-95 transition-all"
                >
                  Generate Private Token
                </button>

                {inviteToken && (
                  <div className="p-4 bg-black/40 rounded-2xl border border-indigo-500/30 flex items-center justify-between animate-pulse">
                     <span className="text-xs font-mono text-indigo-400">{inviteToken}</span>
                     <button className="text-[8px] font-black text-indigo-400 uppercase tracking-widest underline">Copy Hub Link</button>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                 <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">Active Deployment</h4>
                 <div className="space-y-3">
                    {teamMembers.map(member => (
                      <div key={member.uid} className="bg-slate-900 p-4 rounded-2xl border border-white/5 flex items-center justify-between">
                         <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-indigo-500/10 flex items-center justify-center text-indigo-400 border border-indigo-500/20 font-black italic">
                               {member.username.charAt(0).toUpperCase()}
                            </div>
                            <div>
                               <p className="text-xs font-black">@{member.username}</p>
                               <p className="text-[9px] text-indigo-400/60 font-black uppercase tracking-widest">{member.role}</p>
                            </div>
                         </div>
                         <button className="p-2 text-red-500/40 hover:text-red-500 transition-colors">
                            <X size={16} />
                         </button>
                      </div>
                    ))}
                 </div>
              </div>
            </motion.div>
          )}          {activeTab === 'ai' && (
            <motion.div 
               initial={{ opacity: 0 }}
               animate={{ opacity: 1 }}
               className="h-full flex flex-col relative"
            >
              <div className="shrink-0 bg-slate-900 border border-indigo-500/20 p-4 rounded-2xl flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400">@castlreporter active</span>
                </div>
                <div className="flex gap-4">
                  <span className="text-[8px] font-mono text-white/20">CORTEX_MODE: NEURAL_EXEC</span>
                  <span className="text-[8px] font-mono text-white/20">LATENCY: 42ms</span>
                </div>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto no-scrollbar pb-40">
                {aiChat.map((msg) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, x: msg.role === 'admin' ? 20 : -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className={cn(
                      "flex flex-col max-w-[85%] space-y-1 mb-4",
                      msg.role === 'admin' ? "ml-auto items-end" : "mr-auto items-start"
                    )}
                  >
                    <div className={cn(
                      "flex items-center gap-2 mb-1 px-2",
                      msg.role === 'admin' ? "flex-row-reverse" : "flex-row"
                    )}>
                      {msg.role === 'ai' ? (
                        <div className="w-5 h-5 bg-indigo-500 rounded-lg flex items-center justify-center">
                          <Bot size={10} className="text-white" />
                        </div>
                      ) : (
                        <div className="w-5 h-5 bg-white/10 rounded-lg flex items-center justify-center">
                          <Users size={10} className="text-white" />
                        </div>
                      )}
                      <span className="text-[10px] font-black uppercase tracking-widest text-white/40">
                        {msg.role === 'ai' ? 'CastL Reporter' : 'Admin'}
                      </span>
                    </div>

                    <div className={cn(
                      "p-4 rounded-3xl text-sm leading-relaxed shadow-lg",
                      msg.role === 'admin' 
                        ? "bg-indigo-600 text-white rounded-tr-none border border-white/10" 
                        : "bg-slate-900 text-slate-100 rounded-tl-none border border-indigo-500/10"
                    )}>
                      {msg.text}
                      
                      {msg.action && (
                        <div className="mt-3 pt-3 border-t border-white/5 flex items-center gap-2">
                          <div className={cn(
                            "px-2 py-0.5 text-[8px] font-black rounded uppercase tracking-widest border",
                            msg.status === 'failed' ? "bg-red-500/10 text-red-400 border-red-500/20" : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                          )}>
                             {msg.action} {msg.status === 'failed' ? '(FAILED)' : '(EXECUTED)'}
                          </div>
                          <span className="text-[9px] text-white/40 italic">Signal Match 98%</span>
                        </div>
                      )}
                    </div>
                  </motion.div>
                ))}

                {isAiProcessing && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mr-auto max-w-[80%] flex flex-col items-start gap-2"
                  >
                    <div className="flex items-center gap-2 p-4 bg-slate-900 border border-indigo-500/20 rounded-3xl rounded-tl-none">
                      <Loader2 className="animate-spin text-indigo-400" size={14} />
                      <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400 animate-pulse">
                        Analyzing Command...
                      </span>
                    </div>
                  </motion.div>
                )}
              </div>

              {/* Chat Input Floating Box - Sticky to bottom of its flex container */}
              <div className="sticky bottom-0 left-0 right-0 p-4 bg-slate-950/90 backdrop-blur-xl border-t border-white/5 z-20">
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3">
                    {[
                      "delete @handle last post",
                      "summarize mumbai trends",
                      "post announcement",
                      "lock comments",
                      "add notice",
                      "reduce engagement"
                    ].map(sug => (
                      <button 
                        key={sug}
                        onClick={() => setCommandInput(sug)}
                        className="px-3 py-1.5 bg-white/5 border border-white/5 rounded-lg text-[8px] font-black uppercase tracking-wider text-slate-500 whitespace-nowrap hover:bg-white/10 transition-colors"
                      >
                        {sug}
                      </button>
                    ))}
                </div>
                
                <div className="bg-slate-900 p-1.5 rounded-2xl border border-indigo-500/30 flex items-end gap-2 shadow-[0_-10px_30px_rgba(37,99,235,0.1)]">
                  <textarea
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        processNaturalCommand();
                      }
                    }}
                    placeholder="Command @castlreporter..."
                    className="flex-1 bg-transparent border-none p-3 text-sm font-medium focus:ring-0 resize-none max-h-32 no-scrollbar text-white placeholder:text-white/20"
                    rows={1}
                  />
                  <button 
                    onClick={processNaturalCommand}
                    disabled={!commandInput.trim() || isAiProcessing}
                    className={cn(
                      "p-3 rounded-xl transition-all active:scale-95 shrink-0",
                      commandInput.trim() ? "bg-indigo-600 text-white shadow-lg" : "bg-white/5 text-white/20"
                    )}
                  >
                    {isAiProcessing ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'modlog' && (
            <motion.div 
               initial={{ opacity: 0 }}
               animate={{ opacity: 1 }}
               className="space-y-4"
            >
              {modLogs.map(log => (
                <div key={log.id} className="bg-slate-900 p-6 rounded-3xl border border-white/5 space-y-3">
                   <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                         <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">{log.action}</span>
                         <span className="text-[8px] text-white/20">•</span>
                         <span className="text-[10px] text-white/40">{formatDate(log.timestamp)}</span>
                      </div>
                      <div className="px-2 py-0.5 bg-indigo-500/10 text-indigo-400 text-[8px] font-black rounded-lg border border-indigo-500/20">
                         {log.actorType.toUpperCase()}
                      </div>
                   </div>
                   <p className="text-xs text-slate-400 leading-relaxed italic">
                      Targeted {log.targetType} id: {log.targetId.substring(0, 10)}... 
                      Action performed by actor: {log.actorId.substring(0, 5)}
                   </p>
                   {log.reason && (
                      <div className="p-3 bg-black/20 rounded-xl border-l-2 border-slate-700">
                         <p className="text-[10px] font-medium text-slate-500">Reason: {log.reason}</p>
                      </div>
                   )}
                </div>
              ))}
            </motion.div>
          )}

           {activeTab === 'broadcast' && (
             <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-6"
             >
                <div className="bg-slate-900 rounded-[2.5rem] p-6 border border-white/5 space-y-6 shadow-2xl">
                  <h3 className="text-sm font-black uppercase tracking-widest italic flex items-center gap-2">
                    <Zap size={16} className="text-amber-400" />
                    Global Announcement
                  </h3>
                  <div className="space-y-4">
                    <input 
                      type="text" 
                      value={broadcastHeadline}
                      onChange={(e) => setBroadcastHeadline(e.target.value)}
                      placeholder="Headline (UPPERCASE)"
                      className="w-full bg-white/5 border border-white/5 p-4 rounded-2xl text-xs font-black uppercase tracking-wider focus:outline-none focus:border-indigo-500/50 transition-all placeholder:text-white/10 text-white"
                    />
                    <textarea 
                      rows={4}
                      value={broadcastMessage}
                      onChange={(e) => setBroadcastMessage(e.target.value)}
                      placeholder="Broadcast message to all community members..."
                      className="w-full bg-white/5 border border-white/5 p-4 rounded-2xl text-xs font-medium focus:outline-none focus:border-indigo-500/50 transition-all placeholder:text-white/10 no-scrollbar text-white"
                    />
                    
                    {broadcastStatus === 'success' && (
                      <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-[10px] font-black uppercase tracking-widest text-emerald-400 text-center">
                        Signal Transmitted Successfully
                      </div>
                    )}

                    <button 
                      onClick={handleBroadcast}
                      disabled={!broadcastHeadline || !broadcastMessage || isBroadcasting}
                      className={cn(
                        "w-full font-black py-4 rounded-2xl text-[10px] uppercase tracking-widest active:scale-95 transition-all flex items-center justify-center gap-2",
                        isBroadcasting ? "bg-white/10 text-white/20" : "bg-white text-black shadow-xl"
                      )}
                    >
                      {isBroadcasting ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} fill="currentColor" />}
                      Push Global Notification
                    </button>
                  </div>
                </div>
             </motion.div>
           )}
        </AnimatePresence>
      </div>

    </div>
  );
}

