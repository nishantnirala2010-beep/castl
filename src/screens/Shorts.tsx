import React, { useState, useEffect } from 'react';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { Post } from '../types';
import { Play, Heart, MessageSquare, Share2, Music, User, Star } from 'lucide-react';
import { motion } from 'motion/react';
import { useInteractions } from '../hooks/useInteractions';
import { useAuthorProfile } from '../hooks/useAuthorProfile';

import { useLocation } from '../contexts/LocationContext';

function ShortItem({ short, onProfileClick }: { short: Post, onProfileClick?: (uid: string) => void }) {
  const { isLiked, toggleLike, trackView } = useInteractions(short);
  const { profile: author, loading: authorLoading } = useAuthorProfile(short.authorId);

  useEffect(() => {
    trackView();
  }, []);

  const displayName = author?.displayName || short.authorName || 'Reporter';
  const handle = author?.username || short.authorHandle || 'user';
  const photoURL = author?.photoURL || short.authorPhoto;
  const isReporter = author?.userType === 'reporter' || short.authorType === 'reporter';

  return (
    <div className="relative h-full w-full snap-start overflow-hidden bg-zinc-900">
      {/* Video Player Placeholder */}
      {short.mediaUrl ? (
          <div className="absolute inset-0 z-0">
            <img src={short.mediaUrl} className="w-full h-full object-cover opacity-50 blur-xl" alt="" />
            <video 
              src={short.mediaUrl} 
              className="w-full h-full object-cover relative z-10" 
              autoPlay 
              loop 
              muted 
              playsInline
            />
          </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <Play size={64} className="text-white/20" />
        </div>
      )}

      {/* Overlays */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/40 z-20 pointer-events-none" />

      {/* Content Overlay */}
      <div className="absolute bottom-28 left-6 right-20 z-30 pointer-events-auto">
        <div className="flex items-center gap-3 mb-4">
            <button 
              onClick={() => onProfileClick?.(short.authorId)}
              className="w-10 h-10 rounded-xl bg-castl-blue flex items-center justify-center border border-white/20 overflow-hidden active:scale-95 transition-transform"
            >
               {authorLoading ? (
                 <div className="w-full h-full bg-white/5 animate-pulse" />
               ) : photoURL ? (
                 <img src={photoURL} className="w-full h-full object-cover" alt="" />
               ) : (
                 <User size={18} className="text-white/20" />
               )}
            </button>
            <div className="text-left">
              <div className="flex flex-col">
                <button 
                  onClick={() => onProfileClick?.(short.authorId)}
                  className="flex items-center gap-1.5 hover:opacity-70 transition-opacity"
                >
                  <span className="text-white text-[13px] font-black lowercase tracking-wider">@{handle}</span>
                  {isReporter && (
                    <div className="bg-castl-blue p-0.5 rounded shadow-[0_0_8px_rgba(37,99,235,0.4)]">
                      <Star size={8} className="text-white fill-white" />
                    </div>
                  )}
                </button>
              </div>
              {!authorLoading && (
                <p className="text-[9px] text-white/40 uppercase tracking-widest mt-1">
                  {isReporter ? 'Verified Reporter' : 'Citizen Reader'} • <span className="truncate max-w-[100px]">{short.city || 'World'}</span>
                </p>
              )}
            </div>
            {!authorLoading && <button className="bg-white/10 backdrop-blur-md border border-white/10 px-3 py-1 rounded-lg text-[10px] font-bold">Follow</button>}
        </div>
        <h3 className="text-sm font-medium mb-3 line-clamp-2 leading-snug">
          {short.title} {short.content}
        </h3>
        <div className="flex items-center gap-2 overflow-hidden">
          <Music size={12} className="text-white/60 animate-spin-slow" />
          <div className="flex-1 overflow-hidden">
            <p className="text-[10px] text-white/60 whitespace-nowrap animate-marquee">
              CastL Original Audio • @{handle} • Hyperlocal Buzz
            </p>
          </div>
        </div>
      </div>

      {/* Actions Sidebar */}
      <div className="absolute right-4 bottom-28 flex flex-col items-center gap-6 z-30">
          <button onClick={toggleLike} className="flex flex-col items-center gap-1">
            <div className={`p-3 backdrop-blur-md rounded-2xl transition-all active:scale-90 ${isLiked ? 'bg-red-500 text-white shadow-xl shadow-red-500/40' : 'bg-white/10 text-white'}`}>
              <Heart size={24} fill={isLiked ? "currentColor" : "none"} />
            </div>
            <span className="text-[10px] font-bold">{short.likesCount || 0}</span>
          </button>
          <button className="flex flex-col items-center gap-1">
            <div className="p-3 bg-white/10 backdrop-blur-md rounded-2xl hover:bg-white/20 transition-all active:scale-90 text-white">
              <MessageSquare size={24} />
            </div>
            <span className="text-[10px] font-bold">{short.commentsCount || 0}</span>
          </button>
          <button className="flex flex-col items-center gap-1">
            <div className="p-3 bg-white/10 backdrop-blur-md rounded-2xl hover:bg-white/20 transition-all active:scale-90 text-white">
              <Share2 size={24} />
            </div>
            <span className="text-[10px] font-bold">Share</span>
          </button>
          <div className="w-10 h-10 rounded-full border-2 border-white/20 animate-spin-slow overflow-hidden">
            <img src={`https://api.dicebear.com/7.x/shapes/svg?seed=${short.postId}`} className="w-full h-full object-cover" alt="" />
          </div>
      </div>
    </div>
  );
}

export default function Shorts({ onProfileClick }: { onProfileClick?: (uid: string) => void }) {
  const [shorts, setShorts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const { city, mode } = useLocation();

  useEffect(() => {
    let q = query(
      collection(db, 'posts'),
      where('type', '==', 'shorts'),
      orderBy('timestamp', 'desc')
    );

    if (mode !== 'global' && city && city !== 'Detecting...') {
      q = query(
        collection(db, 'posts'),
        where('type', '==', 'shorts'),
        where('city', '==', city.split(',')[0].trim()),
        orderBy('timestamp', 'desc')
      );
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({
        postId: doc.id,
        ...doc.data()
      })) as Post[];
      setShorts(docs);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching shorts:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [mode, city]);

  return (
    <div className="h-full bg-black overflow-y-scroll snap-y snap-mandatory no-scrollbar">
      {loading ? (
        <div className="h-full flex items-center justify-center">
          <div className="w-12 h-12 border-2 border-castl-blue border-t-transparent rounded-full animate-spin" />
        </div>
      ) : shorts.length > 0 ? (
        shorts.map((short) => (
          <ShortItem key={short.postId} short={short} onProfileClick={onProfileClick} />
        ))
      ) : (
        <div className="h-full flex flex-col items-center justify-center p-10 text-center space-y-4 text-white">
          <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center text-white/20">
            <Play size={40} />
          </div>
          <h3 className="text-lg font-bold">No shorts yet</h3>
          <p className="text-sm text-white/40">Reporters haven't shared any clips in this area.</p>
        </div>
      )}
    </div>
  );
}
