import React, { useState, useRef, useEffect } from 'react';
import { UserProfile } from '../types';
import { db, storage, auth } from '../firebase';
import { collection, serverTimestamp, doc, setDoc, updateDoc, query, where, getDocs, limit, orderBy } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { X, Camera, Send, BarChart3, Image as ImageIcon, Video, Type, CheckCircle2, 
  ChevronRight, Waves, Star, TrendingUp, ChevronDown, ChevronLeft, Check, 
  Loader2, User, Settings, Paperclip, Mic, FileText, MapPin, PlayCircle, MoreHorizontal,
  Clock, AlertCircle, FileCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { handleFirestoreError, cn } from '../lib/utils';
import { OperationType, ReporterApplication } from '../types';
import { useLocation } from '../contexts/LocationContext';
import { pendingMedia } from '../lib/pending-media';

interface PostScreenProps {
  profile: UserProfile | null;
  onBack: () => void;
  setIsUploading: (val: boolean) => void;
}

export default function PostScreen({ profile, onBack, setIsUploading }: PostScreenProps) {
  const { city: userCity } = useLocation();
  const creatorMode = localStorage.getItem('castl_creator_mode') || 'text';
  
  const REPORTER_QUESTIONS = [
    "Why do you want to become a reporter?",
    "What topics interest you most?",
    "What are your hobbies?",
    "How do you react during conflicts?",
    "What kind of news do you think harms society?",
    "What change do you want to bring through CastL?",
    "Have you ever exposed misinformation?",
    "What does truth mean to you?",
    "How would you handle a source that asks for anonymity?",
    "What is the most important story in your city right now?"
  ];

  const storedRole = localStorage.getItem('castl_user_type');
  const isReporter = profile?.userType === 'reporter' || profile?.role === 'reporter' || storedRole === 'reporter';
  
  const [isReporterFlow, setIsReporterFlow] = useState(false); // Default to false so readers can post
  const [reporterStep, setReporterStep] = useState(0); 
  const [reportReason, setReportReason] = useState('');
  const [benefitsExpanded, setBenefitsExpanded] = useState(false);
  
  const [identityOption, setIdentityOption] = useState<'existing' | 'new'>('existing');
  const [newUsername, setNewUsername] = useState(profile?.displayName || '');
  const [newEmail, setNewEmail] = useState(profile?.email || '');
  const [newMobile, setNewMobile] = useState(profile?.phoneNumber || '');

  const [applicationQIndex, setApplicationQIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>(new Array(REPORTER_QUESTIONS.length).fill(''));
  const [pendingApplication, setPendingApplication] = useState<ReporterApplication | null>(null);
  const [isCheckingApplication, setIsCheckingApplication] = useState(false);

  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadState, setUploadState] = useState<'idle' | 'uploading' | 'compressing' | 'publishing' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const [postType, setPostType] = useState<'text' | 'article' | 'image' | 'video' | 'shorts'>('text');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);
  const [showMediaDisabledModal, setShowMediaDisabledModal] = useState(false);
  const [tags, setTags] = useState('');
  const [otpVisible, setOtpVisible] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // If opened from Post Media flow, load files from pendingMedia
    if (creatorMode === 'media' && pendingMedia.files.length > 0) {
      // INTERCEPT for MVP: Show modal instead of processing files
      setShowMediaDisabledModal(true);
      pendingMedia.files = []; // Clear them
      return;
    }
  }, [creatorMode]);

  useEffect(() => {
    if (creatorMode === 'media') {
      if (postType === 'text') setPostType('image');
    } else {
      setPostType('text');
    }
  }, [creatorMode, postType]);

  const handleSubmitApplication = async () => {
    const uid = profile?.uid || auth.currentUser?.uid;
    if (!uid) return;
    setLoading(true);
    try {
      const submittedAt = new Date();
      const expiresAt = new Date(submittedAt.getTime() + 7 * 24 * 60 * 60 * 1000);
      const token = Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);
      
      const appRef = doc(db, 'reporterApplications', uid);
      const applicationData: any = {
        id: appRef.id,
        uid,
        username: identityOption === 'new' ? newUsername : (profile?.username || 'user'),
        email: identityOption === 'new' ? newEmail : (profile?.email || ''),
        answers,
        submittedAt: serverTimestamp(),
        expiresAt: expiresAt,
        status: 'pending',
        token,
        remainingDays: 7
      };

      await setDoc(appRef, applicationData);
      
      await updateDoc(doc(db, 'users', uid), {
        verificationStatus: 'pending',
        updatedAt: serverTimestamp()
      });

      // Simulation of email
      console.log(`[SIMULATION] Admin Email Sent to nishantnirala2010@gmail.com`);
      console.log(`[SIMULATION] Approve: ${window.location.origin}/api/reporter/review?token=${token}&appId=${appRef.id}&action=approve`);
      console.log(`[SIMULATION] Deny: ${window.location.origin}/api/reporter/review?token=${token}&appId=${appRef.id}&action=deny`);

      setPendingApplication({
        ...applicationData,
        submittedAt: new Date(),
        expiresAt: expiresAt
      });
      setReporterStep(3);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reporterApplications`);
    } finally {
      setLoading(false);
    }
  };

  const uploadTaskRef = useRef<any>(null);
  const [debugLogs, setDebugLogs] = useState<string[]>([]);
  const addDebugLog = (msg: string) => {
    console.log(`[UPLOAD_DEBUG] ${msg}`);
    setDebugLogs(prev => [...prev.slice(-15), `${new Date().toLocaleTimeString().split(' ')[0]}: ${msg}`]);
  };

  useEffect(() => {
    addDebugLog("POST_SCREEN: Mount Signal Received");
    
    if (localStorage.getItem('castl_is_uploading') === 'true') {
      addDebugLog("DETECTION: Mount occurred while castl_is_uploading was TRUE. This suggests a re-render or remount during upload.");
    }
    return () => {
      // ONLY clear the flag if we are NOT in a successful state or if it's a deliberate unmount
      // If we are actually uploading, we might want to keep the flag set in storage so App blocks navigation
      const currentlyUploading = localStorage.getItem('castl_is_uploading') === 'true';
      addDebugLog(`POST_SCREEN: Unmount Signal. Uploading State: ${currentlyUploading}`);
      
      if (!currentlyUploading) {
        setIsUploading(false);
        localStorage.removeItem('castl_is_uploading');
      }
    };
  }, []);

  const navTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isPostInitiatedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (navTimeoutRef.current) clearTimeout(navTimeoutRef.current);
    };
  }, []);

  const handlePost = async () => {
    if (isPostInitiatedRef.current) return;
    
    console.log("[BROADCAST] handlePost signal received. Loading:", loading);
    
    if (loading) {
      console.warn("[BROADCAST] Guard triggered: Already in loading state");
      return;
    }

    if (!auth.currentUser) {
      console.error("[BROADCAST] Identity failure: No authenticated user");
      addDebugLog("Critical: No authenticated user found");
      setErrorMessage("Authentication required");
      return;
    }
    
    // Lock initiating
    isPostInitiatedRef.current = true;
    
    // Immediate loading state
    setLoading(true);
    setIsUploading(true);
    localStorage.setItem('castl_is_uploading', 'true');
    setUploadState('uploading');
    setUploadProgress(0);
    setErrorMessage('');
    
    addDebugLog("Broadcast signal initialized");

    try {
      if (mediaFiles.length > 0) {
        setShowMediaDisabledModal(true);
        setLoading(false);
        setIsUploading(false);
        localStorage.removeItem('castl_is_uploading');
        isPostInitiatedRef.current = false;
        return;
      }

      const mediaUrls: string[] = [];
      const totalFiles = mediaFiles.length;

      if (totalFiles === 0 && !title && !content) {
        addDebugLog("Abort: Content payload is empty");
        throw new Error("Cannot post empty content");
      }

      addDebugLog(`IDENTITY VERIFIED: ${auth.currentUser.uid}`);
      addDebugLog(`STORAGE ROUTE: Firebase Storage`);

      // Upload files sequentially to manage progress and tasks properly
      for (let i = 0; i < totalFiles; i++) {
        const file = mediaFiles[i];
        addDebugLog(`PROCESSING ITEM ${i+1}/${totalFiles}: ${file.name}`);
        
        if (!file || !(file instanceof File)) {
           addDebugLog(`ERROR: Invalid binary source at index ${i}`);
           throw new Error("Invalid media detected");
        }

        const storageRef = ref(storage, `posts/${auth.currentUser.uid}/${Date.now()}-${file.name}`);
        const uploadTask = uploadBytesResumable(storageRef, file);
        uploadTaskRef.current = uploadTask;

        await new Promise<void>((resolve, reject) => {
          uploadTask.on('state_changed', 
            (snapshot) => {
              const fileProgress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
              const overallProgress = ((i / totalFiles) * 100) + (fileProgress / totalFiles);
              setUploadProgress(Math.round(overallProgress));
            }, 
            (error) => {
              addDebugLog(`STORAGE ERROR: ${error.message}`);
              reject(error);
            }, 
            async () => {
              const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
              mediaUrls.push(downloadURL);
              addDebugLog(`UPLOAD SUCCESS: ${file.name}`);
              resolve();
            }
          );
        });
      }

      addDebugLog("SYNCING WITH FIRESTORE: Creating document...");
      setUploadState('publishing');
      const postRef = doc(collection(db, 'posts'));
      const postId = postRef.id;

      let finalType = postType;
      if (mediaFiles.length > 0) {
        const firstFile = mediaFiles[0];
        if (firstFile.type.includes('video')) {
          finalType = creatorMode === 'media' ? 'video' : 'shorts';
        } else if (firstFile.type.includes('image')) {
          finalType = 'image';
        }
      }

      const cityName = userCity && userCity !== 'Detecting...' ? userCity.split(',')[0].trim() : 'Global';

      await setDoc(postRef, {
        postId,
        authorId: auth.currentUser.uid,
        authorName: profile?.isAnonymous ? 'Anonymous Citizen' : (profile?.displayName || 'Reporter'),
        authorHandle: profile?.isAnonymous ? 'anonymous' : (profile?.username || 'user'),
        authorNormalizedHandle: profile?.isAnonymous ? 'anonymous' : (profile?.normalizedHandle || ''),
        authorOriginalHandle: profile?.isAnonymous ? '@anonymous' : (profile?.originalHandle || ''),
        authorPhoto: profile?.isAnonymous ? '' : (profile?.photoURL || ''),
        authorType: profile?.userType || 'reader',
        authorIsAnonymous: profile?.isAnonymous || false,
        type: finalType,
        title: title || '',
        content: content || '',
        mediaUrl: mediaUrls[0] || '',
        mediaUrls: mediaUrls,
        city: cityName,
        tags: tags.split(',').map(t => t.trim().toLowerCase()).filter(t => t),
        timestamp: serverTimestamp(),
        isVerified: profile?.userType === 'reporter' && !profile?.isAnonymous,
        confirmations: profile?.userType === 'reporter' ? 1 : 0,
        disputes: 0,
        greenFlags: 0,
        redFlags: 0,
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        savesCount: 0,
        viewsCount: 0,
        verificationScore: profile?.userType === 'reporter' ? 85 : 0,
      });

      addDebugLog("BROADCAST COMPLETE: Signal is live.");
      setUploadProgress(100);
      setUploadState('success');
      
      localStorage.removeItem('castl_is_uploading');
      
      console.log("[BROADCAST] Navigation sequence initiating in 2s...");
      navTimeoutRef.current = setTimeout(() => {
        console.log("[BROADCAST] Triggering onBack() transition");
        onBack();
      }, 2000);
      
      isPostInitiatedRef.current = false;
      
    } catch (err: any) {
      addDebugLog(`TERMINAL FAILURE: ${err.message}`);
      console.error("[BROADCAST ERROR]", err);
      
      setUploadState('error');
      setErrorMessage(err.message || 'Broadcast failed. Please try again.');
      setIsUploading(false);
      localStorage.removeItem('castl_is_uploading');
      isPostInitiatedRef.current = false;
      
      handleFirestoreError(err, OperationType.CREATE, 'posts');
    } finally {
      setLoading(false);
      uploadTaskRef.current = null;
    }
  };

  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const cancelUpload = () => {
    if (uploadTaskRef.current) {
      setShowCancelConfirm(true);
    } else {
      setUploadState('idle');
      setLoading(false);
      setIsUploading(false);
      localStorage.removeItem('castl_is_uploading');
    }
  };

  const confirmCancel = () => {
    if (uploadTaskRef.current) {
      uploadTaskRef.current.cancel();
    }
    setUploadState('idle');
    setLoading(false);
    setShowCancelConfirm(false);
    setIsUploading(false);
    localStorage.removeItem('castl_is_uploading');
    addDebugLog("Broadcast termination confirmed by operator");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setShowMediaDisabledModal(true);
      setShowAttachmentMenu(false);
      // Reset input visibility reset
      if (e.target) e.target.value = '';
    }
  };

  const removeMedia = (index: number) => {
    setMediaFiles(prev => prev.filter((_, i) => i !== index));
    setPreviewUrls(prev => prev.filter((_, i) => i !== index));
  };

  const nextStep = () => {
    if (reporterStep === 1) {
      if (applicationQIndex < REPORTER_QUESTIONS.length - 1) {
        setApplicationQIndex(prev => prev + 1);
      } else {
        setReporterStep(2);
      }
    } else {
      setReporterStep(prev => prev + 1);
    }
  };

  const prevStep = () => {
    if (reporterStep === 1) {
      if (applicationQIndex > 0) {
        setApplicationQIndex(prev => prev - 1);
      } else {
        setReporterStep(0);
      }
    } else {
      setReporterStep(prev => prev - 1);
    }
  };

  // Auto-close removed as requested - user must click Continue
  React.useEffect(() => {
    if (reporterStep === 4) {
      // Refresh local storage just in case
      localStorage.setItem('castl_user_type', 'reporter');
    }
  }, [reporterStep]);

  // Sync isReporterFlow if profile changes while component is mounted
  // BUT don't auto-close if we are in the success step (step 4)
  React.useEffect(() => {
    if (isReporter && isReporterFlow && reporterStep !== 4) {
      setIsReporterFlow(false);
    }
  }, [isReporter, isReporterFlow, reporterStep]);

  // If user is already a reporter, ensure we are not in the onboarding flow
  React.useEffect(() => {
    if (isReporter) {
      setIsReporterFlow(false);
      localStorage.setItem('castl_user_type', 'reporter');
    }
  }, [isReporter]);

  React.useEffect(() => {
    const checkPendingApplication = async () => {
      const uid = profile?.uid || auth.currentUser?.uid;
      if (!uid) return;
      setIsCheckingApplication(true);
      try {
        const q = query(
          collection(db, 'reporterApplications'), 
          where('uid', '==', uid),
          orderBy('submittedAt', 'desc'),
          limit(1)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          const data = snap.docs[0].data() as ReporterApplication;
          if (data.status === 'pending') {
            setPendingApplication(data);
          }
        }
      } catch (err) {
        console.error("Error checking reporter application:", err);
      } finally {
        setIsCheckingApplication(false);
      }
    };

    if (isReporterFlow) {
      checkPendingApplication();
    }
  }, [isReporterFlow, profile?.uid]);

  if (isReporterFlow) {
    if (isCheckingApplication) {
      return (
        <div className="flex flex-col h-full bg-castl-black items-center justify-center">
          <Loader2 className="text-castl-blue animate-spin mb-4" size={48} />
          <p className="text-white/40 font-bold uppercase tracking-widest text-xs">Checking system access...</p>
        </div>
      );
    }

    if (pendingApplication) {
      const submittedDate = pendingApplication.submittedAt instanceof Date 
        ? pendingApplication.submittedAt 
        : (pendingApplication.submittedAt?.toDate ? pendingApplication.submittedAt.toDate() : new Date());
      
      const diffMs = (pendingApplication.expiresAt instanceof Date ? pendingApplication.expiresAt : new Date()).getTime() - new Date().getTime();
      const remainingDays = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));

      return (
        <div className="flex flex-col h-full bg-castl-black p-8 font-sans">
          <div className="flex items-center justify-between mb-12">
            <div className="w-16 h-16 bg-white/5 border border-white/10 rounded-[2rem] flex items-center justify-center">
              <Clock className="text-castl-blue" size={32} />
            </div>
            <button onClick={onBack} className="p-3 bg-white/5 rounded-2xl text-white/40"><X size={20} /></button>
          </div>

          <div className="flex-1 flex flex-col justify-center space-y-12">
            <div className="space-y-4">
              <h2 className="text-4xl font-black tracking-tighter leading-tight italic uppercase">
                APPLICATION <span className="text-castl-blue not-italic font-sans">UNDER REVIEW.</span>
              </h2>
              <p className="text-white/60 text-lg leading-snug font-medium">
                Your application has been submitted and is currently being audited by our trust team.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white/5 p-6 rounded-[2rem] border border-white/5">
                <p className="text-[10px] font-black text-white/20 uppercase tracking-widest mb-1">Submitted On</p>
                <p className="text-lg font-black text-white">{submittedDate.toLocaleDateString()}</p>
              </div>
              <div className="bg-white/5 p-6 rounded-[2rem] border border-white/5">
                <p className="text-[10px] font-black text-white/20 uppercase tracking-widest mb-1">Est. Remaining</p>
                <p className="text-lg font-black text-castl-accent">{remainingDays} Days</p>
              </div>
            </div>

            <div className="bg-white/5 p-8 rounded-[2.5rem] border border-white/5 flex items-center gap-6">
              <div className="w-12 h-12 bg-castl-accent/10 rounded-2xl flex items-center justify-center">
                <AlertCircle size={24} className="text-castl-accent" />
              </div>
              <p className="text-xs text-white/40 font-medium">Estimated review time: within 7 days. You will receive an update in the app once finalized.</p>
            </div>
          </div>

          <button 
            onClick={onBack}
            className="w-full bg-white text-black font-black py-5 rounded-[2rem] uppercase tracking-widest text-xs"
          >
            Back to Feed
          </button>
        </div>
      );
    }

    return (
      <div className="flex flex-col h-full bg-castl-black overflow-hidden font-sans">
        <AnimatePresence mode="wait">
          {reporterStep === 0 && (
            <motion.div 
              key="intro"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex-1 overflow-y-auto no-scrollbar p-8 flex flex-col"
            >
              <div className="flex items-center justify-between mb-12">
                <div className="w-16 h-16 bg-castl-blue/10 border border-castl-blue/20 rounded-[2rem] flex items-center justify-center shadow-lg shadow-castl-blue/5">
                  <Waves className="text-castl-blue" size={32} />
                </div>
                <button onClick={onBack} className="p-3 bg-white/5 rounded-2xl text-white/40"><X size={20} /></button>
              </div>

              <div className="flex-1 flex flex-col justify-center space-y-6">
                <div className="space-y-4">
                  <h2 className="text-5xl font-black tracking-tighter leading-none italic uppercase">
                    BECOME A <br/>
                    <span className="text-castl-blue not-italic font-sans">PEOPLE'S REPORTER.</span>
                  </h2>
                  <p className="text-white/40 text-lg leading-snug font-medium max-w-[280px]">
                    The backbone of hyper-local truth. Join the elite network of verified observers.
                  </p>
                </div>

                <div className="space-y-4 pt-8">
                  <button 
                    onClick={nextStep}
                    className="w-full bg-castl-blue text-white font-black py-6 rounded-[2rem] flex items-center justify-center gap-3 active:scale-95 transition-all shadow-2xl shadow-castl-blue/20 uppercase tracking-widest text-sm"
                  >
                    Start Application
                    <ChevronRight size={18} />
                  </button>
                  <button 
                    onClick={onBack}
                    className="w-full bg-white/5 text-white/40 font-bold py-6 rounded-[2rem] flex items-center justify-center gap-3 active:scale-95 transition-all text-xs uppercase tracking-widest"
                  >
                    Maybe Later
                  </button>
                </div>
              </div>

              <div className="mt-auto pt-8 border-t border-white/5">
                <p className="text-[10px] font-black text-white/20 uppercase tracking-[0.3em] text-center">CastL Editorial Trust System v2.0</p>
              </div>
            </motion.div>
          )}

          {reporterStep === 1 && (
            <motion.div 
              key={`q-${applicationQIndex}`}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="flex-1 flex flex-col p-8"
            >
              <div className="flex items-center justify-between mb-12">
                <button onClick={prevStep} className="p-3 bg-white/5 rounded-2xl text-white/40"><ChevronLeft size={20} /></button>
                <div className="flex flex-col items-center">
                  <span className="text-[10px] font-black text-castl-blue uppercase tracking-widest">Question</span>
                  <span className="text-lg font-black text-white">{applicationQIndex + 1}/{REPORTER_QUESTIONS.length}</span>
                </div>
                <div className="w-10" />
              </div>

              <div className="flex-1 flex flex-col justify-center space-y-8">
                <h3 className="text-3xl font-black tracking-tight italic uppercase leading-tight min-h-[90px]">
                  {REPORTER_QUESTIONS[applicationQIndex]}
                </h3>

                <div className="relative">
                  <textarea 
                    autoFocus
                    placeholder="Type your answer here..."
                    className="w-full bg-white/5 border border-white/10 p-6 rounded-[2rem] min-h-[250px] text-white focus:outline-none focus:border-castl-blue/40 transition-all font-medium text-lg leading-relaxed placeholder:text-white/10 resize-none"
                    value={answers[applicationQIndex]}
                    onChange={(e) => {
                      const newAnswers = [...answers];
                      newAnswers[applicationQIndex] = e.target.value.slice(0, 1500);
                      setAnswers(newAnswers);
                    }}
                  />
                  <div className="absolute bottom-6 right-6">
                    <span className={cn(
                      "text-[10px] font-black tracking-widest", 
                      answers[applicationQIndex].length > 1400 ? "text-castl-dispute" : "text-white/20"
                    )}>
                      {answers[applicationQIndex].length}/1500
                    </span>
                  </div>
                </div>
              </div>

              <button 
                disabled={answers[applicationQIndex].length < 10}
                onClick={nextStep}
                className="w-full bg-castl-blue text-white font-black py-6 rounded-[2rem] flex items-center justify-center gap-3 active:scale-95 transition-all shadow-2xl shadow-castl-blue/20 uppercase tracking-widest text-sm disabled:opacity-30 mt-8"
              >
                {applicationQIndex === REPORTER_QUESTIONS.length - 1 ? 'Go to Terms' : 'Next Question'}
                <ChevronRight size={18} />
              </button>
            </motion.div>
          )}

          {reporterStep === 2 && (
            <motion.div 
              key="identity"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="flex-1 overflow-y-auto no-scrollbar p-8"
            >
              <div className="space-y-12 pb-24">
                <button onClick={prevStep} className="p-3 bg-white/5 rounded-2xl text-white/40 mb-4 flex items-center gap-2">
                  <ChevronLeft size={20} />
                  <span className="text-[10px] font-black uppercase tracking-widest">Back</span>
                </button>
                
                <div className="space-y-4">
                  <h2 className="text-3xl font-black tracking-tighter leading-tight italic uppercase">
                    REPORTER <span className="text-castl-blue not-italic font-sans">IDENTITY.</span>
                  </h2>
                  <p className="text-white/40 text-sm font-medium">
                    Choose how you want to be represented in the community.
                  </p>
                </div>

                <div className="space-y-4">
                  <button 
                    onClick={() => {setIdentityOption('existing'); setOtpVisible(false);}}
                    className={cn(
                      "w-full text-left p-6 rounded-[2rem] border transition-all flex items-center justify-between group",
                      identityOption === 'existing' ? "bg-castl-blue border-castl-blue text-white" : "bg-white/5 border-white/5 text-white/60"
                    )}
                  >
                    <div className="flex items-center gap-4">
                      <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center", identityOption === 'existing' ? "bg-white/20" : "bg-white/5")}>
                        <User size={22} className={cn(identityOption === 'existing' ? "text-white" : "text-castl-blue")} />
                      </div>
                      <div>
                        <p className="font-black text-sm uppercase tracking-wider">Keep Current</p>
                        <p className={cn("text-[10px] font-medium", identityOption === 'existing' ? "text-white/70" : "text-white/20")}>Use your reader profile details</p>
                      </div>
                    </div>
                    {identityOption === 'existing' && <Check size={16} />}
                  </button>

                  <button 
                    onClick={() => setIdentityOption('new')}
                    className={cn(
                      "w-full text-left p-6 rounded-[2rem] border transition-all flex items-center justify-between group",
                      identityOption === 'new' ? "bg-castl-blue border-castl-blue text-white" : "bg-white/5 border-white/5 text-white/60"
                    )}
                  >
                    <div className="flex items-center gap-4">
                      <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center", identityOption === 'new' ? "bg-white/20" : "bg-white/5")}>
                        <Settings size={22} className={cn(identityOption === 'new' ? "text-white" : "text-castl-blue")} />
                      </div>
                      <div>
                        <p className="font-black text-sm uppercase tracking-wider">New Identity</p>
                        <p className={cn("text-[10px] font-medium", identityOption === 'new' ? "text-white/70" : "text-white/20")}>Update username or contact info</p>
                      </div>
                    </div>
                    {identityOption === 'new' && <Check size={16} />}
                  </button>
                </div>

                {identityOption === 'new' && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="space-y-4 pt-4 overflow-hidden"
                  >
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-white/20 ml-4">Reporter Username</label>
                      <input 
                        type="text"
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        className="w-full bg-white/5 border border-white/10 p-4 rounded-2xl focus:outline-none focus:border-castl-blue/50 text-white font-bold"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-white/20 ml-4">Contact Email</label>
                      <input 
                        type="email"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        className="w-full bg-white/5 border border-white/10 p-4 rounded-2xl focus:outline-none focus:border-castl-blue/50 text-white font-bold"
                      />
                    </div>
                  </motion.div>
                )}

                <div className="bg-white/5 border border-white/5 rounded-[2.5rem] p-8">
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-castl-blue mb-4">REPORTER PROTOCOL</h4>
                  <p className="text-[10px] text-white/40 font-medium leading-relaxed">
                    By submitting this application, you agree to the CastL Journalist Code of Ethics. Truth is paramount. Misinformation will result in permanent termination.
                  </p>
                </div>

                <button 
                  disabled={loading}
                  onClick={handleSubmitApplication}
                  className="w-full bg-castl-blue text-white font-black py-6 rounded-[2.5rem] flex items-center justify-center gap-3 active:scale-95 transition-all shadow-[0_20px_50px_rgba(37,99,235,0.4)] uppercase tracking-widest text-sm relative z-50 hover:shadow-castl-blue/60"
                >
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <Loader2 className="animate-spin" size={20} />
                      <span>Sending Application...</span>
                    </div>
                  ) : (
                    <>
                      <span>Submit Application</span>
                      <FileCheck size={20} />
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          )}

          {reporterStep === 3 && (
            <motion.div 
               key="success"
               initial={{ scale: 0.8, opacity: 0 }}
               animate={{ scale: 1, opacity: 1 }}
               className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-castl-black relative overflow-hidden"
            >
               <motion.div 
                 animate={{ 
                   scale: [1, 1.2, 1],
                   opacity: [0.1, 0.3, 0.1]
                 }}
                 transition={{ repeat: Infinity, duration: 4 }}
                 className="absolute inset-0 bg-castl-blue rounded-full blur-[120px] -z-10"
               />

               <div className="relative mb-12">
                  <motion.div 
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', damping: 12, stiffness: 100, delay: 0.2 }}
                    className="w-48 h-48 bg-gradient-to-br from-castl-blue via-castl-black to-castl-black rounded-[3rem] border-4 border-white/10 flex items-center justify-center relative z-10 shadow-[0_40px_100px_rgba(37,99,235,0.6)]"
                  >
                     <motion.div
                       animate={{ 
                         filter: ["drop-shadow(0 0 0px #2563eb)", "drop-shadow(0 0 20px #2563eb)", "drop-shadow(0 0 0px #2563eb)"]
                       }}
                       transition={{ repeat: Infinity, duration: 2 }}
                     >
                       <FileCheck size={90} className="text-white" />
                     </motion.div>
                     
                     <motion.div 
                       initial={{ opacity: 0, y: 20 }}
                       animate={{ opacity: 1, y: 0 }}
                       transition={{ delay: 1 }}
                       className="absolute -bottom-6 bg-castl-blue px-6 py-2 rounded-2xl border-2 border-castl-black shadow-2xl"
                     >
                        <span className="text-[10px] font-black uppercase tracking-[0.3em] text-white">SUBMITTED</span>
                     </motion.div>
                  </motion.div>
               </div>

               <div className="space-y-4">
                  <h2 className="text-4xl font-black tracking-tighter italic uppercase leading-tight">
                    YOUR APPLICATION <br/>
                    <span className="text-castl-blue not-italic font-sans text-3xl">IS UNDER REVIEW.</span>
                  </h2>
                  <p className="text-white/30 text-[10px] font-bold uppercase tracking-widest max-w-[240px] leading-relaxed mx-auto">
                    We'll notify you within 7 days. Thank you for your commitment to the truth.
                  </p>
               </div>

               <button 
                onClick={onBack}
                className="w-full max-w-[200px] bg-white text-black font-black py-4 rounded-2xl mt-12 active:scale-95 transition-all uppercase tracking-widest text-xs relative z-10"
              >
                Done
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#0a0a0a] overflow-hidden text-white font-sans">
      {/* Header */}
      <header className="px-6 py-4 flex items-center justify-between border-b border-white/5 bg-[#0a0a0a]/80 backdrop-blur-xl sticky top-0 z-[60]">
        <div className="flex items-center gap-3">
           <button onClick={onBack} className="p-2 hover:bg-white/5 rounded-full transition-colors text-white/60"><ChevronLeft size={24} /></button>
           <div className="flex flex-col">
              <h3 className="text-lg font-black italic uppercase tracking-tighter leading-none">
                {creatorMode === 'text' ? 'Write' : 'Studio'} <span className="text-castl-blue not-italic">Creator.</span>
              </h3>
           </div>
        </div>
        <button 
          type="button"
          disabled={loading || (title.length === 0 && content.length === 0 && mediaFiles.length === 0)}
          onClick={(e) => {
            console.log("[UI] Header Broadcast clicked");
            e.preventDefault();
            e.stopPropagation();
            handlePost();
          }}
          className="bg-gradient-to-r from-castl-blue to-blue-400 text-white px-6 h-10 rounded-full flex items-center justify-center gap-2 shadow-lg shadow-castl-blue/20 active:scale-95 transition-all disabled:opacity-20 font-black uppercase tracking-widest text-[10px]"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : (
            <>
              Broadcast
              <Send size={12} />
            </>
          )}
        </button>
      </header>

      {/* Editor Content */}
      <div className="flex-1 overflow-y-auto no-scrollbar pb-32">
        <div className="p-6 space-y-6">
          {/* Title - Reddit Style */}
          <input 
            type="text" 
            placeholder="Headline (Optional)" 
            className="w-full bg-transparent text-2xl font-black placeholder:text-white/10 focus:outline-none tracking-tight italic uppercase"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          {/* Tags - Minimal Badge Style */}
          <div className="flex items-center gap-2 bg-white/5 p-3 rounded-2xl border border-white/5">
            <TrendingUp size={14} className="text-white/40" />
            <input 
              type="text" 
              placeholder="tags (comma separated)..." 
              className="flex-1 bg-transparent text-xs font-bold placeholder:text-white/10 focus:outline-none text-white/60 uppercase tracking-widest"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
          </div>

          {/* Content Area */}
          <textarea 
            placeholder={creatorMode === 'text' ? "Share your truth..." : "About this post (Optional)"}
            className="w-full bg-transparent text-lg placeholder:text-white/10 focus:outline-none min-h-[150px] resize-none font-medium leading-relaxed text-white/80"
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />

          {/* Media Previews */}
          <div className="grid grid-cols-2 gap-3 pb-8">
            {previewUrls.map((url, idx) => (
              <motion.div 
                key={url}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="relative aspect-square rounded-3xl overflow-hidden bg-white/5 border border-white/10"
              >
                {mediaFiles[idx]?.type.includes('image') ? (
                  <img src={url} className="w-full h-full object-cover" alt="" />
                ) : (
                  <video src={url} className="w-full h-full object-cover" />
                )}
                <button 
                  onClick={() => removeMedia(idx)}
                  className="absolute top-2 right-2 bg-black/60 p-2 rounded-full text-white backdrop-blur-md"
                >
                  <X size={14} />
                </button>
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* Upload State Overlay */}
      <AnimatePresence>
        {uploadState !== 'idle' && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/95 backdrop-blur-md z-[100] flex flex-col items-center justify-center p-12 text-center"
          >
            {/* Control Bar */}
            <div className="absolute top-0 left-0 right-0 p-6 flex justify-between items-center bg-gradient-to-b from-black/60 to-transparent">
              <button 
                onClick={cancelUpload}
                className="p-3 bg-white/5 rounded-full text-white/40 hover:text-white transition-colors"
                disabled={uploadState === 'success'}
              >
                <ChevronLeft size={24} />
              </button>
              <div className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20">
                Network Status: {uploadState === 'uploading' ? 'Active' : 'Locked'}
              </div>
            </div>

            <div className="relative w-40 h-40 mb-8">
               <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle className="text-white/5 stroke-current" strokeWidth="6" fill="transparent" r="44" cx="50" cy="50" />
                  <motion.circle 
                    className="text-castl-blue stroke-current" 
                    strokeWidth="6" 
                    strokeLinecap="round" 
                    fill="transparent" 
                    r="44" cx="50" cy="50"
                    strokeDasharray={276.46}
                    initial={{ strokeDashoffset: 276.46 }}
                    animate={{ strokeDashoffset: 276.46 * (1 - uploadProgress / 100) }}
                    transition={{ duration: 0.3 }}
                  />
               </svg>
               <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-black">{uploadProgress}%</span>
                  <span className="text-[8px] font-black uppercase tracking-widest text-white/40">Uploaded</span>
               </div>
               
               {/* Tiny thumbnail preview in circle */}
               {previewUrls.length > 0 && (
                 <div className="absolute -bottom-2 -right-2 w-16 h-16 rounded-2xl overflow-hidden border-2 border-castl-black shadow-2xl bg-white/5">
                    {mediaFiles[0]?.type.includes('image') ? (
                      <img src={previewUrls[0]} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-castl-blue">
                        <Video size={20} className="text-white" />
                      </div>
                    )}
                 </div>
               )}
            </div>

            <div className="space-y-4">
               <h3 className="text-2xl font-black italic uppercase">
                  {uploadState === 'uploading' && 'Publishing to CastL...'}
                  {uploadState === 'publishing' && 'Mirroring data...'}
                  {uploadState === 'success' && 'Broadcast Complete!'}
                  {uploadState === 'error' && 'Signal Lost!'}
               </h3>
               <p className="text-white/40 text-sm font-medium max-w-xs mx-auto">
                  {uploadState === 'uploading' && 'Transmitting decentralized truth to the feed.'}
                  {uploadState === 'success' && 'Your update is now live for the community.'}
                  {uploadState === 'error' && errorMessage}
               </p>
            </div>

            {(uploadState === 'uploading' || uploadState === 'publishing') && (
              <button 
                onClick={cancelUpload}
                className="mt-12 px-8 py-3 bg-white/5 border border-white/10 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] hover:bg-castl-dispute/20 hover:text-castl-dispute transition-all active:scale-95"
              >
                Abort Broadcast
              </button>
            )}

            {showCancelConfirm && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-md flex items-center justify-center p-8"
              >
                <div className="w-full max-w-xs bg-[#1a1a1a] border border-white/10 rounded-[2.5rem] p-8 space-y-6 shadow-2xl">
                   <div className="space-y-2">
                      <h4 className="text-xl font-black italic uppercase tracking-tighter">Cancel Signal?</h4>
                      <p className="text-white/40 text-xs font-medium">This will terminate the current broadcast. All upload progress will be lost.</p>
                   </div>
                   <div className="flex flex-col gap-3">
                      <button 
                        onClick={confirmCancel}
                        className="w-full bg-castl-dispute text-white font-black py-4 rounded-2xl uppercase tracking-widest text-[10px]"
                      >
                        Yes, Termination Signal
                      </button>
                      <button 
                        onClick={() => setShowCancelConfirm(false)}
                        className="w-full bg-white/5 text-white/60 font-black py-4 rounded-2xl uppercase tracking-widest text-[10px]"
                      >
                        Keep Broadcasting
                      </button>
                   </div>
                </div>
              </motion.div>
            )}

            {uploadState === 'error' && (
              <button 
                onClick={() => setUploadState('idle')}
                className="mt-8 px-8 py-3 bg-white/10 rounded-2xl font-black uppercase text-xs tracking-widest"
              >
                Try Again
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toolbar - WhatsApp Style Attachments */}
      <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto p-4 bg-transparent z-[70]">
        <div className="flex items-center gap-3 bg-[#1a1a1a] p-2 rounded-[2.5rem] border border-white/10 shadow-2xl">
          <button 
            onClick={() => setShowAttachmentMenu(!showAttachmentMenu)}
            className="p-3 bg-white/5 rounded-full text-white/40 active:scale-90 transition-all hover:text-white"
          >
            <Paperclip size={20} className={cn(showAttachmentMenu && "rotate-45 text-castl-blue")} />
          </button>
          
          <div className="flex-1 px-4 py-2 text-white/20 text-sm italic font-bold">
            {mediaFiles.length > 0 ? `${mediaFiles.length} files` : 'Add hashtags or context...'}
          </div>

          <button 
            type="button"
            onClick={(e) => {
              console.log("[UI] Toolbar Broadcast clicked");
              e.preventDefault();
              e.stopPropagation();
              handlePost();
            }} 
            disabled={loading || (title.length === 0 && content.length === 0 && mediaFiles.length === 0)}
            className="flex-1 bg-gradient-to-r from-castl-blue to-blue-600 text-white py-4 rounded-full font-black uppercase tracking-[0.2em] text-[11px] flex items-center justify-center gap-3 relative overflow-hidden group shadow-[0_20px_40px_rgba(37,99,235,0.3)] active:scale-95 transition-all disabled:opacity-30"
          >
            <span className="relative z-10">{loading ? 'Broadcasting...' : 'Broadcast'}</span>
            {!loading && <Send size={16} className="relative z-10 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />}
            {loading && <Loader2 size={16} className="animate-spin relative z-10" />}
            
            <motion.div 
               initial={false}
               className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"
            />
          </button>
        </div>
      </div>

      {/* Attachment Menu Popup */}
      <AnimatePresence>
        {showAttachmentMenu && (
          <motion.div 
            initial={{ y: 20, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0, scale: 0.9 }}
            className="fixed bottom-24 left-4 right-4 max-w-sm mx-auto grid grid-cols-3 gap-3 p-4 bg-[#141414] rounded-[2.5rem] border border-white/10 shadow-2xl z-[80]"
          >
            {[
              { id: 'photos', icon: ImageIcon, label: 'Photos', color: 'bg-orange-500', accept: 'image/*' },
              { id: 'video', icon: Video, label: 'Video', color: 'bg-castl-blue', accept: 'video/*' },
              { id: 'camera', icon: Camera, label: 'Camera', color: 'bg-red-500', accept: 'image/*,video/*', capture: 'environment' },
              { id: 'audio', icon: Mic, label: 'Audio', color: 'bg-purple-500', accept: 'audio/*' },
              { id: 'files', icon: FileText, label: 'Files', color: 'bg-zinc-500', accept: '*' },
              { id: 'location', icon: MapPin, label: 'Location', color: 'bg-green-500' },
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  if (opt.id === 'location') {
                    setContent(prev => prev + "\n📍 Location: " + (userCity || 'Attached'));
                    setShowAttachmentMenu(false);
                  } else {
                    fileInputRef.current?.setAttribute('accept', opt.accept || '*');
                    if (opt.capture) fileInputRef.current?.setAttribute('capture', opt.capture);
                    else fileInputRef.current?.removeAttribute('capture');
                    fileInputRef.current?.click();
                  }
                }}
                className="flex flex-col items-center gap-2 p-3 hover:bg-white/5 rounded-3xl transition-colors"
              >
                <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg", opt.color)}>
                  <opt.icon size={22} className="text-white" />
                </div>
                <span className="text-[9px] font-black uppercase text-white/60 tracking-wider">{opt.label}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <input 
        type="file" 
        multiple 
        ref={fileInputRef} 
        className="hidden" 
        onChange={handleFileChange}
      />

      {/* Media Disabled Premium Modal */}
      <AnimatePresence>
        {showMediaDisabledModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-black/80 backdrop-blur-xl"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="w-full max-w-sm bg-[#1a1a1a] border border-white/10 rounded-[2.5rem] p-8 space-y-8 shadow-2xl relative overflow-hidden"
            >
              {/* Premium Glow Effect */}
              <div className="absolute -top-24 -left-24 w-48 h-48 bg-castl-blue/20 rounded-full blur-[80px]" />
              
              <div className="flex flex-col items-center text-center space-y-6 relative z-10">
                <div className="w-20 h-20 bg-castl-blue/10 rounded-3xl flex items-center justify-center border border-castl-blue/20">
                  <Waves className="text-castl-blue animate-pulse" size={40} />
                </div>
                
                <div className="space-y-4">
                  <h3 className="text-2xl font-black italic uppercase tracking-tighter leading-tight">
                    Sorry sir… <br/>
                    <span className="text-castl-blue not-italic font-sans">CastL abhi gareeb hai 😭</span>
                  </h3>
                  <div className="space-y-2">
                    <p className="text-white/40 text-sm font-medium leading-relaxed">
                      Iske paas abhi khud ka powerful server nahi hai. 
                    </p>
                    <p className="text-white font-bold text-xs uppercase tracking-widest bg-white/5 py-3 px-4 rounded-2xl inline-block">
                      Media uploads temporarily disabled hain
                    </p>
                    <p className="text-castl-blue text-[10px] font-black uppercase tracking-[0.2em] pt-4">
                      Text broadcasts abhi fully working hain 🚀
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 relative z-10">
                <button 
                  onClick={() => setShowMediaDisabledModal(false)}
                  className="w-full bg-castl-blue text-white font-black py-5 rounded-[1.5rem] uppercase tracking-widest text-[10px] shadow-lg shadow-castl-blue/20 active:scale-95 transition-all"
                >
                  OK, Samjh Gaya
                </button>
                <button 
                  onClick={() => {
                    setShowMediaDisabledModal(false);
                    setPostType('text');
                    localStorage.setItem('castl_creator_mode', 'text');
                  }}
                  className="w-full bg-white/5 text-white/60 font-black py-5 rounded-[1.5rem] uppercase tracking-widest text-[10px] hover:bg-white/10 transition-all"
                >
                  Continue with Text Only
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
