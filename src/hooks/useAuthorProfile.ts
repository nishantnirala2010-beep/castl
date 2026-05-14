import { useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile } from '../types';

const profileCache: Record<string, UserProfile> = {};

export function useAuthorProfile(userId: string | undefined | null) {
  const [profile, setProfile] = useState<UserProfile | null>(userId && profileCache[userId] ? profileCache[userId] : null);
  const [loading, setLoading] = useState(!profile && !!userId);

  useEffect(() => {
    if (!userId || typeof userId !== 'string') {
      setLoading(false);
      return;
    }

    // Subscribe to profile changes
    const unsub = onSnapshot(doc(db, 'users', userId), (snap) => {
      console.log(`[PROFILE] LISTENER_CONNECTED: @${userId}`);
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        profileCache[userId] = data;
        setProfile(data);
      }
      setLoading(false);
    }, (err) => {
      if (err.code === 'permission-denied') {
        console.warn(`[PROFILE] LISTENER_PERMISSION_DENIED: @${userId}. Profile visibility restricted.`);
        // Fallback for public bots or cached data
        if (userId === 'castl_ai_reporter') {
          console.log("[PROFILE] FALLBACK_RENDER_USED: Using system profile for AI bot.");
        }
      } else {
        console.error(`[PROFILE] Error listening to ${userId}:`, err);
      }
      setLoading(false);
    });

    return () => unsub();
  }, [userId]);

  return { profile, loading };
}
