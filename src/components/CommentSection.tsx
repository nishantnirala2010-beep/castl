import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, doc, updateDoc, increment } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { User, Send, Loader2, Zap, ShieldAlert } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatDate } from '../lib/utils';
import { useAIModeration } from '../hooks/useAIModeration';
import { useAuthorProfile } from '../hooks/useAuthorProfile';
import { aiReporterService } from '../services/aiReporterService';

interface Comment {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  content: string;
  timestamp: any;
  isAI?: boolean;
}

interface CommentSectionProps {
  postId: string;
  postTitle: string;
  postContent: string;
  city?: string;
  isLocked?: boolean;
  onCommentAdded?: () => void;
  onProfileClick?: (uid: string) => void;
}

function CommentItem({ comment, onProfileClick }: { comment: Comment, onProfileClick?: (uid: string) => void }) {
  const { profile: author, loading } = useAuthorProfile(comment.authorId);
  const handle = author?.username || comment.authorHandle || (author?.displayName || comment.authorName || 'user').toLowerCase().replace(/\s+/g, '');
  const displayHandle = author?.originalHandle || (handle.startsWith('@') ? handle : `@${handle}`);
  const photoURL = author?.photoURL;

  return (
    <div className={cn(
      "flex gap-3 items-start p-1",
      comment.isAI ? "bg-castl-blue/5 p-3 rounded-2xl border border-castl-blue/10" : ""
    )}>
      <button 
        onClick={() => onProfileClick?.(comment.authorId)}
        className={cn(
          "w-8 h-8 rounded-xl flex items-center justify-center shrink-0 overflow-hidden relative border active:scale-95 transition-transform",
          comment.isAI ? "bg-castl-blue/10 border-castl-blue/20" : "bg-white/5 border-white/10"
        )}
      >
        {loading ? (
          <div className="w-full h-full bg-white/5 animate-pulse" />
        ) : photoURL ? (
          <img src={photoURL} className="w-full h-full object-cover" alt="" />
        ) : (
          <User size={14} className="text-white/20" />
        )}
        {comment.isAI && (
          <div className="absolute bottom-0 right-0 p-0.5 bg-castl-blue">
            <Zap size={6} className="text-white fill-white" />
          </div>
        )}
      </button>
      <div className="flex-1 space-y-1 text-left">
        <div className="flex items-center gap-2">
          <button 
            onClick={() => onProfileClick?.(comment.authorId)}
            className={cn(
              "text-[11px] font-black lowercase tracking-wider hover:opacity-70 transition-opacity",
              comment.isAI ? "text-castl-blue" : "text-white/60"
            )}
          >
            {displayHandle}
          </button>
          {comment.isAI && (
             <span className="text-[7px] font-black uppercase text-castl-blue border border-castl-blue/20 px-1 rounded">AI</span>
          )}
          <span className="text-[9px] font-black text-white/10">{formatDate(comment.timestamp)}</span>
        </div>
        <p className="text-xs text-white/70 leading-relaxed font-medium">
          {comment.content}
        </p>
      </div>
    </div>
  );
}

export default function CommentSection({ postId, postTitle, postContent, city, isLocked, onCommentAdded, onProfileClick }: CommentSectionProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [currentUserProfile, setCurrentUserProfile] = useState<any>(null);
  const { triggerAIReply } = useAIModeration();

  useEffect(() => {
    if (auth.currentUser) {
      const unsub = onSnapshot(doc(db, 'users', auth.currentUser.uid), (snap) => {
        if (snap.exists()) setCurrentUserProfile(snap.data());
      });
      return () => unsub();
    }
  }, []);

  useEffect(() => {
    const q = query(
      collection(db, 'posts', postId, 'comments'),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      console.log(`[COMMENTS_REALTIME] Update received for post ${postId}. Count: ${snapshot.size}`);
      const docs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Comment[];
      console.log(`[COMMENTS_FETCH] Fetched ${docs.length} comments`);
      setComments(docs);
      setLoading(false);
    }, (err) => {
      handleFirestoreError(err, OperationType.LIST, `posts/${postId}/comments`);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [postId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !auth.currentUser || submitting) return;

    setSubmitting(true);
    const commentText = newComment.trim();
    setNewComment('');
    const commentsPath = `posts/${postId}/comments`;

    try {
      console.log(`[COMMENTS_WRITE] Submitting comment to post ${postId} by user ${auth.currentUser.uid}`);
      // 1. Add user comment
      const commentsRef = collection(db, 'posts', postId, 'comments');
      await addDoc(commentsRef, {
        authorId: auth.currentUser.uid,
        authorName: currentUserProfile?.displayName || auth.currentUser.displayName || 'User',
        authorHandle: currentUserProfile?.username || auth.currentUser.displayName?.toLowerCase().replace(/\s+/g, '') || 'user',
        authorNormalizedHandle: currentUserProfile?.normalizedHandle || '',
        authorOriginalHandle: currentUserProfile?.originalHandle || '',
        content: commentText,
        timestamp: serverTimestamp()
      });

      // 2. Increment comment count
      const postRef = doc(db, 'posts', postId);
      await updateDoc(postRef, {
        commentsCount: increment(1)
      });

      // AI ADAPTIVE: Update regional intelligence
      if (city) {
        aiReporterService.updateRegionalContext(city, 'comment', [postTitle, commentText.substring(0, 50)]);
      }

      if (onCommentAdded) onCommentAdded();

      // 3. Trigger AI reply (simulated delay for realism)
      setTimeout(() => {
        triggerAIReply(postId, postTitle, postContent, commentText);
      }, 2000);

    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, commentsPath);
    } finally {
      setSubmitting(false);
    }
  };

  console.log(`[COMMENTS_RENDER] Rendering ${comments.length} comments`);

  return (
    <div className="pt-4 border-t border-white/5 space-y-4">
      <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 no-scrollbar">
        {loading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="animate-spin text-white/20" size={20} />
          </div>
        ) : comments.length > 0 ? (
          comments.map((comment) => (
            <CommentItem key={comment.id} comment={comment} onProfileClick={onProfileClick} />
          ))
        ) : (
          <p className="text-[10px] text-center text-white/20 font-black uppercase tracking-widest py-4">
            No comments yet. Be the first to reply.
          </p>
        )}
      </div>

      {isLocked ? (
        <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-2xl flex items-center gap-3">
          <ShieldAlert size={16} className="text-amber-500" />
          <p className="text-[10px] font-black uppercase tracking-widest text-amber-500">
            Comments have been locked for this post by moderation.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex items-center gap-3 bg-white/5 p-2 rounded-2xl border border-white/10">
          <input 
            type="text" 
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Add a comment..."
            className="flex-1 bg-transparent text-sm font-medium placeholder:text-white/10 focus:outline-none px-2"
          />
          <button 
            type="submit"
            disabled={!newComment.trim() || submitting}
            className="w-10 h-10 bg-castl-blue rounded-xl flex items-center justify-center text-white shadow-lg active:scale-90 transition-all disabled:opacity-20"
          >
            {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </button>
        </form>
      )}
    </div>
  );
}
