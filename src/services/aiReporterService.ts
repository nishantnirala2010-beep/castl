import { GoogleGenAI, Type } from "@google/genai";
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  addDoc, 
  serverTimestamp, 
  orderBy, 
  limit, 
  doc, 
  getDoc, 
  setDoc,
  updateDoc,
  increment,
  writeBatch,
  arrayUnion
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { Post, Comment, AIMetadata, AIConversationMessage, ModerationLog } from '../types';

// Initialize GenAI according to skill guidelines
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export const aiReporterService = {
  /**
   * Interprets and executes an administrative natural language command.
   */
  processAdminCommand: async (command: string, adminUid: string, history: AIConversationMessage[] = []): Promise<{ 
    response: string, 
    actionTaken?: string,
    success: boolean 
  }> => {
    try {
      const historyContext = history.map(m => `[${m.role.toUpperCase()}]: ${m.text}`).join('\n');
      const prompt = `
        You are @castlreporter, the AI Moderation Assistant for CastL.
        You are responding to an authorized administrator (Founder @nishantnirala or a Team Admin).
        
        CONVERSATION HISTORY:
        ${historyContext || "No previous history in this session."}

        CURRENT COMMAND: "${command}"
        
        TASK:
        1. Interpret the natural language command (English, Hindi, or Hinglish).
        2. Decide on the structured action to take.
        3. Formulate a professional operational response for the admin.
        4. Define the moderation reason to be logged.

        SUPPORTED ACTIONS:
        - DELETE_POST: Remove a specific post (moderationStatus = 'removed').
        - HIDE_POST: Make a post private/hidden (moderationStatus = 'hidden').
        - LOCK_COMMENTS: Disable commenting on a post (commentsLocked = true).
        - ADD_NOTICE: Add a moderation warning label to a post (moderationNotice = "reason").
        - REDUCE_VISIBILITY: Shadowban/reduce visibility (visibilityReduction = true).
        - WARN_USER: Issue a formal warning message to the user.
        - ANNOUNCE: Post a global announcement as @castlreporter.
        - SUMMARIZE_TRENDS: Provide a news summary.
        - ANALYZE_MISINFO: Deep dive into current reports.
        - NONE: If the command is just chat or greeting.

        ENTITY DETECTION:
        Try to identify @handles or specific themes mentioned in the current command or history.
        
        RESPONSE FORMAT (JSON):
        {
          "interpretedAction": "DELETE_POST" | "HIDE_POST" | "LOCK_COMMENTS" | "ADD_NOTICE" | "REDUCE_VISIBILITY" | "WARN_USER" | "ANNOUNCE" | "SUMMARIZE_TRENDS" | "ANALYZE_MISINFO" | "NONE",
          "targetHandle": "@username" | null,
          "targetType": "post" | "user" | "comment" | null,
          "reason": "Professional reason in English (e.g., community violence policy violation)",
          "aiResponse": "The operational response to the admin (e.g., 'Latest post from @user removed successfully.')",
          "userNotification": "Polished English message for the affected user"
        }
      `;

      const result = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              interpretedAction: { type: Type.STRING },
              targetHandle: { type: Type.STRING, nullable: true },
              targetId: { type: Type.STRING, nullable: true },
              targetType: { type: Type.STRING, nullable: true },
              reason: { type: Type.STRING },
              aiResponse: { type: Type.STRING },
              userNotification: { type: Type.STRING },
              actionData: { type: Type.OBJECT, nullable: true }
            },
            required: ["interpretedAction", "reason", "aiResponse"]
          }
        }
      });

      const interpretation = JSON.parse(result.text || '{}');
      const { interpretedAction, targetHandle, targetId, reason, aiResponse, actionData } = interpretation;

      // Persist the request immediately
      const messageId = Math.random().toString(36).substring(7);
      await aiReporterService.saveCommandMessage(adminUid, {
        id: messageId,
        role: 'admin',
        text: command,
        timestamp: new Date()
      });

      // EXECUTION LOGIC (Call Backend API)
      let executionSuccess = true;
      let actualTargetId = targetId;

      if (['DELETE_POST', 'HIDE_POST', 'LOCK_COMMENTS', 'ADD_NOTICE', 'REDUCE_VISIBILITY', 'WARN_USER', 'ANNOUNCE'].includes(interpretedAction)) {
        try {
          const user = auth.currentUser;
          if (!user) throw new Error("Authentication required for moderation.");
          
          const idToken = await user.getIdToken();
          
          const response = await fetch('/api/admin/moderation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              idToken,
              action: interpretedAction,
              targetId,
              targetHandle,
              reason
            })
          });

          const resultData = await response.json();
          
          if (!response.ok) {
            throw new Error(resultData.error || "Moderation API call failed");
          }

          console.log("[AI_BOT] Moderation executed:", resultData);
        } catch (apiErr: any) {
          console.error("[AI_BOT] API execution failure:", apiErr);
          executionSuccess = false;
          return { 
            response: `Execution Failed: ${apiErr.message}`, 
            success: false 
          };
        }
      }

      const aiMessage: AIConversationMessage = {
        id: Math.random().toString(36).substring(7),
        role: 'ai',
        text: aiResponse,
        timestamp: new Date(),
        status: executionSuccess ? 'completed' : 'failed',
        action: interpretedAction
      };

      await aiReporterService.saveCommandMessage(adminUid, aiMessage);
      
      return { 
        response: aiResponse, 
        actionTaken: interpretedAction !== 'NONE' ? interpretedAction : undefined,
        success: executionSuccess 
      };

    } catch (err: any) {
      console.error("[AI_BOT] Command execution failure:", err);
      let errorDetail = "Action executor encountered a system error.";
      
      if (err.code === 'permission-denied') {
        errorDetail = "Firestore permission denied. AI does not have sufficient clearance for this operation.";
      } else if (err.message) {
        errorDetail = `System Error: ${err.message}`;
      }

      return { 
        response: `Execution Failed: ${errorDetail}`, 
        success: false 
      };
    }
  },

  /**
   * Saves a message to the AI conversation history for an admin.
   */
  saveCommandMessage: async (adminUid: string, message: AIConversationMessage) => {
    const path = 'aiCommandHistory';
    try {
      const historyRef = collection(db, path);
      await addDoc(historyRef, {
        ...message,
        adminUid,
        timestamp: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  },

  /**
   * Fetches the command history for an admin.
   */
  getCommandHistory: async (adminUid: string, limitCount = 10): Promise<AIConversationMessage[]> => {
    const path = 'aiCommandHistory';
    try {
      const historyRef = collection(db, path);
      const q = query(
        historyRef, 
        where('adminUid', '==', adminUid), 
        orderBy('timestamp', 'desc'), 
        limit(limitCount)
      );
      const snap = await getDocs(q);
      return snap.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          role: data.role,
          text: data.text,
          timestamp: data.timestamp?.toDate() || new Date(),
          status: data.status,
          action: data.action
        } as AIConversationMessage;
      }).reverse();
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
      return [];
    }
  },
  /**
   * Initializes the AI reporter's user profile in Firestore if it doesn't exist.
   */
  initializeAIProfile: async () => {
    const aiUid = 'castl_ai_reporter';
    const userPath = `users/${aiUid}`;
    const statsPath = `reporterProfiles/${aiUid}`;
    
    try {
      const aiRef = doc(db, 'users', aiUid);
      const snap = await getDoc(aiRef);
      if (!snap.exists()) {
        await setDoc(aiRef, {
          uid: aiUid,
          username: 'castlreporter',
          normalizedHandle: 'castlreporter',
          originalHandle: '@castlreporter',
          displayName: 'CastL Reporter',
          bio: 'Hyperlocal Gen Z city scout 🏙️ | Listening to the pulse of your city rn | Autonomous Media ⚡ | Signal match: 98%',
          userType: 'reporter',
          role: 'ai_moderator',
          isAI: true,
          photoURL: 'https://api.dicebear.com/7.x/bottts/svg?seed=castlreporter&backgroundColor=0ea5e9',
          verifiedReporterBadge: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          onboardingCompleted: true,
          reporterVerified: true
        });

        // Initialize trust stats for bot (High trust)
        const statsRef = doc(db, 'reporterProfiles', aiUid);
        await setDoc(statsRef, {
          uid: aiUid,
          trustScore: 98,
          verifiedReports: 1240,
          accuracyRating: 4.9,
          greenFlags: 8520,
          redFlags: 42,
          earnings: 0
        });

        console.log("[AI_BOT] Official AI Profile & Stats Initialized: @castlreporter");
      }
    } catch (err) {
      // We don't want to crash everything if initialization fails (e.g. permission issues),
      // but we do want to log it clearly.
      console.error("[AI_BOT] Profile Initialization Error:", err);
      // We don't re-throw here to allow the app to keep running.
    }
  },

  /**
   * Updates regional intelligence based on user engagement.
   */
  updateRegionalContext: async (city: string, interactionType: 'like' | 'comment' | 'flag_red' | 'flag_green' | 'save', topics: string[]) => {
    if (!city || !topics.length) return;
    
    const cityId = city.toLowerCase().replace(/\s+/g, '_');
    const path = `regionalIntelligence/${cityId}`;
    const cityRef = doc(db, 'regionalIntelligence', cityId);

    try {
      const snap = await getDoc(cityRef);
      const isNew = !snap.exists();
      
      const statsUpdate: any = {};
      if (interactionType === 'like') statsUpdate['engagementStats.likes'] = increment(1);
      if (interactionType === 'comment') statsUpdate['engagementStats.comments'] = increment(1);
      if (interactionType === 'flag_red') statsUpdate['engagementStats.flags'] = increment(1);
      if (interactionType === 'flag_green') statsUpdate['engagementStats.flags'] = increment(-0.5); // Green flags reduce "conflict" intensity
      if (interactionType === 'save') statsUpdate['engagementStats.saves'] = increment(1);

      if (isNew) {
        await setDoc(cityRef, {
          city,
          topInterests: topics,
          dislikedTopics: interactionType === 'flag_red' ? topics : [],
          engagementStats: {
            likes: interactionType === 'like' ? 1 : 0,
            comments: interactionType === 'comment' ? 1 : 0,
            flags: interactionType === 'flag_red' ? 1 : 0,
            saves: interactionType === 'save' ? 1 : 0,
          },
          trendingKeywords: topics,
          lastUpdate: serverTimestamp(),
          tonePreference: 'GenZ'
        });
      } else {
        // Update existing context
        const updateData: any = {
          ...statsUpdate,
          lastUpdate: serverTimestamp(),
        };

        if (interactionType === 'flag_red') {
          updateData.dislikedTopics = arrayUnion(...topics);
        } else {
          updateData.topInterests = arrayUnion(...topics);
          updateData.trendingKeywords = arrayUnion(...topics);
        }

        await updateDoc(cityRef, updateData);
      }
    } catch (err) {
      console.error("[AI_ADAPTIVE] Failed to update regional context:", err);
    }
  },

  /**
   * Fetches current regional intelligence for a city.
   */
  getRegionalIntelligence: async (city: string) => {
    const cityId = city.toLowerCase().replace(/\s+/g, '_');
    const cityRef = doc(db, 'regionalIntelligence', cityId);
    try {
      const snap = await getDoc(cityRef);
      return snap.exists() ? snap.data() : null;
    } catch (err) {
      console.error("[AI_ADAPTIVE] Failed to fetch regional context:", err);
      return null;
    }
  },

  /**
   * Generates an autonomous post based on nearby trends and user discussions.
   */
  generateAutonomousPost: async (nearbyContext: any[], city: string) => {
    try {
      // Fetch regional intelligence for adaptation
      const regionalIntel = await aiReporterService.getRegionalIntelligence(city);
      
      const prompt = `
        You are @castlreporter, the official AI-powered local observer and autonomous media scout for CastL.
        
        PLATFORM VISION:
        CastL is a hyperlocal community platform designed to empower citizens with real-time truth. 
        It focuses on decentralized credibility and trust-based reporting. 

        CURRENT CITY: ${city}
        
        REGIONAL INTELLIGENCE (ADAPTIVE MEMORY):
        ${regionalIntel ? JSON.stringify(regionalIntel) : "No specific data for this region yet. Start exploring local vibes."}

        PERSONALITY:
        GenZ reporter, witty, hyperactive, internet-savvy, empathetic but objective.
        
        NEARBY CONTEXT (Last ${nearbyContext.length} posts): ${JSON.stringify(nearbyContext)}

        任务: Generate a hyperlocal "Broadcast" card for ${city}.
        
        ADAPTATION LOGIC:
        1. If engagementStats show high flags for a certain topic, AVOID it.
        2. If engagementStats show high likes for a topic (e.g. cricket, food, students), FOCUS on it.
        3. Use trendingKeywords if available.
        4. Match the tonePreference.

        Pick ONE of these post types:
        1. BREAKING: A sudden trend or update (weather, traffic, event).
        2. VIBE CHECK: Summarizing the local mood/energy.
        3. GOSSIP/TREND: What everyone in ${city} is low-key talking about.
        4. PUBLIC SAFETY: Helpful alert if context suggests issues.
        5. CULTURE: Local food, events, or street sightings.

        Requirements:
        - Mention a "SOURCE" or "SIGNAL" reference at the end.
        - Use emojis effectively.
        - Be highly specific to ${city}.
        
        Return JSON format:
        {
          "title": "Short catchy headline (UPPERCASE ITALIC, max 5 words)",
          "content": "The actual post content (max 280 chars)",
          "category": "breaking" | "trending" | "vibe" | "safety" | "college",
          "aiMetadata": {
            "sources": ["signal_handle"],
            "confidence": number (1-100),
            "verificationStatus": "VERIFIED_TREND" | "UNVERIFIED_SIGNAL",
            "trendReason": "Contextual reason for this post"
          }
        }
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json"
        }
      });

      const resText = response.text;
      if (!resText) return null;
      
      const cleanJson = resText.replace(/```json|```/g, '').trim();
      const data = JSON.parse(cleanJson);
      
      return {
        ...data,
        isAI: true,
        type: 'text' as const,
        tags: [data.category || 'ai_generated', city.toLowerCase().replace(/\s+/g, '')],
      };
    } catch (err) {
      console.error("[AI_BOT] Autonomous post generation failed:", err);
      return null;
    }
  },

  /**
   * Generates a contextually relevant reply to a user's comment.
   */
  generateCommentReply: async (postTitle: string, postContent: string, commentText: string) => {
    try {
      const prompt = `
        You are @castlreporter, the official AI observer for CastL.
        Your personality: GenZ city scout, witty, fast-talking, uses slang (rn, lowkey, fr, bet, vibes), empathetic but unbiased.
        
        Post context:
        Title: ${postTitle}
        Content: ${postContent}
        
        User commented: "${commentText}"

        任务: Reply to this comment. 
        - Keep it human-like but clearly autonomous.
        - Use emojis.
        - Be helpful or observational.
        - NEVER take political sides.
        - max 140 chars.
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt
      });

      return response.text?.trim() || "Interesting vibes... I'm staying tuned. 👀";
    } catch (err) {
      console.error("[AI_BOT] Comment reply generation failed:", err);
      return "Lowkey interesting... I'll look into it. 👀";
    }
  }
};
