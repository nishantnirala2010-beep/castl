import React, { useState } from 'react';
import { auth, db } from '../firebase';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword,
  sendEmailVerification,
  reload,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, query, where, getDocs, collection, deleteDoc, writeBatch, limit } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { normalizeHandle, cn } from '../lib/utils';
import { 
  X, ChevronRight, Camera, MapPin, Bell, ImageIcon, CheckCircle2, 
  AlertCircle, Lock, User, Calendar, AtSign, Eye, EyeOff, Smartphone, Mail, Waves, ShieldCheck,
  RefreshCw,
  LogOut
} from 'lucide-react';
import { TOPICS } from '../constants';

import { User as FirebaseUser } from 'firebase/auth';

import { differenceInYears, isAfter, parseISO } from 'date-fns';

type AuthStep = 
  | 'welcome' 
  | 'signup_selection' 
  | 'email_signup' 
  | 'phone_signup'
  | 'otp'
  | 'verification_pending'
  | 'identity'
  | 'credentials'
  | 'interests'
  | 'pfp'
  | 'login_main'
  | 'login_pass'
  | 'forgot_step1'
  | 'forgot_otp'
  | 'forgot_reset';

export default function AuthScreen({ currentUser, profile }: { currentUser?: FirebaseUser | null, profile?: any }) {
  const [step, setStep] = useState<AuthStep>('welcome');
  console.log("[AUTH] RENDER - Step:", step);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    console.log(`[AUTH] Screen Mounted: ${step}`);
    return () => console.log(`[AUTH] Screen Unmounted: ${step}`);
  }, [step]);

  React.useEffect(() => {
    if (currentUser && step === 'welcome') {
      // If user is authenticated via phone or social, or email is verified
      const isVerified = currentUser.emailVerified || (currentUser.phoneNumber && !currentUser.email);
      
      if (currentUser.email && !currentUser.emailVerified && !currentUser.phoneNumber) {
        console.log("[AUTH] Initial state: Email unverified. Going to verification screen.");
        handleStepChange('verification_pending');
      } else if (currentUser && !profile) {
        // If we have a verified user but no profile, they are in onboarding
        console.log("[AUTH] Initial state: Authenticated but no profile. Going to identity.");
        const fName = currentUser.displayName?.split(' ')[0] || '';
        const lName = currentUser.displayName?.split(' ').slice(1).join(' ') || '';
        setFirstName(fName);
        setLastName(lName);
        setContact(currentUser.email || currentUser.phoneNumber || '');
        
        // Auto-generate username suggestion
        if (fName && !username) {
          const suggestion = (fName + lName).toLowerCase().replace(/[^a-z0-9]/g, '') + Math.floor(Math.random() * 999);
          setUsername(suggestion);
          checkUsername(suggestion);
        }
        
        handleStepChange('identity');
      }
    } else if (!currentUser && !['welcome', 'signup_selection', 'email_signup', 'phone_signup', 'otp', 'login_main', 'login_pass', 'forgot_step1', 'forgot_otp', 'forgot_reset'].includes(step)) {
      // Reset to welcome if user is signed out and we are deep in onboarding or verification
      console.log("[AUTH] No user detected in deep step. Resetting to welcome.");
      setStep('welcome');
    }
  }, [currentUser, profile, step]);
  const [contact, setContact] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [username, setUsername] = useState('');
  const [usernameAvailability, setUsernameAvailability] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('India');
  const [pfp, setPfp] = useState<string | null>(null);
  const [dobError, setDobError] = useState<string | null>(null);
  const dobInputRef = React.useRef<HTMLInputElement>(null);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [resendTimer, setResendTimer] = useState(0);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [recaptchaVerifier, setRecaptchaVerifier] = useState<RecaptchaVerifier | null>(null);

  const otpInputRef = React.useRef<HTMLInputElement>(null);
  const emailInputRef = React.useRef<HTMLInputElement>(null);
  const loginInputRef = React.useRef<HTMLInputElement>(null);
  const passwordInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (step === 'otp') otpInputRef.current?.focus();
    if (step === 'email_signup' || step === 'phone_signup') emailInputRef.current?.focus();
    if (step === 'login_main') loginInputRef.current?.focus();
    if (step === 'login_pass') passwordInputRef.current?.focus();
  }, [step]);

  React.useEffect(() => {
    let interval: NodeJS.Timeout;
    if (resendTimer > 0) {
      interval = setInterval(() => setResendTimer(prev => prev - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const passReqs = {
    length: password.length >= 13,
    upper: /[A-Z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[!@#$%^&*(),.?":{}|<>]/.test(password)
  };
  const isPassValid = Object.values(passReqs).every(Boolean);

  const handleStepChange = (next: AuthStep) => {
    console.log(`[AUTH] Transitioning from ${step} to ${next}`);
    setError(null);
    setStep(next);
  };

  const setupRecaptcha = () => {
    if ((window as any).recaptchaVerifier) return (window as any).recaptchaVerifier;
    
    console.log("[AUTH] Initializing Recaptcha...");
    const verifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
      'size': 'invisible',
      'callback': () => {
        console.log("[AUTH] Recaptcha resolved");
      },
      'expired-callback': () => {
        console.log("[AUTH] Recaptcha expired");
        setError("Recaptcha expired. Please try again.");
      }
    });
    (window as any).recaptchaVerifier = verifier;
    setRecaptchaVerifier(verifier);
    return verifier;
  };

  const handleSendOtp = async () => {
    setLoading(true);
    setError(null);
    try {
      let phoneNumber = contact.trim();
      if (phoneNumber.length === 10 && !phoneNumber.startsWith('+')) {
        phoneNumber = '+91' + phoneNumber;
      }
      if (!phoneNumber.startsWith('+')) {
        throw new Error("Phone number must start with + (e.g. +91XXXXXXXXXX)");
      }
      
      const verifier = setupRecaptcha();
      console.log("[AUTH] Sending OTP to:", phoneNumber);
      const result = await signInWithPhoneNumber(auth, phoneNumber, verifier);
      setConfirmationResult(result);
      console.log("[AUTH] OTP sent successfully");
      setResendTimer(60);
      handleStepChange('otp');
    } catch (err: any) {
      console.error("[AUTH] OTP send failed:", err);
      
      // Friendly error handling for regions/restrictions
      if (err.code === 'auth/invalid-phone-number') {
        setError("Invalid phone number. Use E.164 format (e.g. +91XXXXXXXXXX)");
      } else if (err.code === 'auth/too-many-requests') {
        setError("Too many attempts. Please try again later.");
      } else if (err.code === 'auth/captcha-check-failed') {
        setError("Security check failed. Please refresh and try again.");
      } else if (err.code === 'auth/operation-not-allowed' || err.code === 'auth/billing-not-enabled' || err.message?.toLowerCase().includes('billing') || err.message?.toLowerCase().includes('region')) {
        setError("Phone verification is temporarily unavailable. Please use Email login.");
      } else {
        setError(err.message || "Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (code: string) => {
    if (!confirmationResult) {
      setError("Session expired. Please try again.");
      handleStepChange('phone_signup');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      console.log("[AUTH] Verifying OTP...");
      const result = await confirmationResult.confirm(code);
      console.log("[AUTH] Phone verification success:", result.user.uid);
      
      // Check if user exists
      const userDoc = await getDoc(doc(db, 'users', result.user.uid));
      if (userDoc.exists()) {
        console.log("[AUTH] Existing user logged in via phone");
        // App.tsx handles the rest
      } else {
        console.log("[AUTH] New user verified phone, continuing onboarding");
        handleStepChange('identity');
      }
    } catch (err: any) {
      console.error("[AUTH] OTP verification failed:", err);
      setError("Invalid OTP code. Please check and try again.");
      setOtp('');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      
      // Check if user exists in Firestore
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists()) {
        // Existing user: Go to password verification (as requested, no auto-login)
        setContact(user.email || user.uid);
        handleStepChange('login_pass');
      } else {
        // New user: Continue onboarding flow
        setFirstName(user.displayName?.split(' ')[0] || '');
        setLastName(user.displayName?.split(' ').slice(1).join(' ') || '');
        setContact(user.email || '');
        handleStepChange('identity');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const renderWelcome = () => (
    <div className="flex flex-col h-full justify-between p-8 pt-20 bg-castl-black relative overflow-hidden pointer-events-auto">
      <div className="space-y-6 relative z-10">
        <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="w-20 h-20 bg-castl-blue rounded-[2.5rem] flex items-center justify-center shadow-2xl shadow-castl-blue/40">
          <Waves className="text-white" size={40} strokeWidth={2.5} />
        </motion.div>
        <h1 className="text-6xl font-black tracking-tighter leading-none italic">
          CAST<span className="text-castl-blue">L</span>
        </h1>
        <p className="text-xl text-white/50 font-medium leading-tight">
          Indian GenZ's <br />Trusted Social Platform.
        </p>
      </div>

      <div className="space-y-4 relative z-10">
        <div className="flex flex-col gap-3">
          <button 
            onClick={() => {
              console.log("[AUTH] Login clicked");
              handleStepChange('login_main');
            }} 
            className="w-full bg-white text-black font-black py-5 rounded-2xl active:scale-[0.98] transition-all text-sm tracking-wide shadow-xl relative z-20 cursor-pointer"
          >
            LOGIN
          </button>
          <motion.button 
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              console.log("[AUTH] CREATE_ACCOUNT_CLICKED");
              handleStepChange('signup_selection');
            }} 
            className="w-full bg-castl-blue text-white font-black py-5 rounded-2xl transition-all text-sm tracking-wide shadow-2xl relative z-50 cursor-pointer pointer-events-auto"
          >
            CREATE NEW ACCOUNT
          </motion.button>
        </div>
        
        <div className="flex items-center gap-4 py-2">
          <div className="h-[1px] flex-1 bg-white/10" />
          <span className="text-[10px] text-white/20 font-bold uppercase tracking-[0.2em]">OR SIGN IN WITH</span>
          <div className="h-[1px] flex-1 bg-white/10" />
        </div>

        <div className="pb-4">
          <button 
            onClick={() => {
              console.log("[AUTH] Google login clicked");
              handleGoogleLogin();
            }} 
            disabled={loading}
            className="w-full bg-white/5 border border-white/10 py-5 rounded-2xl flex items-center justify-center gap-3 text-sm font-black hover:bg-white/10 transition-all text-white shadow-xl relative z-20 cursor-pointer"
          >
            <AtSign size={18} className="text-castl-blue" /> CONTINUE WITH GOOGLE
          </button>
        </div>
      </div>
    </div>
  );

  const renderSignupSelection = () => (
    <div className="flex flex-col h-full p-8 space-y-12 bg-castl-black pointer-events-auto">
      <button 
        onClick={() => {
          console.log("[AUTH] Back to welcome from signup selection");
          handleStepChange('welcome');
        }} 
        className="text-white/40 self-start p-2 hover:bg-white/5 rounded-full transition-colors cursor-pointer"
      >
        <X />
      </button>
      <div className="space-y-4">
        <h2 className="text-4xl font-black tracking-tighter text-white">How'd you <span className="text-castl-blue">join?</span></h2>
        <p className="text-white/50">Pick your weapon of choice.</p>
      </div>
      <div className="space-y-4">
        <button 
          onClick={() => {
            console.log("[AUTH] Email method selected");
            handleStepChange('email_signup');
          }} 
          className="w-full bg-castl-surface border border-white/10 p-6 rounded-3xl flex items-center justify-between group h-24 hover:bg-white/5 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-4">
            <Mail className="text-castl-blue" />
            <span className="font-bold text-lg text-white">Continue with Email</span>
          </div>
          <ChevronRight size={20} className="text-white/20 group-hover:text-castl-blue transition-colors" />
        </button>
        <button 
          onClick={() => {
            console.log("[AUTH] Phone method selected");
            // Phone auth might be unavailable
            handleStepChange('phone_signup');
          }} 
          className="w-full bg-castl-surface border border-white/10 p-6 rounded-3xl flex items-center justify-between group h-24 hover:bg-white/5 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-4">
            <Smartphone className="text-castl-blue" />
            <span className="font-bold text-lg text-white">Continue with Phone</span>
          </div>
          <ChevronRight size={20} className="text-white/20 group-hover:text-castl-blue transition-colors" />
        </button>
        <button 
          onClick={() => {
            console.log("[AUTH] Google signup selected");
            handleGoogleLogin();
          }} 
          className="w-full bg-castl-surface border border-white/10 p-6 rounded-3xl flex items-center justify-between group h-24 hover:bg-white/5 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-4">
            <AtSign className="text-castl-blue" />
            <span className="font-bold text-lg text-white">Continue with Google</span>
          </div>
          <ChevronRight size={20} className="text-white/20 group-hover:text-castl-blue transition-colors" />
        </button>
      </div>
    </div>
  );

  const renderEmailSignup = () => (
    <div className="flex flex-col h-full p-8 space-y-10 bg-castl-black overflow-y-auto custom-scrollbar">
      <div className="flex items-center gap-4">
        <button 
          onClick={() => handleStepChange('signup_selection')} 
          className="text-white/40 p-2 -ml-2 rounded-full hover:bg-white/5 active:scale-90 transition-all cursor-pointer relative z-20"
        >
          <X size={24} />
        </button>
      </div>
      <div className="space-y-4">
        <h2 className="text-4xl font-black tracking-tighter text-white uppercase italic">JOIN <span className="text-castl-blue not-italic font-sans">CASTL.</span></h2>
        <p className="text-white/50 text-xs font-bold uppercase tracking-widest">Create your credentials to get in.</p>
      </div>
      <div className="space-y-6">
        <div className="space-y-1">
          <label className="text-[10px] font-black uppercase tracking-widest text-white/30 ml-1">Email Address</label>
          <input 
            type="email" 
            placeholder="email@example.com"
            className="w-full bg-white/5 border border-white/10 p-4 rounded-2xl focus:outline-none focus:border-castl-blue transition-colors text-white font-bold"
            value={contact}
            onChange={e => setContact(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-black uppercase tracking-widest text-white/30 ml-1">Choose Password</label>
          <div className="relative">
            <input 
              type={showPass ? 'text' : 'password'} 
              placeholder="•••••••••••••"
              className="w-full bg-white/5 border border-white/10 p-4 rounded-2xl focus:outline-none focus:border-castl-blue transition-colors text-white font-bold pr-12"
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
            <button onClick={() => setShowPass(!showPass)} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/20 p-1 cursor-pointer">
              {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-black uppercase tracking-widest text-white/30 ml-1">Confirm Password</label>
          <input 
            type="password" 
            placeholder="•••••••••••••"
            className="w-full bg-white/5 border border-white/10 p-4 rounded-2xl focus:outline-none focus:border-castl-blue transition-colors text-white font-bold"
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
          />
        </div>

        <div className="bg-castl-surface p-4 rounded-2xl space-y-3 border border-white/5">
          <div className="flex gap-1 h-1">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className={cn("flex-1 rounded-full", i <= (isPassValid ? 4 : password.length / 4) ? "bg-castl-blue" : "bg-white/10")} />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-y-2">
            {[
              { l: '13+ Characters', v: passReqs.length },
              { l: 'Uppercase', v: passReqs.upper },
              { l: 'Symbol', v: passReqs.special },
              { l: 'Number', v: passReqs.number }
            ].map(req => (
              <div key={req.l} className="flex items-center gap-2">
                {req.v ? <CheckCircle2 size={12} className="text-castl-accent" /> : <AlertCircle size={12} className="text-white/10" />}
                <span className={cn("text-[9px] font-black uppercase tracking-widest", req.v ? "text-white/70" : "text-white/20")}>{req.l}</span>
              </div>
            ))}
          </div>
        </div>

        <button 
          disabled={loading || !isPassValid || !contact.includes('@') || password !== confirmPassword}
          onClick={async () => {
            setLoading(true);
            setError(null);
            try {
              console.log("[AUTH] Creating account for:", contact);
              const res = await createUserWithEmailAndPassword(auth, contact, password);
              console.log("[AUTH] Account created successfully:", res.user.uid);
              
              console.log("[AUTH] Sending verification email...");
              await sendEmailVerification(res.user);
              console.log("[AUTH] Verification email sent.");
              
              handleStepChange('verification_pending');
            } catch (err: any) {
              console.error("[AUTH] Signup error:", err);
              if (err.code === 'auth/email-already-in-use') {
                setError("Email already registered. Try logging in.");
              } else {
                setError(err.message);
              }
            } finally {
              setLoading(false);
            }
          }} 
          className="w-full bg-castl-blue py-5 rounded-2xl font-black tracking-widest active:scale-[0.98] transition-all text-sm text-white flex items-center justify-center gap-2 shadow-xl shadow-castl-blue/20"
        >
          {loading ? <RefreshCw className="animate-spin" size={18} /> : "CONTINUE"}
        </button>
      </div>
    </div>
  );

  const renderPhoneSignup = () => (
    <div className="flex flex-col h-full p-8 space-y-12 bg-castl-black">
      <div className="flex items-center gap-4">
        <button 
          onClick={() => handleStepChange('signup_selection')} 
          className="text-white/40 p-2 -ml-2 rounded-full hover:bg-white/5 active:scale-90 transition-all cursor-pointer relative z-20"
        >
          <X size={24} />
        </button>
      </div>
      <div className="space-y-4">
        <h2 className="text-4xl font-black tracking-tighter text-white font-sans uppercase italic">PHONE <span className="text-castl-blue not-italic font-sans">JOIN.</span></h2>
        <p className="text-white/50 text-xs font-bold uppercase tracking-widest">We'll send a 6-digit OTP to verify.</p>
        <p className="bg-red-500/10 border border-red-500/20 text-red-500 text-[10px] p-3 rounded-xl font-bold uppercase tracking-widest">Phone verification is temporarily unavailable.</p>
      </div>
      <div className="space-y-6">
        <div className="relative">
          <input 
            type="tel" 
            placeholder="+91 00000 00000"
            className="w-full bg-transparent border-b-2 border-white/10 py-4 text-xl font-bold focus:outline-none focus:border-castl-blue transition-colors text-white"
            value={contact}
            onChange={e => setContact(e.target.value)}
            disabled={true}
          />
        </div>
        <button 
          disabled={true}
          onClick={() => handleSendOtp()} 
          className="w-full bg-white/10 text-white/20 py-5 rounded-3xl font-black tracking-widest text-sm cursor-not-allowed"
        >
          UNAVAILABLE
        </button>
      </div>
    </div>
  );

  const renderOtp = () => (
    <div className="flex flex-col h-full p-8 space-y-12 bg-castl-black relative">
      <div className="flex items-center gap-4">
        <button 
          onClick={() => {
            console.log("[AUTH] User navigating back from OTP");
            setError(null);
            setLoading(false);
            handleStepChange('phone_signup');
          }} 
          className="text-white/40 p-2 -ml-2 rounded-full hover:bg-white/5 active:scale-90 transition-all z-10"
        >
          <X size={24} />
        </button>
      </div>
      
      <div className="space-y-4">
        <h2 className="text-4xl font-black tracking-tighter text-white uppercase italic">Verify <span className="text-castl-blue not-italic font-sans">It.</span></h2>
        <p className="text-white/50 text-xs font-bold uppercase tracking-widest leading-relaxed">Enter the 6-digit code sent to <span className="text-white">{contact}</span></p>
      </div>

      <div className="space-y-8 relative">
        <div 
          onClick={() => !loading && otpInputRef.current?.focus()}
          className={cn(
            "flex justify-between gap-2 relative z-10 transition-opacity",
            loading ? "opacity-50 pointer-events-none" : "cursor-text"
          )}
        >
          {[...Array(6)].map((_, i) => (
            <div key={i} className={cn(
               "flex-1 h-16 bg-castl-surface rounded-2xl border flex items-center justify-center text-2xl font-black transition-all",
               otp[i] ? "border-castl-blue text-castl-blue bg-castl-blue/5" : "border-white/10 text-white/20"
            )}>
              {otp[i] || ''}
            </div>
          ))}
        </div>
        
        <input 
          ref={otpInputRef}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          className="absolute inset-0 opacity-0 z-20 cursor-default"
          value={otp}
          disabled={loading}
          autoFocus
          onChange={e => {
            const val = e.target.value.replace(/[^0-9]/g, '');
            setOtp(val);
            if(val.length === 6) {
              console.log("[AUTH] 6 digits entered, auto-verifying...");
              handleVerifyOtp(val);
            }
          }}
        />
        
        <div className="space-y-4 relative z-10">
          <button 
            disabled={loading || otp.length !== 6}
            onClick={() => handleVerifyOtp(otp)} 
            className="w-full bg-castl-blue py-5 rounded-3xl font-black tracking-widest shadow-xl shadow-castl-blue/20 text-white active:scale-95 transition-all text-sm flex items-center justify-center gap-3 disabled:opacity-30"
          >
            {loading ? <RefreshCw className="animate-spin" size={18} /> : "VERIFY CODE"}
          </button>
          
          <div className="flex flex-col items-center gap-3">
            <button 
              disabled={loading || resendTimer > 0}
              onClick={handleSendOtp}
              className="text-[10px] font-black text-white/30 hover:text-white uppercase tracking-[0.3em] transition-colors disabled:opacity-20"
            >
              {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP Now'}
            </button>
          </div>
        </div>

        {loading && (
          <div className="flex justify-center pt-8">
             <div className="w-8 h-8 border-4 border-castl-blue border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>
    </div>
  );

  const handleDobChange = (value: string) => {
    setDob(value);
    if (!value) {
      setDobError(null);
      return;
    }

    const date = parseISO(value);
    const today = new Date();

    if (isAfter(date, today)) {
      setDobError("Date cannot be in the future");
      return;
    }

    const age = differenceInYears(today, date);
    if (age < 13) {
      setDobError("You must be at least 13 years old");
      return;
    }

    setDobError(null);
  };

  const renderEmailSignupPass = () => (
    <div className="flex flex-col h-full p-8 space-y-12 bg-castl-black">
      <div className="flex items-center gap-4">
        <button 
          onClick={() => handleStepChange('email_signup')} 
          className="text-white/40 p-2 -ml-2 rounded-full hover:bg-white/5 active:scale-90 transition-all"
        >
          <X size={24} />
        </button>
      </div>
      <div className="space-y-4">
        <h2 className="text-4xl font-black tracking-tighter text-white uppercase italic">SECURE <span className="text-castl-blue not-italic font-sans">VIBE.</span></h2>
        <p className="text-white/50 text-xs font-bold uppercase tracking-widest">Create a password for <span className="text-white">{contact}</span></p>
      </div>

      <div className="space-y-8">
        <div className="space-y-4">
          <div className="relative">
            <input 
              ref={passwordInputRef}
              type={showPass ? 'text' : 'password'} 
              placeholder="•••••••••••••"
              className="w-full bg-transparent border-b-2 border-white/10 py-4 text-xl font-bold focus:outline-none focus:border-castl-blue transition-colors text-white"
              value={password}
              autoFocus
              onChange={e => setPassword(e.target.value)}
            />
            <button onClick={() => setShowPass(!showPass)} className="absolute right-0 top-1/2 -translate-y-1/2 text-white/20">
              {showPass ? <EyeOff /> : <Eye />}
            </button>
          </div>

          <div className="bg-castl-surface p-4 rounded-2xl space-y-3 border border-white/5">
            <div className="flex gap-1 h-1">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className={cn("flex-1 rounded-full", i <= (isPassValid ? 4 : password.length / 4) ? "bg-castl-blue" : "bg-white/10")} />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-y-2">
              {[
                { l: '13+ Characters', v: passReqs.length },
                { l: 'Uppercase', v: passReqs.upper },
                { l: 'Symbol', v: passReqs.special },
                { l: 'Number', v: passReqs.number }
              ].map(req => (
                <div key={req.l} className="flex items-center gap-2">
                  {req.v ? <CheckCircle2 size={12} className="text-castl-accent" /> : <AlertCircle size={12} className="text-white/10" />}
                  <span className={cn("text-[9px] font-black uppercase tracking-widest", req.v ? "text-white/70" : "text-white/20")}>{req.l}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <button 
          disabled={loading || !isPassValid}
          onClick={async () => {
            setLoading(true);
            setError(null);
            try {
              console.log("[AUTH] Creating account for:", contact);
              const res = await createUserWithEmailAndPassword(auth, contact, password);
              console.log("[AUTH] Account created successfully:", res.user.uid);
              
              console.log("[AUTH] Sending verification email...");
              await sendEmailVerification(res.user);
              console.log("[AUTH] Verification email sent.");
              
              handleStepChange('verification_pending');
            } catch (err: any) {
              console.error("[AUTH] Signup error:", err);
              if (err.code === 'auth/email-already-in-use') {
                setError("Email already registered. Try logging in.");
              } else {
                setError(err.message);
              }
            } finally {
              setLoading(false);
            }
          }} 
          className="w-full bg-castl-blue py-5 rounded-3xl font-black tracking-widest active:scale-[0.98] transition-all text-sm text-white flex items-center justify-center gap-2 shadow-xl shadow-castl-blue/20"
        >
          {loading ? <RefreshCw className="animate-spin" size={18} /> : "CREATE ACCOUNT"}
        </button>
      </div>
    </div>
  );

  const renderIdentity = () => (
    <div className="flex flex-col h-full p-8 space-y-12 bg-castl-black relative z-10 pointer-events-auto">
      <div className="flex items-center gap-4">
        <button 
          onClick={async () => {
            console.log("[AUTH] User logging out from identity step - Returning to Welcome");
            try {
              await auth.signOut();
              handleStepChange('welcome');
            } catch (e) {
              console.error("[AUTH] Sign out error:", e);
            }
          }} 
          className="text-white/40 p-2 -ml-2 rounded-full hover:bg-white/5 active:scale-90 transition-all cursor-pointer relative z-20"
        >
          <X size={24} />
        </button>
      </div>
      <div className="space-y-4">
        <h2 className="text-4xl font-black tracking-tighter text-white uppercase italic leading-none">THE <span className="text-castl-blue not-italic font-sans">PROFILE.</span></h2>
        <p className="text-white/50 text-xs font-bold uppercase tracking-widest">Let the world know who's reporting.</p>
      </div>
      <div className="space-y-4 pb-8 overflow-y-auto custom-scrollbar no-scrollbar">
        <div className="flex gap-4">
          <div className="flex-1 space-y-1">
            <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">First Name</label>
            <input 
              type="text" 
              placeholder="e.g. Rahul"
              className="w-full bg-white/5 border border-white/5 p-4 rounded-2xl focus:outline-none focus:border-castl-blue/50 focus:bg-white/10 transition-all font-bold text-white placeholder:text-white/10"
              value={firstName}
              onChange={e => setFirstName(e.target.value)}
            />
          </div>
          <div className="flex-1 space-y-1">
            <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Last Name</label>
            <input 
              type="text" 
              placeholder="e.g. Singh"
              className="w-full bg-white/5 border border-white/5 p-4 rounded-2xl focus:outline-none focus:border-castl-blue/50 focus:bg-white/10 transition-all font-bold text-white placeholder:text-white/10"
              value={lastName}
              onChange={e => setLastName(e.target.value)}
            />
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Date of Birth</label>
          <div 
            onClick={() => {
              console.log("[AUTH] DOB input container clicked");
              dobInputRef.current?.showPicker();
            }}
            className={cn(
              "flex items-center gap-3 bg-white/5 border px-4 py-4 rounded-2xl transition-all relative group cursor-pointer overflow-hidden",
              dobError ? "border-red-500/50 bg-red-500/5" : "border-white/5 focus-within:border-castl-blue/50 focus-within:bg-white/10 hover:bg-white/10"
            )}
          >
            <Calendar size={18} className={cn("transition-colors flex-shrink-0 relative z-10", dobError ? "text-red-400" : "text-white/20 group-hover:text-castl-blue")} />
            <input 
              ref={dobInputRef}
              type="date" 
              className="flex-1 bg-transparent focus:outline-none font-bold text-white placeholder:text-white/20 selection:bg-castl-blue/30 w-full relative z-10"
              value={dob}
              onClick={(e) => e.stopPropagation()}
              onChange={e => handleDobChange(e.target.value)}
              max={new Date().toISOString().split('T')[0]}
            />
            {dob && !dobError && <CheckCircle2 size={16} className="text-castl-accent flex-shrink-0 relative z-10" />}
            {dobError && <AlertCircle size={16} className="text-red-400 flex-shrink-0 relative z-10" />}
          </div>
          <AnimatePresence>
            {dobError && (
              <motion.p 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="text-[10px] font-bold text-red-400 ml-1 mt-1 uppercase tracking-wider"
              >
                {dobError}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
        
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Bio (Optional)</label>
          <textarea 
            placeholder="Tell your story..."
            className="w-full bg-white/5 border border-white/5 p-4 rounded-2xl focus:outline-none focus:border-castl-blue/50 focus:bg-white/10 transition-all font-bold text-white placeholder:text-white/10 min-h-[100px] resize-none"
            value={bio}
            onChange={e => setBio(e.target.value)}
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Location</label>
          <div className="flex items-center gap-3 bg-white/5 border border-white/5 p-4 rounded-2xl focus-within:border-castl-blue/50 transition-all">
            <MapPin size={18} className="text-white/20" />
            <input 
              type="text" 
              placeholder="e.g. New Delhi, India"
              className="flex-1 bg-transparent focus:outline-none font-bold text-white placeholder:text-white/10"
              value={location}
              onChange={e => setLocation(e.target.value)}
            />
          </div>
        </div>

        <button 
          disabled={!firstName || !lastName || !dob || !!dobError}
          onClick={() => {
            console.log("[AUTH] Identity Next Step clicked");
            handleStepChange('credentials');
          }}
          className="w-full bg-castl-blue py-5 rounded-2xl font-black tracking-widest active:scale-95 transition-all shadow-xl shadow-castl-blue/20 text-white disabled:opacity-20 flex items-center justify-center gap-2 cursor-pointer relative z-20"
        >
          NEXT STEP <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );

  const checkUsername = async (val: string) => {
    const original = val.trim();
    const clean = normalizeHandle(original);
    setUsername(original);
    if (clean.length < 3) {
      setUsernameAvailability('idle');
      return;
    }
    setUsernameAvailability('checking');
    try {
      // Check the reservation collection for uniqueness
      const usernameRef = doc(db, 'usernames', clean);
      const snap = await getDoc(usernameRef);
      
      if (!snap.exists()) {
        console.log(`[AUTH] Normalized handle ${clean} is available`);
        setUsernameAvailability('available');
      } else {
        console.log(`[AUTH] Normalized handle ${clean} is taken`);
        setUsernameAvailability('taken');
      }
    } catch (e) {
      console.error("[AUTH] Username check error:", e);
      setUsernameAvailability('idle');
    }
  };

  const handleAutoGenerateUsername = () => {
    const base = (firstName + lastName).toLowerCase().replace(/[^a-z0-9]/g, '') || 'user';
    const suggestion = base + Math.floor(Math.random() * 9999);
    console.log("[AUTH] Auto-generating username:", suggestion);
    checkUsername(suggestion);
  };

  const renderCredentials = () => (
    <div className="flex flex-col h-full p-8 space-y-8 overflow-y-auto custom-scrollbar pb-12 bg-castl-black relative z-10 pointer-events-auto">
      <div className="space-y-4">
        <h2 className="text-4xl font-black tracking-tighter text-white">Secure It.</h2>
        <p className="text-white/50 text-sm">Pick a unique username to represent you.</p>
      </div>
      <div className="space-y-6">
        <div className="space-y-1">
          <label className="text-[10px] font-black uppercase tracking-widest text-white/30 ml-1">Username</label>
          <div className={cn(
            "flex items-center gap-3 bg-white/5 border px-4 py-4 rounded-2xl transition-all overflow-hidden",
            usernameAvailability === 'available' ? "border-castl-accent/50" : 
            usernameAvailability === 'taken' ? "border-red-500/50" : "border-white/5 focus-within:border-castl-blue/50"
          )}>
            <AtSign size={18} className="text-white/20 flex-shrink-0" />
            <input 
              type="text" 
              placeholder="genz_reporter"
              className="flex-1 bg-transparent focus:outline-none font-bold text-white uppercase tracking-tight w-full"
              value={username}
              onChange={e => {
                checkUsername(e.target.value);
              }}
            />
            {usernameAvailability === 'checking' && <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin flex-shrink-0" />}
            {usernameAvailability === 'available' && <CheckCircle2 size={16} className="text-castl-accent flex-shrink-0" />}
            {usernameAvailability === 'taken' && <AlertCircle size={16} className="text-red-500 flex-shrink-0" />}
          </div>
          <div className="flex justify-between items-center px-1">
            {usernameAvailability === 'taken' ? (
              <p className="text-[10px] font-bold text-red-500 uppercase tracking-wider">Username taken</p>
            ) : (
              <div />
            )}
            <button 
              onClick={handleAutoGenerateUsername}
              className="text-[10px] font-black text-castl-blue uppercase tracking-widest hover:underline cursor-pointer"
            >
              Auto-generate
            </button>
          </div>
        </div>

        <button 
          disabled={!username || usernameAvailability !== 'available'}
          onClick={() => {
            console.log("[AUTH] Credentials Save & Continue clicked");
            handleStepChange('interests');
          }}
          className="w-full bg-white text-black py-5 rounded-3xl font-black tracking-widest active:scale-[0.98] transition-all disabled:opacity-20 text-sm shadow-xl cursor-pointer relative z-20"
        >
          SAVE & CONTINUE
        </button>
      </div>
    </div>
  );

  const renderInterests = () => (
    <div className="flex flex-col h-full p-8 space-y-8 overflow-y-auto no-scrollbar bg-castl-black relative z-10 pointer-events-auto">
      <div className="space-y-2">
        <h2 className="text-3xl font-black tracking-tighter italic text-white flex items-center gap-3">VIBE <span className="text-castl-blue not-italic font-sans tracking-tight">CHECK.</span></h2>
        <p className="text-white/50 text-sm">Select at least 3 interests to customize your feed.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 pb-8">
        {TOPICS.map((topic) => {
          const selected = selectedInterests.includes(topic);
          return (
            <button 
              key={topic}
              onClick={() => {
                console.log(`[AUTH] Topic toggled: ${topic} (${!selected})`);
                if(selected) setSelectedInterests(prev => prev.filter(t => t !== topic));
                else setSelectedInterests(prev => [...prev, topic]);
              }}
              className={cn(
                "p-4 rounded-[2rem] border transition-all duration-300 text-left space-y-3 cursor-pointer",
                selected ? "bg-castl-blue border-castl-blue shadow-lg shadow-castl-blue/30 scale-105 text-white" : "bg-castl-surface border-white/5 opacity-60 text-white/60"
              )}
            >
              <div className={cn("w-10 h-10 rounded-2xl flex items-center justify-center transition-all", selected ? "bg-white/20" : "bg-white/5 border border-white/5 text-white/20")}>
                 <Waves size={20} />
              </div>
              <span className="font-bold text-xs leading-none">{topic}</span>
            </button>
          );
        })}
      </div>
      <div className="sticky bottom-0 bg-gradient-to-t from-castl-black via-castl-black/90 to-transparent py-4 mt-auto z-[20]">
        <button 
          disabled={selectedInterests.length < 3}
          onClick={() => {
            console.log("[AUTH] Interests Continue clicked");
            handleStepChange('pfp');
          }}
          className="w-full bg-white text-black py-5 rounded-2xl font-black tracking-widest disabled:opacity-20 transition-all text-sm cursor-pointer shadow-2xl"
        >
          CONTINUE {selectedInterests.length}/3
        </button>
      </div>
    </div>
  );

  const renderPfp = () => (
    <div className="flex flex-col h-full p-8 bg-castl-black justify-between relative z-10 pointer-events-auto">
      <div className="space-y-12">
         <div className="space-y-4">
            <h2 className="text-4xl font-black tracking-tighter text-white italic">GET <span className="text-castl-blue not-italic font-sans">LIT.</span></h2>
            <p className="text-white/50 text-sm">Upload a fresh pic for your profile.</p>
         </div>

         <div className="flex flex-col items-center gap-8">
            <div className="relative">
              <div className="w-48 h-48 rounded-[3.5rem] bg-castl-surface border-4 border-white/5 flex items-center justify-center overflow-hidden shadow-2xl">
                 <User size={64} className="text-white/10" />
              </div>
              <button 
                onClick={() => console.log("[AUTH] Camera button clicked (Mock)")}
                className="absolute -bottom-4 -right-4 w-16 h-16 bg-castl-blue rounded-3xl flex items-center justify-center border-4 border-castl-black shadow-xl text-white cursor-pointer active:scale-90 transition-all"
              >
                 <Camera />
              </button>
            </div>
            
            <div className="text-center italic font-bold text-castl-blue flex items-center gap-2">
              <ShieldCheck size={18} />
              <span className="text-xs uppercase tracking-widest">Real Identity Verified</span>
            </div>
         </div>
      </div>

      <div className="space-y-4">
        <button 
          onClick={async () => {
            console.log("[AUTH] Finish Setup clicked");
            setLoading(true);
            setError(null);
            try {
              const userUid = auth.currentUser?.uid;
              if (!userUid) throw new Error("Authentication lost. Please sign in again.");

              const normalized = normalizeHandle(username);
              const userDocRef = doc(db, 'users', userUid);
              
              const userData = {
                uid: userUid,
                displayName: `${firstName} ${lastName}`,
                username: username, // preserved original styling
                normalizedHandle: normalized,
                originalHandle: username.startsWith('@') ? username : `@${username}`,
                email: auth.currentUser?.email || '',
                phoneNumber: auth.currentUser?.phoneNumber || '',
                dob,
                bio: bio || "New to CastL 👋",
                location: location || "India",
                photoURL: pfp || `https://api.dicebear.com/7.x/avataaars/svg?seed=${username}`,
                userType: 'reader',
                isIncognito: false,
                isAnonymous: false,
                topics: selectedInterests,
                onboardingCompleted: true,
                preferences: {
                  privacy: { isPrivate: false, whoCanComment: 'anyone', showActivity: true },
                  notifications: { likes: true, comments: true, followers: true, nearbyAlerts: true, broadcastAlerts: true, pushEnabled: true },
                  appearance: { theme: 'dark', accentColor: '#2563eb', fontScale: 1, animationsEnabled: true },
                  feed: { nearbyRadius: 10, politicsFilter: false, verifiedOnly: false, nsfwFilter: false }
                },
                emergencySettings: {
                  enabled: false,
                  autoRecordVideo: false,
                  autoRecordAudio: false,
                  autoShareLocation: false,
                  notifyNearby: false,
                  notifyAuthorities: false,
                  sosButtonEnabled: true,
                  emergencyContacts: []
                },
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
              };

              console.log("[AUTH] Finalizing onboarding, updating Firestore...");
              
              // Use a batch to ensure the handle reservation and user profile are created together
              const batch = writeBatch(db);
              batch.set(userDocRef, userData);
              batch.set(doc(db, 'usernames', normalized), { uid: userUid, reservedAt: serverTimestamp() });
              
              // Automatically assign founder role to nishantnirala
              if (normalized === 'nishantnirala') {
                const adminRef = doc(db, 'adminRoles', userUid);
                batch.set(adminRef, {
                  username: username,
                  normalizedHandle: normalized,
                  originalHandle: username.startsWith('@') ? username : `@${username}`,
                  role: 'founder',
                  aiAccess: true,
                  moderationAccess: true,
                  fullControl: true,
                  createdAt: serverTimestamp()
                });
              }

              await batch.commit();
              console.log("[AUTH] Onboarding complete. Welcome!");
              // App.tsx window.location.reload() or state change will handle this
              window.location.reload();
            } catch (err: any) {
              console.error("[AUTH] Onboarding finalization error:", err);
              setError(err.message);
            } finally {
              setLoading(false);
            }
          }}
          className="w-full bg-castl-blue py-5 rounded-2xl font-black tracking-widest shadow-xl shadow-castl-blue/30 text-white text-sm cursor-pointer active:scale-[0.98] transition-all relative z-20"
        >
          {loading ? "INITIALIZING..." : "FINISH SETUP"}
        </button>
        <button 
          onClick={() => {
            console.log("[AUTH] Skip for now clicked");
            // For now, same as finish or different logic?
          }} 
          className="w-full py-2 text-[10px] font-bold text-white/30 uppercase tracking-[0.3em] cursor-pointer hover:text-white transition-colors"
        >
          Skip for now
        </button>
      </div>
    </div>
  );

  const renderLoginMain = () => (
    <div className="flex flex-col h-full p-8 bg-castl-black space-y-12 relative z-10 pointer-events-auto">
      <div className="flex items-center gap-4">
        <button 
          onClick={() => {
            console.log("[AUTH] Back to welcome from login main");
            handleStepChange('welcome');
          }} 
          className="text-white/40 p-2 -ml-2 rounded-full hover:bg-white/5 active:scale-90 transition-all cursor-pointer relative z-20"
        >
          <X size={24} />
        </button>
      </div>
      <div className="space-y-4">
        <h2 className="text-4xl font-black tracking-tighter text-white whitespace-nowrap leading-tight italic uppercase">WELCOME <span className="text-castl-blue not-italic font-sans">BACK.</span></h2>
        <p className="text-white/50 text-xs font-bold uppercase tracking-widest">Username or Email</p>
      </div>
      <div className="space-y-6">
        <div className="relative">
          <input 
            ref={loginInputRef}
            type="text" 
            placeholder="e.g. nishant_nirala"
            className="w-full bg-transparent border-b-2 border-white/10 py-4 text-xl font-bold focus:outline-none focus:border-castl-blue transition-colors text-white"
            value={contact}
            autoFocus
            onChange={e => setContact(e.target.value)}
          />
        </div>
        <button 
          onClick={() => {
            console.log("[AUTH] Cast In clicked");
            if (!contact) {
              setError("Enter your credentials");
              return;
            }
            handleStepChange('login_pass');
          }} 
          className="w-full bg-white text-black py-5 rounded-3xl font-black tracking-widest active:scale-[0.98] transition-all text-sm shadow-xl cursor-pointer relative z-20"
        >
          CAST IN
        </button>
      </div>
    </div>
  );

  const renderVerificationPending = () => (
    <div className="flex flex-col h-full p-8 bg-castl-black relative z-30 pointer-events-auto">
      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto no-scrollbar space-y-12 pt-12">
        <div className="space-y-6 text-center">
          <div className="w-24 h-24 bg-castl-blue/10 rounded-[2.5rem] flex items-center justify-center mx-auto text-castl-blue shadow-[0_0_40px_rgba(37,99,235,0.15)] relative">
            <Mail size={48} className="animate-bounce" />
            <div className="absolute inset-0 bg-castl-blue/20 rounded-full blur-2xl animate-pulse" />
          </div>
          <div className="space-y-4">
            <h2 className="text-4xl font-black tracking-tighter text-white italic uppercase">CHECK <span className="text-castl-blue not-italic font-sans">MAIL.</span></h2>
            <p className="text-white/50 text-sm max-w-[200px] mx-auto leading-relaxed uppercase font-bold tracking-widest">
              We've sent a link to <br/>
              <span className="text-white break-all lowercase">{contact || currentUser?.email || 'your email'}</span>
            </p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-castl-surface p-6 rounded-3xl border border-white/5 space-y-4 shadow-xl">
             <div className="flex items-center gap-4 text-white/70">
                <ShieldCheck size={20} className="text-castl-blue" />
                <span className="text-xs font-black uppercase tracking-widest">Identity Shield</span>
             </div>
             <p className="text-[10px] text-white/30 leading-relaxed italic uppercase font-black tracking-wider">
               Unverified accounts are restricted. Verify now to join the reporting community and broadcast reality.
             </p>
          </div>
          
          <button 
            disabled={loading}
            onClick={async () => {
              console.log("[AUTH] 'I've Verified' button clicked");
              if (!auth.currentUser) {
                console.error("[AUTH] No user found during verification check");
                return;
              }
              setLoading(true);
              setError(null);
              try {
                console.log("[AUTH] Verification reload started for:", auth.currentUser.uid);
                await reload(auth.currentUser);
                console.log("[AUTH] User reloaded. emailVerified:", auth.currentUser.emailVerified);
                
                if (auth.currentUser.emailVerified) {
                  console.log("[AUTH] Verification success! Reloading app...");
                  window.location.reload(); 
                } else {
                  console.warn("[AUTH] Verification failed - still unverified");
                  setError("Still unverified. Please check your inbox (and spam folder).");
                }
              } catch (err: any) {
                console.error("[AUTH] Verification check runtime error:", err);
                setError(err.message);
              } finally {
                setLoading(false);
              }
            }}
            className="w-full bg-white text-black py-5 rounded-3xl font-black tracking-widest shadow-xl flex items-center justify-center gap-2 active:scale-[0.98] transition-all relative z-40"
          >
            {loading ? <RefreshCw className="animate-spin" size={18} /> : "I'VE VERIFIED"}
          </button>
        </div>
      </div>

      {/* Footer Buttons */}
      <div className="space-y-4 pt-8 shrink-0 relative z-40">
        <button 
          disabled={resendTimer > 0 || loading}
          onClick={async () => {
            console.log("[AUTH] 'Resend Link' button clicked");
            if (!auth.currentUser) {
              console.warn("[AUTH] No user found for resending link");
              return;
            }
            setLoading(true);
            setError(null);
            try {
              console.log("[AUTH] Resending verification email to:", auth.currentUser.email);
              await sendEmailVerification(auth.currentUser);
              console.log("[AUTH] Verification email sent successfully");
              setResendTimer(60);
              setError("Vibe sent! Check your inbox.");
            } catch (err: any) {
              console.error("[AUTH] Failed to resend verification:", err);
              setError(err.message);
            } finally {
              setLoading(false);
            }
          }}
          className="w-full py-4 rounded-xl border border-white/5 text-[10px] font-black text-white/40 uppercase tracking-[0.3em] disabled:opacity-20 flex items-center justify-center gap-3 active:bg-white/5 transition-colors"
        >
          {resendTimer > 0 ? `Retry in ${resendTimer}s` : "Resend Link"}
        </button>
        
        <button 
          onClick={async () => {
            console.log("[AUTH] 'Abort Session' button clicked - Signing out");
            try {
              await auth.signOut();
              console.log("[AUTH] Sign-out complete");
              handleStepChange('welcome');
            } catch (err) {
              console.error("[AUTH] Error during sign-out:", err);
            }
          }}
          className="w-full py-2 text-[10px] font-bold text-red-500/50 uppercase tracking-[0.4em] flex items-center justify-center gap-2 hover:text-red-500 transition-colors active:scale-95"
        >
          <LogOut size={12} /> Abort Session
        </button>
      </div>
    </div>
  );

  const renderLoginPass = () => (
    <div className="flex flex-col h-full p-8 bg-castl-black space-y-12 relative z-10 pointer-events-auto">
       <div className="flex items-center gap-4">
          <button 
            onClick={() => {
              console.log("[AUTH] Back to login main from login pass");
              handleStepChange('login_main');
            }} 
            className="text-white/40 p-2 -ml-2 rounded-full hover:bg-white/5 active:scale-90 transition-all font-sans cursor-pointer relative z-20"
          >
            <X size={24} />
          </button>
       </div>
       <div className="space-y-4">
          <h2 className="text-4xl font-black tracking-tighter text-white whitespace-nowrap leading-tight italic uppercase">PASSWORD <span className="text-castl-blue not-italic font-sans">TIME.</span></h2>
          <p className="text-white/50 text-xs font-bold uppercase tracking-widest leading-relaxed">Locked in for <span className="text-white">{contact}</span></p>
       </div>
       <div className="space-y-8">
          <div className="relative">
            <input 
              ref={passwordInputRef}
              type={showPass ? 'text' : 'password'} 
              placeholder="•••••••••••••"
              className="w-full bg-transparent border-b-2 border-white/10 py-4 text-xl font-bold focus:outline-none focus:border-castl-blue transition-colors text-white"
              value={password}
              autoFocus
              onChange={e => setPassword(e.target.value)}
            />
            <button onClick={() => setShowPass(!showPass)} className="absolute right-0 top-1/2 -translate-y-1/2 text-white/20 hover:text-castl-blue transition-colors cursor-pointer p-2 z-10">
              {showPass ? <EyeOff /> : <Eye />}
            </button>
          </div>
          <div className="space-y-6">
            <button 
              disabled={loading || !password}
              onClick={async () => {
                console.log("[AUTH] Unlock Cast (Login) clicked");
                setLoading(true);
                setError(null);
                try {
                  let email = contact;
                  if (!contact.includes('@')) {
                    // It might be a handle. Find the user by normalized handle
                    const normalized = normalizeHandle(contact);
                    const q = query(collection(db, 'users'), where('normalizedHandle', '==', normalized), limit(1));
                    const snap = await getDocs(q);
                    if (!snap.empty) {
                      email = snap.docs[0].data().email;
                    } else {
                      // Fallback to legacy username field if normalizedHandle hasn't been migrated yet
                      const qLegacy = query(collection(db, 'users'), where('username', '==', normalized), limit(1));
                      const snapLegacy = await getDocs(qLegacy);
                      if (!snapLegacy.empty) {
                        email = snapLegacy.docs[0].data().email;
                      } else {
                        email = `${contact}@castl.app`; // fallback
                      }
                    }
                  }
                  
                  console.log("[AUTH] Attempting login for:", email);
                  const res = await signInWithEmailAndPassword(auth, email, password);
                  console.log("[AUTH] Login success for:", res.user.uid);
                  
                  if (!res.user.emailVerified) {
                    console.log("[AUTH] User not verified, diverting to verification screen");
                    handleStepChange('verification_pending');
                  }
                } catch (err: any) {
                  console.error("[AUTH] Login failure:", err);
                  if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
                    setError("Invalid credentials. Please check your email and password.");
                  } else {
                    setError(err.message);
                  }
                } finally {
                  setLoading(false);
                }
              }}
              className="w-full bg-castl-blue py-5 rounded-3xl font-black tracking-widest shadow-xl shadow-castl-blue/20 text-sm text-white active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer relative z-20"
            >
              {loading ? <RefreshCw className="animate-spin" size={18} /> : "UNLOCK CAST"}
            </button>
            <button 
              onClick={() => {
                console.log("[AUTH] Forgot password clicked");
                handleStepChange('forgot_step1');
              }} 
              className="w-full py-2 text-[10px] font-black text-white/20 text-center uppercase tracking-[0.4em] hover:text-white transition-colors cursor-pointer relative z-20"
            >
              Forgot Password?
            </button>
          </div>
       </div>
    </div>
  );

  const renderForgotStep1 = () => (
    <div className="flex flex-col h-full p-8 bg-castl-black space-y-12 relative z-10 pointer-events-auto">
      <button 
        onClick={() => {
          console.log("[AUTH] Back to login main from forgot pass step 1");
          handleStepChange('login_main');
        }} 
        className="text-white/40 self-start p-2 hover:bg-white/5 rounded-full cursor-pointer relative z-20"
      >
        <X />
      </button>
      <div className="space-y-4">
        <h2 className="text-4xl font-black tracking-tighter text-white italic whitespace-nowrap leading-none">RESET <span className="text-castl-blue not-italic font-sans">VIBE.</span></h2>
        <p className="text-white/50 text-sm">Enter the last 6 digits of your registered mobile number.</p>
      </div>
      <div className="space-y-8">
        <div className="relative">
          <input 
            type="text" 
            maxLength={6}
            placeholder="XXXXXX"
            className="w-full bg-transparent border-b-2 border-white/10 py-4 text-3xl font-black tracking-[0.5em] text-center focus:outline-none focus:border-castl-blue transition-colors text-white"
          />
        </div>
        <button 
          onClick={() => {
            console.log("[AUTH] Send OTP (Forgot Pass) clicked");
            handleStepChange('forgot_otp');
          }}
          className="w-full bg-white text-black py-5 rounded-2xl font-black tracking-widest active:scale-95 transition-all text-sm cursor-pointer relative z-20 shadow-xl"
        >
          SEND OTP
        </button>
      </div>
    </div>
  );

  const renderForgotOtp = () => (
    <div className="flex flex-col h-full p-8 bg-castl-black space-y-8 text-white relative z-10 pointer-events-auto">
      <button 
        onClick={() => {
          console.log("[AUTH] Back to forgot step 1 from forgot otp");
          handleStepChange('forgot_step1');
        }} 
        className="text-white/40 self-start p-2 hover:bg-white/5 rounded-full cursor-pointer relative z-20"
      >
        <X />
      </button>
      <div className="space-y-4">
        <h2 className="text-3xl font-black tracking-tighter">Dual OTP Verification</h2>
        <p className="text-white/50 text-sm leading-snug">We sent a unique 6-digit code to both your Email and Mobile. Enter it below.</p>
      </div>
      <div className="space-y-8">
        <div className="flex justify-between gap-2">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="flex-1 h-16 bg-castl-surface rounded-2xl border border-white/10 flex items-center justify-center text-2xl font-black text-castl-blue">
              {otp[i] || ''}
            </div>
          ))}
        </div>
        <input 
          type="text"
          maxLength={6}
          autoFocus
          className="absolute opacity-0 pointer-events-none"
          value={otp}
          onChange={e => {
            setOtp(e.target.value);
            if(e.target.value.length === 6) {
              console.log("[AUTH] Auto-triggering forgot reset step");
              handleStepChange('forgot_reset');
            }
          }}
        />
        <button 
          onClick={() => {
            console.log("[AUTH] Verify Codes clicked");
            handleStepChange('forgot_reset');
          }} 
          className="w-full bg-castl-blue py-5 rounded-2xl font-black tracking-widest shadow-xl shadow-castl-blue/20 text-sm cursor-pointer relative z-20"
        >
          VERIFY CODES
        </button>
      </div>
    </div>
  );

  const renderForgotReset = () => (
    <div className="flex flex-col h-full p-8 bg-castl-black space-y-12 text-white relative z-10 pointer-events-auto">
       <div className="space-y-4">
          <h2 className="text-4xl font-black tracking-tighter italic">NEW <span className="text-castl-blue not-italic font-sans">START.</span></h2>
          <p className="text-white/50 text-sm">Reset your password. Make it strong this time!</p>
       </div>
       <div className="space-y-6">
          <div className="space-y-4">
            <div className="bg-white/5 border border-white/5 p-4 rounded-2xl">
              <input 
                type="password" 
                placeholder="New Password (13+ Chars)"
                className="w-full bg-transparent focus:outline-none font-bold placeholder:text-white/20"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </div>
            <div className="bg-white/5 border border-white/5 p-4 rounded-2xl">
              <input 
                type="password" 
                placeholder="Confirm New Password"
                className="w-full bg-transparent focus:outline-none font-bold placeholder:text-white/20"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>

          <div className="bg-castl-surface p-4 rounded-2xl space-y-3">
            <div className="flex gap-1 h-1">
              {[1,2,3,4].map(i => <div key={i} className={cn("flex-1 rounded-full", isPassValid ? "bg-castl-accent" : "bg-white/5")} />)}
            </div>
            <p className="text-[9px] font-black uppercase tracking-widest text-white/30 text-center leading-none">Security Level: {isPassValid ? 'High' : 'Weak'}</p>
          </div>

          <button 
            disabled={!isPassValid || password !== confirmPassword}
            onClick={() => {
              console.log("[AUTH] Reset & Login clicked");
              // Logic for actual reset would go here
            }}
            className="w-full bg-white text-black py-5 rounded-2xl font-black tracking-widest shadow-xl active:scale-95 transition-all disabled:opacity-20 text-sm cursor-pointer relative z-20"
          >
            RESET & LOGIN
          </button>
       </div>
    </div>
  );

  return (
    <div className="h-full bg-castl-black relative overflow-hidden font-sans min-h-screen z-0">
      <div className="absolute inset-0 pointer-events-none z-0">
        <div className="absolute top-[-20%] right-[-10%] w-full h-full bg-castl-blue/10 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[-10%] left-[-20%] w-full h-[60%] bg-castl-blue/5 rounded-full blur-[100px] pointer-events-none" />
      </div>

      <AnimatePresence mode="wait">
        <motion.div
           key={step}
           initial={{ opacity: 0, y: 20 }}
           animate={{ opacity: 1, y: 0 }}
           exit={{ opacity: 0, y: -20 }}
           transition={{ duration: 0.3 }}
           className="h-full relative z-10 isolate pointer-events-auto"
        >
          {step === 'welcome' && renderWelcome()}
          {step === 'signup_selection' && renderSignupSelection()}
          {step === 'email_signup' && renderEmailSignup()}
          {step === 'phone_signup' && renderPhoneSignup()}
          {step === 'otp' && renderOtp()}
          {step === 'identity' && renderIdentity()}
          {step === 'credentials' && renderCredentials()}
          {step === 'interests' && renderInterests()}
          {step === 'pfp' && renderPfp()}
          {step === 'verification_pending' && renderVerificationPending()}
          {step === 'login_main' && renderLoginMain()}
          {step === 'login_pass' && renderLoginPass()}
          {step === 'forgot_step1' && renderForgotStep1()}
          {step === 'forgot_otp' && renderForgotOtp()}
          {step === 'forgot_reset' && renderForgotReset()}
        </motion.div>
      </AnimatePresence>

      <div id="recaptcha-container" className="fixed bottom-0 left-0 pointer-events-none z-0"></div>

      <AnimatePresence mode="wait">
        {error && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="absolute bottom-8 left-8 right-8 bg-red-500 text-white p-4 rounded-2xl flex items-center justify-between z-[100] shadow-2xl"
          >
             <div className="flex items-center gap-2">
                <AlertCircle size={18} />
                <span className="text-xs font-bold leading-tight line-clamp-2">{error}</span>
             </div>
             <button onClick={() => setError(null)} className="p-1 hover:bg-white/10 rounded-full cursor-pointer"><X size={16} /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
