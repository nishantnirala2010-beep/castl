import { useState, useCallback } from 'react';
import { addDoc, collection, serverTimestamp, doc, updateDoc, increment } from 'firebase/firestore';
import { db } from '../firebase';
import { aiReporterService } from '../services/aiReporterService';
import { Post } from '../types';

export function useAIModeration() {
  const [isProcessing, setIsProcessing] = useState(false);

  const triggerAIReply = useCallback(async (postId: string, postTitle: string, postContent: string, userComment: string) => {
    if (!postId) return;
    setIsProcessing(true);
    try {
      // 1. Get AI reply from service
      const aiReply = await aiReporterService.generateCommentReply(postTitle, postContent, userComment);
      
      if (!aiReply) return;

      // 2. Add AI comment to Firestore
      const commentsRef = collection(db, 'posts', postId, 'comments');
      await addDoc(commentsRef, {
        authorId: 'castl_ai_reporter', 
        authorName: 'CastL Reporter',
        authorHandle: 'castlreporter',
        authorNormalizedHandle: 'castlreporter',
        authorOriginalHandle: '@castlreporter',
        content: aiReply,
        timestamp: serverTimestamp(),
        isAI: true
      });

      // 3. Increment comment count on post
      const postRef = doc(db, 'posts', postId);
      await updateDoc(postRef, {
        commentsCount: increment(1)
      });

      console.log(`[AI_MODERATION] @castlreporter replied to comment on post ${postId}`);
    } catch (err) {
      console.error("[AI_MODERATION] AI reply failed:", err);
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const triggerAIAutonomousPost = useCallback(async (nearbyPosts: Post[], city: string) => {
    if (!city) return;
    setIsProcessing(true);
    try {
      const postsData = nearbyPosts.length > 0 
        ? nearbyPosts.map(p => ({ title: p.title, content: p.content, author: p.authorHandle }))
        : [{ note: "No recent posts in this area, generate something generic but localized." }];
      
      const aiPost = await aiReporterService.generateAutonomousPost(postsData, city);
      
      if (!aiPost) return;

      // Create the post in Firestore
      const postsRef = collection(db, 'posts');
      await addDoc(postsRef, {
        ...aiPost,
        timestamp: serverTimestamp(),
        authorId: 'castl_ai_reporter',
        authorName: 'CastL Reporter',
        authorHandle: 'castlreporter',
        authorNormalizedHandle: 'castlreporter',
        authorOriginalHandle: '@castlreporter',
        city: city || 'Global',
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        savesCount: 0,
        viewsCount: 0,
        isVerified: true,
        authorType: 'reporter'
      });

      console.log(`[AI_MODERATION] @castlreporter posted autonomously for ${city}`);
    } catch (err) {
      console.error("[AI_MODERATION] AI autonomous post failed:", err);
    } finally {
      setIsProcessing(false);
    }
  }, []);

  return { triggerAIReply, triggerAIAutonomousPost, isProcessing };
}
