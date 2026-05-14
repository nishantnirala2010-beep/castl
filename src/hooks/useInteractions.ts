import { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from '../firebase';
import { doc, updateDoc, increment, setDoc, deleteDoc, 
  getDoc, serverTimestamp, collection, onSnapshot 
} from 'firebase/firestore';
import { Post } from '../types';
import { aiReporterService } from '../services/aiReporterService';

export function useInteractions(post: Post) {
  const [isLiked, setIsLiked] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [userFlag, setUserFlag] = useState<'green' | 'red' | null>(null);
  const [hasViewed, setHasViewed] = useState(false);
  // Get userId in a way that respects auth state changes
  const [currentUserId, setCurrentUserId] = useState<string | null>(auth.currentUser?.uid || null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, user => {
      setCurrentUserId(user?.uid || null);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!currentUserId || !post.postId) return;

    // Check if liked
    const likeUnsub = onSnapshot(doc(db, `posts/${post.postId}/likes`, currentUserId), (snap) => {
      setIsLiked(snap.exists());
    }, (err) => {
      if (err.code === 'permission-denied') {
        console.warn("[INTERACTIONS] LISTENER_PERMISSION_DENIED: Like status unreadable (Unauthorized)");
      }
    });

    // Check if saved
    const saveUnsub = onSnapshot(doc(db, `posts/${post.postId}/saves`, currentUserId), (snap) => {
      setIsSaved(snap.exists());
    }, (err) => {
      if (err.code === 'permission-denied') {
        console.warn("[INTERACTIONS] LISTENER_PERMISSION_DENIED: Save status restricted to owner.");
      }
    });

    // Check flag status
    const flagUnsub = onSnapshot(doc(db, `posts/${post.postId}/flags`, currentUserId), (snap) => {
      if (snap.exists()) {
        setUserFlag(snap.data().type);
      } else {
        setUserFlag(null);
      }
    }, (err) => {
      if (err.code === 'permission-denied') {
        console.warn("[INTERACTIONS] LISTENER_PERMISSION_DENIED: Flag status restricted.");
      }
    });

    return () => {
      likeUnsub();
      saveUnsub();
      flagUnsub();
    };
  }, [currentUserId, post.postId]);

  const toggleLike = async () => {
    if (!currentUserId || !post.postId) return;
    const postRef = doc(db, 'posts', post.postId);
    const likeRef = doc(db, `posts/${post.postId}/likes`, currentUserId);
    
    try {
      if (isLiked) {
        await deleteDoc(likeRef);
        await updateDoc(postRef, { likesCount: increment(-1) });
        if (post.authorId) {
          const analyticsRef = doc(db, 'reporterAnalytics', post.authorId);
          await setDoc(analyticsRef, { 
            totalLikes: increment(-1),
            updatedAt: serverTimestamp() 
          }, { merge: true });
        }
      } else {
        await setDoc(likeRef, { uid: currentUserId, timestamp: serverTimestamp() });
        await updateDoc(postRef, { likesCount: increment(1) });
        
        // AI ADAPTIVE: Update regional intelligence
        if (post.city) {
          aiReporterService.updateRegionalContext(post.city, 'like', [post.title, post.content.substring(0, 50)]);
        }

        if (post.authorId) {
          const analyticsRef = doc(db, 'reporterAnalytics', post.authorId);
          await setDoc(analyticsRef, { 
            totalLikes: increment(1),
            updatedAt: serverTimestamp() 
          }, { merge: true });
        }
      }
    } catch (err) {
      console.warn("Error toggling like (silent fail):", err);
    }
  };

  const toggleSave = async () => {
    if (!currentUserId || !post.postId) return;
    const postRef = doc(db, 'posts', post.postId);
    const saveRef = doc(db, `posts/${post.postId}/saves`, currentUserId);

    try {
      if (isSaved) {
        await deleteDoc(saveRef);
        await updateDoc(postRef, { savesCount: increment(-1) });
        if (post.authorId) {
          const analyticsRef = doc(db, 'reporterAnalytics', post.authorId);
          await setDoc(analyticsRef, { 
            totalSaves: increment(-1),
            updatedAt: serverTimestamp() 
          }, { merge: true });
        }
      } else {
        await setDoc(saveRef, { uid: currentUserId, timestamp: serverTimestamp() });
        await updateDoc(postRef, { savesCount: increment(1) });

        // AI ADAPTIVE: Update regional intelligence
        if (post.city) {
          aiReporterService.updateRegionalContext(post.city, 'save', [post.title, post.content.substring(0, 50)]);
        }

        if (post.authorId) {
          const analyticsRef = doc(db, 'reporterAnalytics', post.authorId);
          await setDoc(analyticsRef, { 
            totalSaves: increment(1),
            updatedAt: serverTimestamp() 
          }, { merge: true });
        }
      }
    } catch (err) {
      console.warn("Error toggling save (silent fail):", err);
    }
  };

  const trackView = async () => {
    if (hasViewed || !post.postId) return;
    
    const sessionKey = `viewed_${post.postId}`;
    if (sessionStorage.getItem(sessionKey)) return;

    const postRef = doc(db, 'posts', post.postId);
    const viewRef = doc(db, `posts/${post.postId}/views`, currentUserId || 'anonymous_' + Math.random().toString(36).substring(2, 9));

    try {
      // First, check if view doc exists to truly prevent duplicates if signed in
      if (currentUserId) {
        const viewSnap = await getDoc(viewRef);
        if (viewSnap.exists()) {
          sessionStorage.setItem(sessionKey, 'true');
          setHasViewed(true);
          return;
        }
      }

      await updateDoc(postRef, { viewsCount: increment(1) });
      
      if (post.authorId) {
        const analyticsRef = doc(db, 'reporterAnalytics', post.authorId);
        await setDoc(analyticsRef, { 
          totalViews: increment(1),
          updatedAt: serverTimestamp() 
        }, { merge: true });
      }
      
      // Track session/user view record
      await setDoc(viewRef, { 
        timestamp: serverTimestamp(),
        uid: currentUserId || null
      });

      sessionStorage.setItem(sessionKey, 'true');
      setHasViewed(true);
    } catch (err) {
       console.warn("Silent analytics fail:", err);
    }
  };

  const toggleFlag = async (type: 'green' | 'red') => {
    if (!currentUserId || !post.postId) return;
    
    // Check reporter status from local storage for quick feedback
    const userType = localStorage.getItem('castl_user_type');
    if (userType !== 'reporter') return;

    // Cooldown check (simple local storage based)
    const cooldownKey = `flag_cooldown_${post.postId}`;
    const lastFlag = localStorage.getItem(cooldownKey);
    if (lastFlag && Date.now() - parseInt(lastFlag) < 2000) {
      console.warn("Flagging too fast. 2s Cooldown.");
      return;
    }
    localStorage.setItem(cooldownKey, Date.now().toString());

    const postRef = doc(db, 'posts', post.postId);
    const flagRef = doc(db, `posts/${post.postId}/flags`, currentUserId);

    try {
      if (userFlag === type) {
        // Remove vote
        await deleteDoc(flagRef);
        await updateDoc(postRef, { 
          [type === 'green' ? 'greenFlags' : 'redFlags']: increment(-1) 
        });
        
        if (post.authorId) {
          const analyticsRef = doc(db, 'reporterAnalytics', post.authorId);
          await setDoc(analyticsRef, {
            [type === 'green' ? 'greenFlagRatio' : 'redFlagRatio']: increment(-1),
            updatedAt: serverTimestamp()
          }, { merge: true });
        }
      } else if (userFlag && userFlag !== type) {
        // Switch vote
        const oldType = userFlag;
        await setDoc(flagRef, { type, timestamp: serverTimestamp() });
        await updateDoc(postRef, {
          [oldType === 'green' ? 'greenFlags' : 'redFlags']: increment(-1),
          [type === 'green' ? 'greenFlags' : 'redFlags']: increment(1)
        });
        
        // AI ADAPTIVE: Update regional intelligence
        if (post.city) {
          aiReporterService.updateRegionalContext(post.city, type === 'green' ? 'flag_green' : 'flag_red', [post.title, post.content.substring(0, 50)]);
        }

        if (post.authorId) {
          const analyticsRef = doc(db, 'reporterAnalytics', post.authorId);
          await setDoc(analyticsRef, {
            [oldType === 'green' ? 'greenFlagRatio' : 'redFlagRatio']: increment(-1),
            [type === 'green' ? 'greenFlagRatio' : 'redFlagRatio']: increment(1),
            updatedAt: serverTimestamp()
          }, { merge: true });
        }
      } else {
        // First time vote
        await setDoc(flagRef, { type, timestamp: serverTimestamp() });
        await updateDoc(postRef, {
          [type === 'green' ? 'greenFlags' : 'redFlags']: increment(1)
        });
        
        // AI ADAPTIVE: Update regional intelligence
        if (post.city) {
          aiReporterService.updateRegionalContext(post.city, type === 'green' ? 'flag_green' : 'flag_red', [post.title, post.content.substring(0, 50)]);
        }

        if (post.authorId) {
          const analyticsRef = doc(db, 'reporterAnalytics', post.authorId);
          await setDoc(analyticsRef, {
            [type === 'green' ? 'greenFlagRatio' : 'redFlagRatio']: increment(1),
            updatedAt: serverTimestamp()
          }, { merge: true });
        }
      }
    } catch (err) {
      console.warn("Error toggling flag (silent fail):", err);
    }
  };

  return { isLiked, isSaved, userFlag, toggleLike, toggleSave, trackView, toggleFlag, currentUserId };
}
