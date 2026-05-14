import React, { useEffect, useState } from 'react';
import { Post } from '../types';
import { MessageCircle, Share2, MoreHorizontal, User, Star, Heart, Bookmark, ShieldAlert, ChevronRight, Zap, Info, Target, Network, AlertTriangle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatDate } from '../lib/utils';
import { useInteractions } from '../hooks/useInteractions';
import { useAuthorProfile } from '../hooks/useAuthorProfile';
import CommentSection from './CommentSection';

interface PostCardProps {
  post: Post;
  onProfileClick?: (uid: string) => void;
}

export default function PostCard({ post, onProfileClick }: PostCardProps) {
  const { isLiked, isSaved, userFlag, toggleLike, toggleSave, trackView, toggleFlag } = useInteractions(post);
  const { profile: author, loading: authorLoading } = useAuthorProfile(post.authorId);
  const [showReporterModal, setShowReporterModal] = useState(false);
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);

  useEffect(() => {
    trackView();
  }, []);

  const greenCount = post.greenFlags || 0;
  const redCount = post.redFlags || 0;
  const totalFlags = greenCount + redCount;
  const trustScore = totalFlags > 0 ? Math.round((greenCount / totalFlags) * 100) : 0;

  // Use real-time profile data if available, fallback to post snapshot
  const displayName = author?.displayName || post.authorName || 'Reporter';
  const handle = author?.username || post.authorHandle || (displayName.toLowerCase().replace(/\s+/g, '') + Math.floor(Math.random() * 100));
  const displayHandle = author?.originalHandle || (handle.startsWith('@') ? handle : `@${handle}`);
  const photoURL = author?.photoURL || post.authorPhoto;
  const isReporter = author?.userType === 'reporter' || post.authorType === 'reporter';

  const isMisleading = !isReporter && totalFlags > 0 && (redCount > totalFlags / 2);
  const isRemoved = post.moderationStatus === 'removed';
  const isVisibilityReduced = post.visibilityReduction;
  const hasNotice = !!post.moderationNotice;

  return (
    <motion.div 
      layout
      className={cn(
        "bg-castl-surface border rounded-[32px] overflow-hidden shadow-xl relative",
        post.isAI ? "border-castl-blue/30 shadow-[0_0_40px_rgba(37,99,235,0.1)]" : "border-white/5",
        (isMisleading || isRemoved || isVisibilityReduced) && "opacity-60 grayscale-[0.5]"
      )}
    >
      {post.isAI && (
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-castl-blue to-transparent opacity-50" />
      )}

      {/* Moderation Placeholder */}
      {isRemoved && (
        <div className="p-8 text-center space-y-4">
          <div className="flex justify-center">
            <div className="w-16 h-16 bg-red-500/10 rounded-3xl flex items-center justify-center border border-red-500/20">
              <ShieldAlert size={32} className="text-red-500" />
            </div>
          </div>
          <div className="space-y-2">
            <h4 className="text-sm font-black uppercase tracking-tighter text-white">Content Removed</h4>
            <p className="text-xs text-white/60 leading-relaxed font-medium max-w-xs mx-auto">
              This post was removed by the CastL moderation team due to violations of community safety and violence policies.
            </p>
          </div>
          {post.moderationReason && (
            <div className="pt-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-white/20 bg-white/5 px-4 py-1.5 rounded-full border border-white/5">
                Reason: {post.moderationReason}
              </span>
            </div>
          )}
          <button className="pt-4 text-[9px] font-black uppercase tracking-widest text-indigo-400 underline decoration-indigo-400/30 underline-offset-4 active:scale-95 transition-transform">
            Appeal this decision
          </button>
        </div>
      )}

      {/* Misleading Overlay */}
      {isMisleading && !isRemoved && (
        <div className="absolute inset-0 z-40 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-6 text-center pointer-events-none">
          <div className="bg-red-600/90 text-white px-6 py-4 rounded-3xl shadow-2xl border border-white/20 flex flex-col items-center gap-2">
            <ShieldAlert size={32} className="animate-pulse" />
            <h4 className="font-black italic uppercase text-sm tracking-tight">Potentially Misleading</h4>
            <p className="text-[10px] font-medium leading-tight opacity-90">Community reporters marked this content as potentially misleading.</p>
          </div>
        </div>
      )}

      {/* Post Content */}
      {!isRemoved && (
        <div className="p-5 space-y-3">
          {/* Reader Label */}
        {!isReporter && !post.isAI && (
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[9px] font-black uppercase tracking-[0.2em] text-white/40 bg-white/5 px-3 py-1 rounded-full border border-white/5">
              POST BY READER
            </span>
          </div>
        )}

        {/* Author & Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => onProfileClick?.(post.authorId)}
              className={cn(
                "w-10 h-10 rounded-2xl border flex items-center justify-center overflow-hidden relative active:scale-95 transition-transform",
                post.isAI ? "bg-castl-blue/10 border-castl-blue/30" : "bg-white/5 border-white/10"
              )}
            >
               {authorLoading ? (
                 <div className="w-full h-full bg-white/5 animate-pulse" />
               ) : photoURL ? (
                 <img src={photoURL} className="w-full h-full object-cover" alt="" />
               ) : (
                 <User size={18} className="text-white/20" />
               )}
               {post.isAI && (
                 <div className="absolute bottom-0 right-0 p-0.5 bg-castl-blue rounded-tl-lg">
                    <Zap size={8} className="text-white fill-white" />
                 </div>
               )}
            </button>
            <div className="text-left">
              <div className="flex flex-col">
                <button 
                  onClick={() => onProfileClick?.(post.authorId)}
                  className="flex items-center gap-2 hover:opacity-70 transition-opacity"
                >
                  <span className={cn(
                    "text-[13px] font-black lowercase tracking-wider",
                    post.isAI ? "text-castl-blue" : "text-white"
                  )}>
                    {displayHandle}
                  </span>
                  {post.isAI && (
                    <span className="bg-castl-blue/20 text-castl-blue text-[8px] font-black uppercase px-2 py-0.5 rounded-full border border-castl-blue/20 tracking-widest leading-none">
                      AI LOCAL BOT
                    </span>
                  )}
                  {isReporter && !post.isAI && (
                    <div className="bg-castl-blue p-0.5 rounded shadow-[0_0_8px_rgba(37,99,235,0.4)]">
                      <Star size={8} className="text-white fill-white" />
                    </div>
                  )}
                </button>
              </div>
              {!authorLoading && (
                <p className="text-[9px] font-black uppercase tracking-widest text-white/20 mt-1 leading-none">
                  {formatDate(post.timestamp)} • {post.city || 'Unknown'}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {post.isAI && (
               <div className="flex items-center gap-1.5 bg-castl-blue/5 border border-castl-blue/10 px-3 py-1.5 rounded-2xl">
                 <div className="w-1.5 h-1.5 rounded-full bg-castl-blue animate-pulse" />
                 <span className="text-[8px] font-black text-castl-blue uppercase tracking-widest">Live Analysis</span>
               </div>
            )}
            <button className="text-white/20 hover:text-white/40 transition-colors">
              <MoreHorizontal size={18} />
            </button>
          </div>
        </div>

        {/* Moderation Notice Bar */}
        {hasNotice && !isRemoved && (
          <div className="mx-5 my-2 p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center gap-3">
             <AlertTriangle size={14} className="text-amber-500" />
             <p className="text-[10px] font-black uppercase tracking-widest text-amber-500">
               {post.moderationNotice}
             </p>
          </div>
        )}

        {/* Text / Article Title */}
        <div className="space-y-1 py-1">
          <h3 className="text-lg font-bold leading-tight tracking-tight text-white/95">
            {post.title}
          </h3>
          <p className="text-sm text-white/60 line-clamp-3 leading-relaxed font-light">
            {post.content}
          </p>
        </div>

        {/* AI Metadata Section (Transparency) */}
        {post.isAI && post.aiMetadata && (
          <div className="bg-castl-blue/5 border border-castl-blue/10 rounded-2xl p-4 space-y-4 relative overflow-hidden">
            {post.aiMetadata.confidence < 70 && (
              <div className="absolute top-0 right-0 px-3 py-1 bg-amber-500/10 border-l border-b border-amber-500/20 rounded-bl-xl flex items-center gap-1">
                <ShieldAlert size={10} className="text-amber-500" />
                <span className="text-[7px] font-black uppercase text-amber-500 tracking-widest">Unverified signal</span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Network size={14} className="text-castl-blue" />
                <span className="text-[10px] font-black uppercase tracking-widest text-castl-blue">Source Signals</span>
              </div>
              <div className="flex items-center gap-2">
                 <Target size={14} className={cn("text-castl-blue", post.aiMetadata.confidence < 70 && "text-amber-500")} />
                 <span className={cn("text-[10px] font-black uppercase tracking-widest text-castl-blue", post.aiMetadata.confidence < 70 && "text-amber-500")}>
                   {post.aiMetadata.confidence}% Match
                 </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {post.aiMetadata.sources.map((source, idx) => (
                <span key={idx} className="bg-white/5 border border-white/10 px-2 py-1 rounded-lg text-[9px] font-bold text-white/40">
                  {source}
                </span>
              ))}
              {post.aiMetadata.trendReason && (
                 <div className="w-full flex items-start gap-2 mt-2 pt-2 border-t border-white/5">
                   <Info size={12} className="text-castl-blue/60 shrink-0 mt-0.5" />
                   <p className="text-[10px] font-medium text-white/40 leading-relaxed italic">
                     {post.aiMetadata.trendReason}
                   </p>
                 </div>
              )}
            </div>
            
            <div className="flex items-center gap-2 text-[8px] font-black uppercase tracking-[0.2em] text-white/20">
               <Zap size={10} />
               AI GENERATED • HYPERLOCAL BOT • {post.aiMetadata.verificationStatus}
            </div>
          </div>
        )}

        {/* Media Block (Optional) */}
        {post.mediaUrl && (
          <div className="rounded-2xl overflow-hidden aspect-video border border-white/5 bg-black relative mb-4">
            {post.type === 'video' || post.type === 'shorts' || post.mediaUrl.includes('.mp4') || post.mediaUrl.includes('drive.google.com') ? (
              <video 
                src={post.mediaUrl} 
                className="w-full h-full object-cover" 
                muted
                loop
                playsInline
                autoPlay
              />
            ) : (
              <img src={post.mediaUrl} className="w-full h-full object-cover" alt="Post media" />
            )}
            
            {(post.type === 'video' || post.type === 'shorts') && (
              <div className="absolute top-4 left-4 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full flex items-center gap-2 border border-white/10">
                <span className="text-[8px] font-black uppercase text-white/80 tracking-widest">{post.type}</span>
              </div>
            )}
          </div>
        )}

        {/* Dynamic Credibility Section */}
        <div className="space-y-3 pt-1">
          {/* Credibility Voting Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button 
              onClick={() => {
                const currentUserIsReporter = localStorage.getItem('castl_user_type') === 'reporter';
                if (!currentUserIsReporter) {
                  setShowReporterModal(true);
                  return;
                }
                toggleFlag('green');
              }}
              className={cn(
                "flex flex-col items-center justify-center p-3 rounded-2xl border transition-all relative overflow-hidden group",
                userFlag === 'green' 
                  ? "bg-castl-accent/10 border-castl-accent/40 shadow-[0_0_20px_rgba(0,255,148,0.1)]" 
                  : "bg-white/2 bg-white/2 border-white/5 hover:bg-white/5"
              )}
            >
              <div className="flex items-center gap-2 mb-1">
                <div className={cn(
                  "w-2 h-2 rounded-full",
                  userFlag === 'green' ? "bg-castl-accent animate-pulse" : "bg-castl-accent/40"
                )} />
                <span className={cn(
                  "text-[10px] font-black uppercase tracking-widest transition-colors",
                  userFlag === 'green' ? "text-castl-accent" : "text-white/40 group-hover:text-white/60"
                )}>
                  Green Flag
                </span>
              </div>
              <span className={cn(
                "text-lg font-black italic",
                userFlag === 'green' ? "text-white" : "text-white/20"
              )}>
                {greenCount}
              </span>
            </button>

            <button 
              onClick={() => {
                const currentUserIsReporter = localStorage.getItem('castl_user_type') === 'reporter';
                if (!currentUserIsReporter) {
                  setShowReporterModal(true);
                  return;
                }
                toggleFlag('red');
              }}
              className={cn(
                "flex flex-col items-center justify-center p-3 rounded-2xl border transition-all relative overflow-hidden group",
                userFlag === 'red' 
                  ? "bg-red-500/10 border-red-500/40 shadow-[0_0_20px_rgba(239,68,68,0.1)]" 
                  : "bg-white/2 border-white/5 hover:bg-white/5"
              )}
            >
              <div className="flex items-center gap-2 mb-1">
                <div className={cn(
                  "w-2 h-2 rounded-full",
                  userFlag === 'red' ? "bg-red-500 animate-pulse" : "bg-red-500/40"
                )} />
                <span className={cn(
                  "text-[10px] font-black uppercase tracking-widest transition-colors",
                  userFlag === 'red' ? "text-red-500" : "text-white/40 group-hover:text-white/60"
                )}>
                  Red Flag
                </span>
              </div>
              <span className={cn(
                "text-lg font-black italic",
                userFlag === 'red' ? "text-white" : "text-white/20"
              )}>
                {redCount}
              </span>
            </button>
          </div>

          {/* Trust Meter Bar */}
          <div className="px-4 py-3 rounded-2xl bg-white/2 border border-white/5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={cn(
                  "w-1 h-1 rounded-full",
                  totalFlags > 0 ? (trustScore >= 50 ? "bg-castl-accent" : "bg-red-500") : "bg-white/20"
                )} />
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-white/40">
                  {totalFlags === 0 ? 'Evaluating Credibility...' : 
                   isMisleading ? (
                     <span className="text-red-500">⚠️ {Math.round((redCount / totalFlags) * 100)}% of reporters flagged as misleading</span>
                   ) : (
                     `${trustScore}% trust ratio (${totalFlags} reviews)`
                   )}
                </span>
              </div>
              <span className="text-[11px] font-black italic text-white/60">
                {totalFlags > 0 ? `${greenCount}/${totalFlags} Vouched` : '0 REVIEWS'}
              </span>
            </div>
            
            <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden flex">
               <div 
                 className={cn("h-full transition-all duration-500", trustScore >= 50 ? "bg-castl-accent shadow-[0_0_10px_rgba(0,255,148,0.5)]" : "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]")} 
                 style={{ width: `${trustScore}%` }} 
               />
               <div 
                 className="h-full bg-red-500/20" 
                 style={{ width: `${totalFlags > 0 ? 100 - trustScore : 100}%` }} 
               />
            </div>
          </div>
        </div>

        {/* Actions Bar */}
        <div className="flex items-center justify-between pt-4 border-t border-white/5">
          <div className="flex items-center gap-4">
            <button 
              onClick={toggleLike}
              className={cn(
                "flex items-center gap-2 transition-all",
                isLiked ? "text-red-500 scale-110" : "text-white/30 hover:text-white/60"
              )}
            >
              <Heart size={20} fill={isLiked ? "currentColor" : "none"} />
              <span className="text-xs font-black italic">{post.likesCount || 0}</span>
            </button>
            <button 
              onClick={() => setIsCommentsOpen(!isCommentsOpen)}
              className={cn(
                "flex items-center gap-2 transition-all",
                isCommentsOpen ? "text-castl-blue" : "text-white/30 hover:text-white/60"
              )}
            >
              <MessageCircle size={20} fill={isCommentsOpen ? "currentColor" : "none"} />
              <span className="text-xs font-black italic">{post.commentsCount || 0}</span>
            </button>
            <button className="text-white/30 hover:text-white/60 transition-all">
              <Share2 size={20} />
            </button>
          </div>
          
          <button 
            onClick={toggleSave}
            className={cn(
              "p-1 transition-all",
              isSaved ? "text-castl-blue scale-110" : "text-white/30 hover:text-white/60"
            )}
          >
            <Bookmark size={22} fill={isSaved ? "currentColor" : "none"} />
          </button>
        </div>

        {/* Comment Section */}
        <AnimatePresence>
          {isCommentsOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <CommentSection 
                postId={post.postId} 
                postTitle={post.title} 
                postContent={post.content}
                city={post.city}
                isLocked={post.commentsLocked}
                onProfileClick={onProfileClick}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      )}

      {/* Reporter Verification Modal */}
      <AnimatePresence>
        {showReporterModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/80 backdrop-blur-sm"
            onClick={() => setShowReporterModal(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-castl-surface w-full max-w-sm rounded-[40px] border border-white/10 p-8 shadow-[0_30px_100px_rgba(37,99,235,0.2)] overflow-hidden relative"
              onClick={e => e.stopPropagation()}
            >
              {/* Background Glow */}
              <div className="absolute top-0 right-0 w-32 h-32 bg-castl-blue rounded-full blur-[80px] opacity-20 -mr-16 -mt-16" />
              
              <div className="relative z-10 flex flex-col items-center text-center">
                <div className="w-16 h-16 bg-white/5 rounded-3xl border border-white/10 flex items-center justify-center mb-6">
                  <ShieldAlert size={32} className="text-castl-blue" />
                </div>
                
                <h3 className="text-xl font-black italic uppercase tracking-tighter text-white mb-3 leading-tight">
                  Verification Required
                </h3>
                
                <p className="text-sm text-white/60 font-medium mb-8 leading-relaxed">
                  Only verified <span className="text-white">People's Reporters</span> can rate report credibility. Earn credibility to unlock community verification powers.
                </p>
                
                <div className="w-full space-y-3">
                  <button className="w-full bg-castl-blue hover:bg-castl-blue/90 text-white font-black italic uppercase tracking-widest text-[11px] py-4 rounded-2xl shadow-xl shadow-castl-blue/20 flex items-center justify-center gap-2 transition-all">
                    Apply for Reporter Status
                    <ChevronRight size={14} />
                  </button>
                  
                  <button 
                    onClick={() => setShowReporterModal(false)}
                    className="w-full bg-white/5 hover:bg-white/10 text-white/40 font-bold text-[10px] uppercase tracking-widest py-3 rounded-2xl transition-all"
                  >
                    Got it
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
