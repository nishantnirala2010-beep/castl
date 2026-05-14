import React, { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, onSnapshot, updateDoc, query, collection, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import { UserProfile, AICommand } from './types';
import { cn } from './lib/utils';
import { aiReporterService } from './services/aiReporterService';

// Screens
import Home from './screens/Home';
import Shorts from './screens/Shorts';
import Search from './screens/Search';
import Profile from './screens/Profile';
import CoordinationHub from './screens/CoordinationHub';
import PostScreen from './screens/PostScreen';
import AuthScreen from './screens/AuthScreen';
import AnalyticsScreen from './screens/AnalyticsScreen';
import SettingsScreen from './screens/SettingsScreen';

// Components
import BottomNav from './components/BottomNav';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldAlert, Camera, Mic, MapPin, Volume2 } from 'lucide-react';

import { APIProvider } from '@vis.gl/react-google-maps';
import { LocationProvider } from './contexts/LocationContext';

const API_KEY = process.env.GOOGLE_MAPS_PLATFORM_KEY || '';
const hasValidKey = Boolean(API_KEY) && API_KEY !== 'YOUR_API_KEY';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const usernameFixAttempted = useRef(false);
  const [activeTab, setActiveTab] = useState(() => localStorage.getItem('castl_active_tab') || 'home');
  const [isUploading, setIsUploading] = useState(() => localStorage.getItem('castl_is_uploading') === 'true');
  const [isEmergencyMode, setIsEmergencyMode] = useState(false);
  const [sosActive, setSosActive] = useState(false);
  const [viewingProfileId, setViewingProfileId] = useState<string | null>(null);
  const [isTeamMember, setIsTeamMember] = useState(false);

  useEffect(() => {
    if (user && profile) {
      // Root check
      if (profile.username === 'nishantnirala') {
        setIsTeamMember(true);
        return;
      }

      // Check teamMembers collection
      const unsub = onSnapshot(doc(db, 'teamMembers', user.uid), (snap) => {
        setIsTeamMember(snap.exists());
      }, (err) => {
        console.error("[AUTH] Team membership listen error:", err);
      });
      return () => unsub();
    }
  }, [user, profile]);

  useEffect(() => {
    localStorage.setItem('castl_active_tab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    if (user && isTeamMember) {
      // Monitor AI Commands for the bot to execute
      const q = query(collection(db, 'aiCommands'), where('status', '==', 'pending'), where('targetBotId', '==', 'castl_ai_reporter'));
      const unsub = onSnapshot(q, async (snap) => {
        console.log(`[AI_COORDINATION] LISTENER_CONNECTED: AI System monitoring ${snap.size} commands.`);
        for (const docChange of snap.docChanges()) {
          if (docChange.type === 'added') {
            const cmd = { id: docChange.doc.id, ...docChange.doc.data() } as AICommand;
            console.log(`[AI_COORDINATION] Bot received command: ${cmd.command}`);
            
            // Artificial delay to simulate processing
            setTimeout(async () => {
              try {
                await updateDoc(doc(db, 'aiCommands', cmd.id), { status: 'executed' });
                console.log(`[AI_COORDINATION] Bot executed: ${cmd.command}`);
              } catch (e) {
                console.error("[AI_COORDINATION] Command execution failed:", e);
                try {
                  await updateDoc(doc(db, 'aiCommands', cmd.id), { status: 'failed' });
                } catch (innerErr) {
                  console.error("[AI_COORDINATION] Failed to even set 'failed' status:", innerErr);
                }
              }
            }, 3000);
          }
        }
      }, (err) => {
        if (err.code === 'permission-denied') {
          console.warn("[AI_COORDINATION] LISTENER_PERMISSION_DENIED: Access to private coordination queue restricted.");
        } else {
          console.error("[AI_COORDINATION] Listener error:", err);
        }
      });
      return () => unsub();
    }
  }, [user, isTeamMember]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isUploading || sosActive) {
        e.preventDefault();
        e.returnValue = 'Activity in progress. Leaving now will interrupt the signal.';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isUploading, sosActive]);

  useEffect(() => {
    const handleStorageChange = () => {
      setIsUploading(localStorage.getItem('castl_is_uploading') === 'true');
    };
    window.addEventListener('storage', handleStorageChange);
    handleStorageChange();
    const interval = setInterval(handleStorageChange, 500);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      clearInterval(interval);
    };
  }, []);

  const handleTabChange = (tabId: string) => {
    if (isUploading && activeTab === 'post' && tabId !== 'post') {
      alert("Broadcast in progress. Please wait.");
      return;
    }
    setViewingProfileId(null);
    setActiveTab(tabId);
  };

  const handleProfileClick = (uid: string) => {
    if (uid === auth.currentUser?.uid) {
      setActiveTab('profile');
      setViewingProfileId(null);
    } else {
      setViewingProfileId(uid);
      setActiveTab('view_profile');
    }
  };

  const renderScreen = () => {
    if (activeTab === 'view_profile' && viewingProfileId) {
      return (
        <Profile 
          profileId={viewingProfileId} 
          onLogout={() => auth.signOut()} 
          onNavigate={handleTabChange}
          isOtherProfile
          onBack={() => handleTabChange('home')}
        />
      );
    }

    switch (activeTab) {
      case 'home': return <Home profile={profile} onPostClick={() => setActiveTab('post')} onProfileClick={handleProfileClick} isTeamMember={isTeamMember} onCoordinationClick={() => setActiveTab('coordination_hub')} />;
      case 'shorts': return <Shorts onProfileClick={handleProfileClick} />;
      case 'post': return <PostScreen profile={profile} onBack={() => handleTabChange('home')} setIsUploading={setIsUploading} />;
      case 'search': return <Search />;
      case 'profile': return <Profile profile={profile} onLogout={() => auth.signOut()} onNavigate={handleTabChange} />;
      case 'analytics': return <AnalyticsScreen profile={profile} onBack={() => setActiveTab('profile')} />;
      case 'settings': return <SettingsScreen profile={profile} onBack={() => setActiveTab('profile')} onLogout={() => auth.signOut()} />;
      case 'coordination_hub': return profile ? <CoordinationHub profile={profile} onBack={() => setActiveTab('home')} /> : <Home profile={profile} onProfileClick={handleProfileClick} isTeamMember={isTeamMember} onCoordinationClick={() => setActiveTab('coordination_hub')} />;
      default: return <Home profile={profile} onProfileClick={handleProfileClick} isTeamMember={isTeamMember} onCoordinationClick={() => setActiveTab('coordination_hub')} />;
    }
  };

  const handleTriggerSOS = () => {
    if (profile?.emergencySettings?.enabled) {
      setSosActive(true);
      console.log("EMERGENCY SOS ACTIVATED");
    } else {
      alert("Emergency Broadcast is not configured. Enable it in Settings > Safety.");
      setActiveTab('settings');
    }
  };

  useEffect(() => {
    if (user) {
      aiReporterService.initializeAIProfile();
    }
  }, [user]);

  useEffect(() => {
    let profileUnsubscribe: (() => void) | null = null;
    
    const authUnsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      console.log("[AUTH] State Changed. User:", firebaseUser?.uid, "| Email Verified:", firebaseUser?.emailVerified);
      
      if (!user && !profile) setLoading(true);
      if (firebaseUser) {
        profileUnsubscribe = onSnapshot(doc(db, 'users', firebaseUser.uid), (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data() as UserProfile;
            console.log("[AUTH] Profile found for:", data.username);
            
            if (data.username === 'nishantnirala50' && !usernameFixAttempted.current) {
              console.log("[AUTH] Legacy username detected, applying update to @nishantnirala...");
              usernameFixAttempted.current = true;
              updateDoc(doc(db, 'users', firebaseUser.uid), { 
                username: 'nishantnirala',
                normalizedHandle: 'nishantnirala',
                originalHandle: '@nishantnirala',
                updatedAt: serverTimestamp()
              });
            }

            setProfile(data);
          } else {
            console.warn("[AUTH] No profile document found for UID:", firebaseUser.uid);
            setProfile(null);
          }
          setUser(firebaseUser);
          setLoading(false);
        }, (err) => {
          console.error("[AUTH] Profile listen error:", err);
          setUser(firebaseUser);
          setLoading(false);
        });
      } else {
        console.log("[AUTH] No user authenticated.");
        if (profileUnsubscribe) profileUnsubscribe();
        setUser(null);
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      authUnsubscribe();
      if (profileUnsubscribe) profileUnsubscribe();
    };
  }, []);

  const mainContent = (
    <div className="flex flex-col h-screen max-w-md mx-auto bg-castl-black relative overflow-hidden font-sans text-white">
      {loading ? (
        <div className="flex flex-col items-center justify-center h-full space-y-4">
          <div className="w-16 h-16 border-4 border-castl-blue border-t-transparent rounded-full animate-spin" />
          <h1 className="text-2xl font-black tracking-tighter animate-pulse italic text-white uppercase">CASTL</h1>
        </div>
      ) : !user || (!profile && user) || (user && user.email && !user.emailVerified && !user.phoneNumber) ? (
        <AuthScreen currentUser={user} profile={profile} />
      ) : (
        <>
          <main className="flex-1 overflow-y-auto pb-20 custom-scrollbar">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
                className="h-full"
              >
                {renderScreen()}
              </motion.div>
            </AnimatePresence>
          </main>

          <BottomNav activeTab={activeTab} setActiveTab={handleTabChange} />

          {profile?.emergencySettings?.sosButtonEnabled && !isEmergencyMode && activeTab !== 'post' && (
            <motion.button 
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              whileTap={{ scale: 0.9 }}
              onContextMenu={(e) => e.preventDefault()}
              onTouchStart={() => {
                const timer = setTimeout(handleTriggerSOS, 2000);
                (window as any).sosTimer = timer;
              }}
              onTouchEnd={() => {
                clearTimeout((window as any).sosTimer);
              }}
              className="fixed bottom-24 right-6 z-50 w-16 h-16 bg-red-500 rounded-full flex items-center justify-center shadow-[0_0_30px_rgba(239,68,68,0.5)] border-4 border-castl-black active:scale-95 transition-all group"
            >
               <ShieldAlert className="text-white group-active:animate-bounce" size={24} />
            </motion.button>
          )}

          <AnimatePresence>
            {sosActive && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[100] bg-red-600 flex flex-col items-center justify-center p-8 space-y-12"
              >
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-red-500 via-red-600 to-red-800 animate-pulse" />
                <div className="relative z-10 flex flex-col items-center text-center space-y-8">
                  <div className="w-32 h-32 bg-white rounded-full flex items-center justify-center animate-bounce shadow-2xl">
                     <ShieldAlert className="text-red-600" size={64} />
                  </div>
                  <div className="space-y-4">
                    <h2 className="text-4xl font-black italic uppercase tracking-tighter text-white">EMERGENCY SOS</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-4 w-full">
                     {[
                       { icon: Camera, label: 'RECORDING VIDEO', active: profile?.emergencySettings?.autoRecordVideo },
                       { icon: Mic, label: 'CAPTURING AUDIO', active: profile?.emergencySettings?.autoRecordAudio },
                       { icon: MapPin, label: 'SHARING LOCATION', active: profile?.emergencySettings?.autoShareLocation },
                       { icon: Volume2, label: 'SIREN ACTIVE', active: true }
                     ].map((item, i) => (
                       <div key={i} className={cn(
                         "p-4 rounded-3xl border flex flex-col items-center gap-3 transition-all",
                         item.active ? "bg-white/20 border-white/40 text-white" : "bg-black/20 border-white/5 text-white/20"
                       )}>
                          <item.icon size={20} className={item.active ? "animate-pulse" : ""} />
                          <span className="text-[8px] font-black uppercase tracking-widest">{item.label}</span>
                       </div>
                     ))}
                  </div>
                </div>
                <div className="relative z-10 w-full space-y-4">
                  <button 
                    onClick={() => {
                      const pass = prompt("Enter emergency pin to deactivate:");
                      if (pass === "1234") setSosActive(false);
                    }}
                    className="w-full bg-white text-red-600 font-black py-6 rounded-[2rem] uppercase tracking-widest text-xs"
                  >
                    DEACTIVATE (SECURE)
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );

  const wrappedContent = (
    <LocationProvider profile={profile}>
      {mainContent}
    </LocationProvider>
  );

  if (hasValidKey) {
    return (
      <APIProvider apiKey={API_KEY} version="weekly">
        {wrappedContent}
      </APIProvider>
    );
  }

  return wrappedContent;
}
