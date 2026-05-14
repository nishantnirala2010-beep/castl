import React, { useState, useEffect } from 'react';
import { UserProfile, UserPreferences, EmergencySettings, OperationType } from '../types';
import { db, auth } from '../firebase';
import { doc, updateDoc, serverTimestamp, query, where, getDocs, collection } from 'firebase/firestore';
import { 
  ChevronLeft, User, Shield, Bell, Eye, EyeOff, Palette, 
  Settings as SettingsIcon, LogOut, Check, ArrowRight,
  Camera, Mic, MapPin, AlertTriangle, Info, Lock, Ghost,
  Cloud, Smartphone, Globe, Sliders, Smartphone as Phone,
  CreditCard, UserPlus, Slash, XCircle, Moon, Sun, Monitor,
  Type, Globe2, AlertCircle, ShieldCheck, Heart, MessageSquare, 
  Users, Zap, HelpCircle, HardDrive, Share2, Video, Waves
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, handleFirestoreError } from '../lib/utils';

interface SettingsScreenProps {
  profile: UserProfile | null;
  onBack: () => void;
  onLogout: () => void;
}

type SettingsSection = 'main' | 'account' | 'privacy' | 'notifications' | 'appearance' | 'feed' | 'security' | 'safety' | 'about';

export default function SettingsScreen({ profile, onBack, onLogout }: SettingsScreenProps) {
  const [activeSection, setActiveSection] = useState<SettingsSection>('main');
  const [loading, setLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Form states
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [website, setWebsite] = useState(profile?.website || '');
  const [location, setLocation] = useState(profile?.address || '');
  const [usernameAvailability, setUsernameAvailability] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [hasInteracted, setHasInteracted] = useState({ username: false });

  const checkUsernameAvailability = async (val: string) => {
    const clean = val.toLowerCase().replace(/[^a-z0-9_]/g, '');
    setUsername(clean);
    
    if (clean === profile?.username) {
      setUsernameAvailability('available');
      return;
    }

    if (clean.length < 3) {
      setUsernameAvailability('idle');
      return;
    }

    setUsernameAvailability('checking');
    try {
      const q = query(collection(db, 'users'), where('username', '==', clean));
      const snap = await getDocs(q);
      if (snap.empty) {
        setUsernameAvailability('available');
      } else {
        setUsernameAvailability('taken');
      }
    } catch (e) {
      console.error(e);
      setUsernameAvailability('idle');
    }
  };

  const handleUpdateProfile = async () => {
    if (!profile?.uid) return;
    if (usernameAvailability === 'taken') return;
    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        displayName,
        username: username.toLowerCase().replace(/[^a-z0-9_]/g, ''),
        bio,
        website,
        address: location,
        updatedAt: serverTimestamp()
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    } finally {
      setLoading(false);
    }
  };

  const toggleAnonymous = async () => {
    if (!profile?.uid) return;
    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        isAnonymous: !profile.isAnonymous,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    } finally {
      setLoading(false);
    }
  };

  const updatePreference = async (category: keyof UserPreferences, key: string, value: any) => {
    if (!profile?.uid) return;
    try {
      const newPrefs = {
        ...(profile.preferences || {}),
        [category]: {
          ...(profile.preferences?.[category] || {}),
          [key]: value
        }
      };
      await updateDoc(doc(db, 'users', profile.uid), {
        preferences: newPrefs,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    }
  };

  const updateEmergency = async (key: keyof EmergencySettings, value: any) => {
    if (!profile?.uid) return;
    try {
      const newEmergency = {
        ...(profile.emergencySettings || {
          enabled: false,
          autoRecordVideo: false,
          autoRecordAudio: false,
          autoShareLocation: false,
          notifyNearby: false,
          notifyAuthorities: false,
          sosButtonEnabled: false,
          emergencyContacts: []
        }),
        [key]: value
      };
      await updateDoc(doc(db, 'users', profile.uid), {
        emergencySettings: newEmergency,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    }
  };

  const renderHeader = (title: string, backTo: SettingsSection = 'main') => (
    <div className="flex items-center gap-4 px-6 py-8 border-b border-white/5 bg-castl-black sticky top-0 z-20">
      <button 
        onClick={() => {
          if (activeSection === 'main') onBack();
          else setActiveSection(backTo);
        }}
        className="p-3 bg-white/5 rounded-2xl text-white/40 active:scale-90 transition-all"
      >
        <ChevronLeft size={20} />
      </button>
      <div>
        <h2 className="text-xl font-black italic uppercase tracking-tighter">{title}</h2>
        <p className="text-[10px] font-bold text-white/20 uppercase tracking-[0.2em]">Configure your experience</p>
      </div>
    </div>
  );

  const renderToggle = (label: string, description: string, checked: boolean, onChange: (val: boolean) => void, icon: any) => (
    <div className="flex items-center justify-between p-6 bg-white/5 rounded-[2rem] border border-white/5 group hover:bg-white/[0.07] transition-all">
      <div className="flex gap-4 items-start pr-4">
        <div className="p-3 bg-castl-blue/10 rounded-2xl text-castl-blue mt-0.5">
          {React.createElement(icon, { size: 20 })}
        </div>
        <div className="space-y-1">
          <p className="text-sm font-black uppercase tracking-tight text-white">{label}</p>
          <p className="text-[10px] font-bold text-white/30 uppercase leading-relaxed">{description}</p>
        </div>
      </div>
      <button 
        onClick={() => onChange(!checked)}
        className={cn(
          "relative w-12 h-6 rounded-full transition-all duration-300 flex items-center px-1",
          checked ? "bg-castl-blue" : "bg-white/10"
        )}
      >
        <div className={cn(
          "w-4 h-4 rounded-full bg-white transition-all duration-300 shadow-lg",
          checked ? "translate-x-6" : "translate-x-0"
        )} />
      </button>
    </div>
  );

  const renderSectionItem = (icon: any, label: string, onClick: () => void, color: string = "text-white/40", rightLabel?: string) => (
    <button 
      onClick={onClick}
      className="w-full flex items-center justify-between p-6 bg-white/5 rounded-[2rem] border border-white/5 hover:bg-white/[0.07] active:scale-[0.98] transition-all group"
    >
      <div className="flex items-center gap-4">
        <div className={cn("p-3 bg-white/5 rounded-2xl transition-colors group-hover:bg-white/10", color)}>
          {React.createElement(icon, { size: 20 })}
        </div>
        <span className="text-sm font-black uppercase tracking-tight text-white/80">{label}</span>
      </div>
      <div className="flex items-center gap-2 text-white/20">
        {rightLabel && <span className="text-[10px] font-bold uppercase tracking-widest">{rightLabel}</span>}
        <ChevronRight size={16} />
      </div>
    </button>
  );

  const renderMainSettings = () => (
    <div className="space-y-8 pb-32">
      {/* Quick Profile Overview */}
      <div className="px-6">
        <div className="bg-gradient-to-br from-castl-blue to-castl-black p-8 rounded-[3rem] border border-white/10 shadow-2xl relative overflow-hidden flex items-center gap-6">
           <div className="w-20 h-20 rounded-3xl overflow-hidden border-4 border-white/10 shadow-xl relative z-10">
              <img src={profile?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${profile?.uid}`} className="w-full h-full object-cover" alt="" />
           </div>
           <div className="relative z-10">
              <h3 className="text-xl font-black italic uppercase italic tracking-tighter text-white">{profile?.displayName}</h3>
              <p className="text-[10px] font-bold text-white/60 uppercase tracking-widest">@{profile?.username || 'user'}</p>
              <button 
                onClick={() => setActiveSection('account')}
                className="mt-3 bg-white text-black text-[10px] font-black uppercase tracking-widest px-6 py-2 rounded-full hover:bg-white/90 transition-all border-none"
              >
                Edit Profile
              </button>
           </div>
           <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-white/5 rounded-full blur-3xl" />
        </div>
      </div>

      {/* Sections Grid */}
      <div className="px-6 space-y-4">
        <div className="space-y-3">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20 ml-4">Account & Identity</p>
          {renderSectionItem(User, "Personal Info", () => setActiveSection('account'))}
          {renderSectionItem(Ghost, "Anonymous Mode", () => toggleAnonymous(), profile?.isAnonymous ? "text-castl-blue" : "text-white/40", profile?.isAnonymous ? "ON" : "OFF")}
        </div>

        <div className="space-y-3 pt-4">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20 ml-4">Preferences</p>
          {renderSectionItem(Shield, "Privacy Control", () => setActiveSection('privacy'))}
          {renderSectionItem(Bell, "Notifications", () => setActiveSection('notifications'))}
          {renderSectionItem(Palette, "Appearance", () => setActiveSection('appearance'))}
          {renderSectionItem(Sliders, "Feed Settings", () => setActiveSection('feed'))}
        </div>

        <div className="space-y-3 pt-4">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20 ml-4">Safety & Security</p>
          {renderSectionItem(ShieldCheck, "Login & Security", () => setActiveSection('security'))}
          {renderSectionItem(AlertTriangle, "Emergency Broadcast", () => setActiveSection('safety'), "text-red-500")}
        </div>

        <div className="space-y-3 pt-4">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20 ml-4">Support</p>
          {renderSectionItem(Info, "About CastL", () => setActiveSection('about'))}
          {renderSectionItem(HelpCircle, "Help & Feedback", () => {})}
        </div>

        <div className="pt-8 pb-12">
          <button 
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-3 p-6 bg-red-500/10 border border-red-500/20 rounded-[2rem] text-red-500 font-black uppercase tracking-widest text-xs active:scale-95 transition-all"
          >
            <LogOut size={18} />
            Logout from Session
          </button>
          <p className="text-center text-[10px] font-bold text-white/10 uppercase tracking-widest mt-6">
            CastL Build 2026.05.12.1 • v1.0.4 Pre-Alpha
          </p>
        </div>
      </div>
    </div>
  );

  const renderAccountSettings = () => (
    <div className="space-y-8 pb-32">
       <div className="px-6 space-y-6">
         {/* Profile Media */}
         <div className="flex justify-center py-6">
            <div className="relative">
              <div className="w-32 h-32 rounded-[2.5rem] overflow-hidden border-4 border-white/5 relative group bg-white/5">
                 <img src={profile?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${profile?.uid}`} className="w-full h-full object-cover" alt="" />
                 <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all">
                    <Camera className="text-white" size={24} />
                 </div>
              </div>
              <button className="absolute -bottom-2 -right-2 bg-castl-blue p-3 rounded-2xl shadow-xl shadow-castl-blue/30 border-2 border-castl-black">
                 <Camera size={16} className="text-white" />
              </button>
            </div>
         </div>

         {/* Form */}
         <div className="space-y-6">
            <div className="space-y-3">
              <label className="text-[10px] font-black uppercase tracking-widest text-white/30 ml-4">Full Name</label>
              <input 
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Nishant Nirala"
                className="w-full bg-white/5 border border-white/5 p-6 rounded-[2rem] focus:outline-none focus:border-castl-blue focus:bg-white/10 transition-all text-white font-bold"
              />
            </div>

            <div className="space-y-3">
              <label className="text-[10px] font-black uppercase tracking-widest text-white/30 ml-4">Handle (@username)</label>
              <div className="relative">
                 <span className="absolute left-6 top-1/2 -translate-y-1/2 text-white/20 font-black text-lg">@</span>
                 <input 
                   value={username}
                   onChange={(e) => {
                     setHasInteracted({ ...hasInteracted, username: true });
                     checkUsernameAvailability(e.target.value);
                   }}
                   placeholder="nishantnirala"
                   className={cn(
                     "w-full bg-white/5 border p-6 pl-12 rounded-[2rem] focus:outline-none transition-all text-white font-bold",
                     usernameAvailability === 'available' ? "border-castl-accent/50 bg-white/[0.07]" : 
                     usernameAvailability === 'taken' ? "border-red-500/50" : "border-white/5 focus-within:border-castl-blue"
                   )}
                 />
                 <div className="absolute right-6 top-1/2 -translate-y-1/2 flex items-center gap-2">
                    {usernameAvailability === 'checking' && <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />}
                    {usernameAvailability === 'available' && username !== profile?.username && <Check size={16} className="text-castl-accent" />}
                    {usernameAvailability === 'taken' && <AlertCircle size={16} className="text-red-500" />}
                 </div>
              </div>
              {usernameAvailability === 'taken' && <p className="text-[10px] font-bold text-red-500 mt-1 ml-6 uppercase">Username taken</p>}
            </div>

            <div className="space-y-3">
              <label className="text-[10px] font-black uppercase tracking-widest text-white/30 ml-4">Bio / About</label>
              <textarea 
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Truth seeker. Ground reporter. Tech enthusiast."
                rows={4}
                className="w-full bg-white/5 border border-white/5 p-6 rounded-[2rem] focus:outline-none focus:border-castl-blue focus:bg-white/10 transition-all text-white font-medium resize-none"
              />
            </div>

            <div className="space-y-3">
              <label className="text-[10px] font-black uppercase tracking-widest text-white/30 ml-4">Website</label>
              <div className="relative">
                 < Globe2 className="absolute left-6 top-1/2 -translate-y-1/2 text-white/20" size={18} />
                 <input 
                   value={website}
                   onChange={(e) => setWebsite(e.target.value)}
                   placeholder="https://nishant.com"
                   className="w-full bg-white/5 border border-white/5 p-6 pl-14 rounded-[2rem] focus:outline-none focus:border-castl-blue focus:bg-white/10 transition-all text-white"
                 />
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-[10px] font-black uppercase tracking-widest text-white/30 ml-4">Location</label>
              <div className="relative">
                 < MapPin className="absolute left-6 top-1/2 -translate-y-1/2 text-white/20" size={18} />
                 <input 
                   value={location}
                   onChange={(e) => setLocation(e.target.value)}
                   placeholder="New Delhi, India"
                   className="w-full bg-white/5 border border-white/5 p-6 pl-14 rounded-[2rem] focus:outline-none focus:border-castl-blue focus:bg-white/10 transition-all text-white"
                 />
              </div>
            </div>
         </div>
       </div>

       {/* Floating Save Button */}
       <div className="fixed bottom-10 left-6 right-6 z-30">
          <button 
            onClick={handleUpdateProfile}
            disabled={loading}
            className="w-full bg-castl-blue text-white font-black py-6 rounded-[2.5rem] shadow-2xl shadow-castl-blue/40 flex items-center justify-center gap-3 active:scale-95 transition-all border-none"
          >
            {loading ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : (
              saveSuccess ? <Check size={20} className="text-white" /> : "Save Changes"
            )}
          </button>
       </div>
    </div>
  );

  const renderPrivacySettings = () => (
    <div className="px-6 space-y-4 pt-4">
      {renderToggle(
        "Private Account", 
        "Only approved followers can see your truth broadcasts.", 
        profile?.preferences?.privacy?.isPrivate || false,
        (val) => updatePreference('privacy', 'isPrivate', val),
        Lock
      )}
      {renderToggle(
        "Activity Visibility", 
        "Show your nearby presence to other citizens.", 
        profile?.preferences?.privacy?.showActivity || false,
        (val) => updatePreference('privacy', 'showActivity', val),
        Eye
      )}
      
      <div className="space-y-3 pt-6">
        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20 ml-4">Safety Filters</p>
        {renderSectionItem(MessageSquare, "Comments", () => {}, "text-white/40", profile?.preferences?.privacy?.whoCanComment || "Anyone")}
        {renderSectionItem(Slash, "Blocked Users", () => {}, "text-white/40", "0 accounts")}
        {renderSectionItem(Shield, "Hidden Words", () => {}, "text-white/40")}
      </div>
    </div>
  );

  const renderNotificationSettings = () => (
    <div className="px-6 space-y-4 pt-4">
      {renderToggle(
        "Push Notifications", 
        "Allow CastL to reach you via system alerts.", 
        profile?.preferences?.notifications?.pushEnabled || false,
        (val) => updatePreference('notifications', 'pushEnabled', val),
        Smartphone
      )}
      <div className="space-y-3 pt-6">
        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20 ml-4">Broadcast Alerts</p>
        {renderToggle("Likes", "When someone appreciates your truth.", profile?.preferences?.notifications?.likes || false, (val) => updatePreference('notifications', 'likes', val), Heart)}
        {renderToggle("Comments", "Real-time discussions on your posts.", profile?.preferences?.notifications?.comments || false, (val) => updatePreference('notifications', 'comments', val), MessageSquare)}
        {renderToggle("Nearby Alerts", "Breaking news within your set radius.", profile?.preferences?.notifications?.nearbyAlerts || false, (val) => updatePreference('notifications', 'nearbyAlerts', val), MapPin)}
        {renderToggle("New Followers", "When a citizen starts following your journey.", profile?.preferences?.notifications?.followers || false, (val) => updatePreference('notifications', 'followers', val), Users)}
      </div>
    </div>
  );

  const renderAppearanceSettings = () => (
    <div className="px-6 space-y-6 pt-4">
      <div className="space-y-3">
         <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20 ml-4">Theme Mode</p>
         <div className="grid grid-cols-3 gap-3">
            {[
              { id: 'dark', icon: Moon, label: 'Dark' },
              { id: 'light', icon: Sun, label: 'Light' },
              { id: 'system', icon: Monitor, label: 'System' }
            ].map(t => (
               <button 
                 key={t.id}
                 onClick={() => updatePreference('appearance', 'theme', t.id)}
                 className={cn(
                   "flex flex-col items-center gap-3 p-6 bg-white/5 rounded-[2rem] border transition-all",
                   profile?.preferences?.appearance?.theme === t.id ? "border-castl-blue bg-castl-blue/5" : "border-white/5"
                 )}
               >
                 <t.icon size={20} className={profile?.preferences?.appearance?.theme === t.id ? "text-castl-blue" : "text-white/40"} />
                 <span className={cn("text-[10px] font-black uppercase tracking-widest", profile?.preferences?.appearance?.theme === t.id ? "text-white" : "text-white/30")}>
                    {t.label}
                 </span>
               </button>
            ))}
         </div>
      </div>

      <div className="space-y-3">
         <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20 ml-4">Accent Color</p>
         <div className="flex gap-4 p-6 bg-white/5 rounded-[2rem] border border-white/5 items-center justify-between">
            {['#2563eb', '#10b981', '#f43f5e', '#f59e0b', '#8b5cf6'].map(c => (
               <button 
                 key={c}
                 onClick={() => updatePreference('appearance', 'accentColor', c)}
                 className={cn(
                   "w-8 h-8 rounded-full border-4 transition-all shadow-lg",
                   profile?.preferences?.appearance?.accentColor === c ? "border-white scale-110" : "border-transparent"
                 )}
                 style={{ backgroundColor: c }}
               />
            ))}
         </div>
      </div>

      {renderToggle(
        "Reduced Motion", 
        "Smooth transitions or sharp UI response.", 
        !(profile?.preferences?.appearance?.animationsEnabled ?? true),
        (val) => updatePreference('appearance', 'animationsEnabled', !val),
        Zap
      )}
    </div>
  );

  const renderFeedSettings = () => (
    <div className="px-6 space-y-6 pt-4">
      <div className="space-y-4">
         <div className="flex justify-between items-center ml-4">
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20">Nearby Feed Radius</p>
            <span className="text-sm font-black text-castl-blue italic">{profile?.preferences?.feed?.nearbyRadius || 10} KM</span>
         </div>
         <div className="p-8 bg-white/5 rounded-[2rem] border border-white/5 space-y-6">
            <input 
              type="range"
              min="1"
              max="100"
              value={profile?.preferences?.feed?.nearbyRadius || 10}
              onChange={(e) => updatePreference('feed', 'nearbyRadius', parseInt(e.target.value))}
              className="w-full accent-castl-blue"
            />
            <div className="flex justify-between text-[8px] font-black text-white/10 uppercase tracking-widest">
               <span>1 KM (Local)</span>
               <span>100 KM (Regional)</span>
            </div>
         </div>
      </div>

      {renderToggle("Politics Filter", "Smart hide overly political or polarising updates.", profile?.preferences?.feed?.politicsFilter || false, (val) => updatePreference('feed', 'politicsFilter', val), Type)}
      {renderToggle("Verified Reporters Only", "Only show truths verified by the People's Reporters.", profile?.preferences?.feed?.verifiedOnly || false, (val) => updatePreference('feed', 'verifiedOnly', val), ShieldCheck)}
      {renderToggle("Sensitive Content", "Blur NSFW or sensitive visual truths by default.", profile?.preferences?.feed?.nsfwFilter || false, (val) => updatePreference('feed', 'nsfwFilter', val), EyeOff)}
    </div>
  );

  const renderSecuritySettings = () => (
    <div className="px-6 space-y-4 pt-4">
      {renderSectionItem(Phone, "Phone Number", () => {}, "text-white/40", profile?.phoneNumber || "Add Phone")}
      {renderSectionItem(Lock, "Two Factor Auth (2FA)", () => {}, "text-white/40", "Disabled")}
      {renderSectionItem(Smartphone, "Active Sessions", () => {}, "text-white/40", "1 Device")}
      {renderSectionItem(HardDrive, "Download My Data", () => {}, "text-white/40")}
      <button className="w-full p-6 text-red-500 font-black uppercase tracking-widest text-[10px] bg-red-500/5 rounded-3xl border border-red-500/10 mt-12">
        Permanently Deactivate Account
      </button>
    </div>
  );

  const renderSafetySettings = () => (
    <div className="px-6 space-y-6 pb-32 pt-4">
      <div className="bg-red-500/10 border border-red-500/20 p-8 rounded-[3rem] space-y-4">
         <div className="w-16 h-16 bg-red-500 rounded-3xl flex items-center justify-center shadow-lg shadow-red-500/40">
            <AlertTriangle className="text-white" size={32} />
         </div>
         <h3 className="text-xl font-black italic uppercase italic tracking-tighter text-red-500">Emergency Protocol</h3>
         <p className="text-[10px] font-bold text-red-500/60 uppercase leading-relaxed tracking-wider">
           Configure instructions for SOS situations. When triggered, CastL will attempt to capture evidence and alert authorities.
         </p>
      </div>

      <div className="space-y-4">
         {renderToggle(
           "Emergency Alerts", 
           "Enable the ability to trigger a broadcast SOS siren.", 
           profile?.emergencySettings?.enabled || false,
           (val) => updateEmergency('enabled', val),
           AlertCircle
         )}
         {renderToggle(
           "Auto Video Capture", 
           "Instantly hidden-record video on SOS activation.", 
           profile?.emergencySettings?.autoRecordVideo || false,
           (val) => updateEmergency('autoRecordVideo', val),
           Video
         )}
         {renderToggle(
           "Auto Audio Capture", 
           "Record surrounding spatial sound for evidence.", 
           profile?.emergencySettings?.autoRecordAudio || false,
           (val) => updateEmergency('autoRecordAudio', val),
           Mic
         )}
         {renderToggle(
           "Notify Nearby Users", 
           "Send instant SOS notifications to citizens within 500m.", 
           profile?.emergencySettings?.notifyNearby || false,
           (val) => updateEmergency('notifyNearby', val),
           Users
         )}
         {renderToggle(
           "Notify Official Channels", 
           "Signal verified police/trust-verified reporters.", 
           profile?.emergencySettings?.notifyAuthorities || false,
           (val) => updateEmergency('notifyAuthorities', val),
           ShieldCheck
         )}
      </div>

      <div className="space-y-3">
         <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20 ml-4">Emergency Contacts</p>
         <div className="space-y-2">
            {profile?.emergencySettings?.emergencyContacts?.map((c, i) => (
               <div key={i} className="p-5 bg-white/5 rounded-3xl border border-white/5 flex items-center justify-between">
                  <span className="text-xs font-bold text-white/60">{c}</span>
                  <button className="text-red-500"><XCircle size={16} /></button>
               </div>
            ))}
            <button className="w-full p-6 bg-white/5 border-2 border-dashed border-white/10 rounded-3xl text-white/20 text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2">
               <UserPlus size={16} /> Add Trusted Contact
            </button>
         </div>
      </div>
    </div>
  );

  const renderAboutSettings = () => (
    <div className="px-6 space-y-4 pt-4 pb-32">
       <div className="flex flex-col items-center py-12 space-y-4">
          <div className="w-24 h-24 bg-castl-blue rounded-[2.5rem] flex items-center justify-center shadow-2xl shadow-castl-blue/40 relative overflow-hidden">
             <Waves className="text-white" size={48} />
             <div className="absolute inset-0 bg-white/10 opacity-20" />
          </div>
          <div className="text-center space-y-1">
             <h4 className="text-2xl font-black tracking-tighter italic uppercase">CASTL <span className="text-castl-blue not-italic font-sans">LABS</span></h4>
             <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20">Version 1.0.4 Pre-Alpha</p>
          </div>
       </div>

       {renderSectionItem(Info, "Release Notes", () => {})}
       {renderSectionItem(Globe, "Official Website", () => {})}
       {renderSectionItem(ShieldCheck, "Terms of Service", () => {})}
       {renderSectionItem(Eye, "Privacy Policy", () => {})}
       {renderSectionItem(Share2, "Share CastL", () => {})}
       
       <div className="pt-12 text-center opacity-10 font-black italic uppercase tracking-tighter text-4xl pointer-events-none">
          STAY TRUTHFUL.
       </div>
    </div>
  );

  useEffect(() => {
    if (profile && !hasInteracted.username) {
      setUsername(profile.username || '');
      setUsernameAvailability('available');
    }
  }, [profile?.username]);

  return (
    <div className="flex flex-col h-full bg-castl-black overflow-y-auto no-scrollbar font-sans text-white">
      {activeSection === 'main' && renderHeader("Settings")}
      {activeSection === 'account' && renderHeader("Edit Profile", 'main')}
      {activeSection === 'privacy' && renderHeader("Privacy Control", 'main')}
      {activeSection === 'notifications' && renderHeader("Notifications", 'main')}
      {activeSection === 'appearance' && renderHeader("Appearance", 'main')}
      {activeSection === 'feed' && renderHeader("Feed Filters", 'main')}
      {activeSection === 'security' && renderHeader("Security", 'main')}
      {activeSection === 'safety' && renderHeader("Safety Protocol", 'main')}
      {activeSection === 'about' && renderHeader("About CastL", 'main')}

      <motion.div
        key={activeSection}
        initial={{ opacity: 0, scale: 0.98, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="flex-1"
      >
        {activeSection === 'main' && renderMainSettings()}
        {activeSection === 'account' && renderAccountSettings()}
        {activeSection === 'privacy' && renderPrivacySettings()}
        {activeSection === 'notifications' && renderNotificationSettings()}
        {activeSection === 'appearance' && renderAppearanceSettings()}
        {activeSection === 'feed' && renderFeedSettings()}
        {activeSection === 'security' && renderSecuritySettings()}
        {activeSection === 'safety' && renderSafetySettings()}
        {activeSection === 'about' && renderAboutSettings()}
      </motion.div>
    </div>
  );
}

const ChevronRight = ({ size, className }: { size?: number, className?: string }) => (
  <svg width={size || 24} height={size || 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="m9 18 6-6-6-6"/>
  </svg>
);
