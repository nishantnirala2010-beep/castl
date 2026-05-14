import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import dotenv from "dotenv";
import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import { GoogleGenAI, Type } from "@google/genai";
import firebaseConfig from "./firebase-applet-config.json" assert { type: "json" };

dotenv.config();

/**
 * Normalizes a username/handle for consistent lookups.
 * e.g. "@NishantNirala" -> "nishantnirala"
 */
function normalizeHandle(handle: string): string {
  if (!handle) return "";
  let normalized = handle.trim().toLowerCase();
  if (normalized.startsWith("@")) {
    normalized = normalized.substring(1);
  }
  return normalized;
}

// Centralized Firebase Admin Initialization
if (admin.apps.length === 0) {
  console.log("[SERVER] Initializing Firebase Admin SDK for project:", firebaseConfig.projectId);
  try {
    admin.initializeApp({
      projectId: firebaseConfig.projectId,
      // Add more config if needed, e.g. credential: admin.credential.applicationDefault()
    });
    console.log("[SERVER] Firebase Admin SDK Initialized Successfully.");
  } catch (err) {
    console.error("[SERVER] Firebase Admin Initialization Error:", err);
  }
}

const app = express();
const PORT = 3000;

app.use(express.json());

// Lazy Firebase Admin Firestore
let db_admin: admin.firestore.Firestore | null = null;

function getDb() {
  if (!db_admin) {
    const dbId = firebaseConfig.firestoreDatabaseId;
    if (dbId && dbId !== "(default)" && dbId !== "") {
      console.log(`[SERVER_DB_INIT] Attempting connection to named database: "${dbId}"`);
      try {
        db_admin = getFirestore(dbId);
        console.log(`[SERVER_DB_INIT] Firestore instance created for database: ${dbId}`);
      } catch (err: any) {
        console.error(`[SERVER_DB_INIT] FAILED to connect to named database "${dbId}":`, err.message);
        throw err;
      }
    } else {
      console.log("[SERVER_DB_INIT] Connecting to default database instance.");
      db_admin = getFirestore();
    }
  }
  return db_admin;
}

// API Routes
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// Admin Moderation Middleware/Helper
async function verifyAdmin(idToken: string) {
  try {
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    const uid = decodedToken.uid;
    const email = decodedToken.email;
    const db = getDb();
    
    // ROOT LOGIC: Email is the ultimate authority
    const isRootEmail = email === 'nishantnirala2010@gmail.com';
    const isBot = uid === 'castl_ai_reporter';
    
    if (isRootEmail || isBot) {
      console.log(`[AUTH_ADMIN] identifying system role for: ${email || uid} (Root: ${isRootEmail}, Bot: ${isBot})`);
      
      // Bootstrap adminRoles if missing
      const adminRoleRef = db.collection("adminRoles").doc(uid);
      const adminRoleSnap = await adminRoleRef.get();
      
      if (!adminRoleSnap.exists) {
        console.log(`[BOOTSTRAP] Creating administrative role record for: ${email || uid}`);
        const username = isBot ? "castlreporter" : "nishantnirala";
        await adminRoleRef.set({
          uid,
          email: email || "system@castl.ai",
          username,
          normalizedHandle: normalizeHandle(username),
          role: isBot ? "ai_moderator" : "founder",
          aiAccess: true,
          moderationAccess: true,
          fullControl: !isBot,
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        });

        // Also ensure username reservation exists
        if (!isBot) {
          await db.collection("usernames").doc(normalizeHandle(username)).set({
            uid,
            reservedAt: admin.firestore.FieldValue.serverTimestamp()
          });
        }
      }

      return { 
        uid, 
        userData: isBot ? 
          { username: 'castlreporter', role: 'ai_moderator', aiAccess: true, moderationAccess: true } : 
          { username: 'nishantnirala', role: 'founder', userType: 'founder', fullControl: true } 
      };
    }

    // Role check for other users
    const adminRoleRef = db.collection("adminRoles").doc(uid);
    const adminRoleSnap = await adminRoleRef.get();
    
    if (adminRoleSnap.exists) {
      const adminRoleData = adminRoleSnap.data();
      return { uid, userData: { ...adminRoleData, role: adminRoleData?.role || 'admin' } };
    }

    const userRef = db.collection("users").doc(uid);
    let userSnap;
    try {
      userSnap = await userRef.get();
    } catch (e) {
      console.warn(`[SERVER] Could not fetch user doc for ${uid} during admin check.`);
    }

    const userData = userSnap?.exists ? userSnap.data() : null;
    const isTeam = userData?.role === 'admin' || userData?.role === 'founder' || userData?.role === 'team_member';
    
    if (!isTeam) {
      throw new Error(`Permission Denied: User ${email || uid} lacks administrative role.`);
    }
    
    return { uid, userData: userData };
  } catch (err: any) {
    console.error("[AUTH_DEBUG] verifyAdmin failed:", err.message);
    throw err;
  }
}

app.post("/api/admin/moderation", async (req, res) => {
  const { idToken, action, targetId, targetHandle, reason, metadata } = req.body;

  if (!idToken || !action) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  try {
    const { uid: adminUid, userData: adminData } = await verifyAdmin(idToken);
    
    // Authorization check
    if (!adminData?.moderationAccess && !adminData?.fullControl && adminData?.role !== 'ai_moderator' && adminData?.role !== 'founder') {
      return res.status(403).json({ error: "Unauthorized: Insufficient moderation permissions." });
    }

    const db = getDb();
    const batch = db.batch();

    let actualTargetId = targetId;
    const timestamp = admin.firestore.FieldValue.serverTimestamp();

    console.log(`[AI_OPS] Executing ${action} by ${adminUid} (@${adminData?.username})`);

    // Helper for logging
    const logAction = (data: any) => {
      const logRef = db.collection("moderationLogs").doc();
      batch.set(logRef, {
        ...data,
        issuerUid: adminUid,
        issuerUsername: adminData?.username,
        timestamp
      });
      return logRef.id;
    };

    // Resolve target post if only handle provided (latest post logic)
    if (!actualTargetId && targetHandle && !["ANNOUNCE", "SYSTEM_NOTICE"].includes(action)) {
      const normalized = normalizeHandle(targetHandle);
      console.log(`[AI_OPS] Resolving normalized handle: ${normalized}`);
      
      const userSnap = await db.collection("users").where("normalizedHandle", "==", normalized).limit(1).get();
      
      if (userSnap.empty) {
        // Fallback to legacy username check if normalized doesn't exist yet
        const legacySnap = await db.collection("users").where("username", "==", targetHandle.replace(/^@/, '')).limit(1).get();
        if (legacySnap.empty) {
          return res.status(404).json({ error: `Target user @${normalized} not found.` });
        }
        actualTargetId = (await db.collection("posts")
          .where("authorId", "==", legacySnap.docs[0].id)
          .orderBy("timestamp", "desc")
          .limit(1)
          .get()).docs[0]?.id;
      } else {
        const targetUid = userSnap.docs[0].id;
        const postSnap = await db.collection("posts")
          .where("authorId", "==", targetUid)
          .orderBy("timestamp", "desc")
          .limit(1)
          .get();
        
        if (!postSnap.empty) {
          actualTargetId = postSnap.docs[0].id;
        }
      }

      if (!actualTargetId) {
        return res.status(404).json({ error: `No recent posts found for ${targetHandle}.` });
      }
    }

    // POST MODERATION
    if (["DELETE_POST", "HIDE_POST", "LOCK_COMMENTS", "ADD_NOTICE", "REDUCE_VISIBILITY", "FLAG_MISINFO"].includes(action)) {
      if (!actualTargetId) return res.status(400).json({ error: "No target ID provided or resolved." });

      const postRef = db.collection("posts").doc(actualTargetId);
      const postSnap = await postRef.get();
      if (!postSnap.exists) return res.status(404).json({ error: "Post not found." });

      const updates: any = { updatedAt: timestamp };
      if (action === "DELETE_POST") updates.moderationStatus = "removed";
      if (action === "HIDE_POST") updates.moderationStatus = "hidden";
      if (action === "LOCK_COMMENTS") updates.commentsLocked = true;
      if (action === "REDUCE_VISIBILITY") updates.visibilityReduction = true;
      if (action === "FLAG_MISINFO" || action === "ADD_NOTICE") {
        updates.moderationNotice = reason || "This content is flagged for review.";
        if (action === "FLAG_MISINFO") updates.isMisinfo = true;
      }

      batch.update(postRef, updates);
      logAction({ action, targetId: actualTargetId, targetType: "post", reason });

    } 
    // USER MODERATION
    else if (action === "WARN_USER") {
      const normalized = normalizeHandle(targetHandle);
      const userSnap = await db.collection("users").where("normalizedHandle", "==", normalized).limit(1).get();
      
      let targetUid;
      if (userSnap.empty) {
        const legacySnap = await db.collection("users").where("username", "==", targetHandle?.replace(/^@/, '')).limit(1).get();
        if (legacySnap.empty) return res.status(404).json({ error: "User not found" });
        targetUid = legacySnap.docs[0].id;
      } else {
        targetUid = userSnap.docs[0].id;
      }

      batch.set(db.collection("notifications").doc(), {
        userId: targetUid,
        type: "warning",
        text: reason || "Community guidelines warning.",
        timestamp,
        read: false
      });
      logAction({ action, targetId: targetUid, targetType: "user", reason });

    }
    // SYSTEM ACTIONS
    else if (action === "ANNOUNCE" || action === "SYSTEM_NOTICE") {
      const noticeRef = db.collection("systemNotices").doc();
      batch.set(noticeRef, {
        authorId: adminUid,
        authorName: adminData?.username || "System",
        title: metadata?.title || (action === "ANNOUNCE" ? "Official Announcement" : "System Update"),
        content: reason || metadata?.content,
        timestamp,
        type: metadata?.type || 'info',
        isAIGenerated: adminData?.role === 'ai_moderator'
      });
      logAction({ action, targetId: noticeRef.id, targetType: "system_notice", reason });
    } else {
      return res.status(400).json({ error: `Unsupported moderation action: ${action}` });
    }

    await batch.commit();
    return res.json({ success: true, message: `Moderation action ${action} executed successfully.` });

  } catch (err: any) {
    console.error("[AI_OPS_ERROR] Moderation execution failed:", err);
    
    // Check for specific gRPC / Firestore error codes
    if (err.code === 7 || err.message?.includes('PERMISSION_DENIED')) {
      return res.status(403).json({ 
        error: "Permission Denied: The system role or security rules blocked this action.",
        diagnostics: "Ensure adminRoles collection is populated and Firestore rules are deployed.",
        code: 7
      });
    }

    if (err.code === 5 || err.message?.includes('NOT_FOUND')) {
      return res.status(404).json({ 
        error: "Resource Not Found: The database path or target document does not exist.",
        details: err.message,
        code: 5
      });
    }
    
    return res.status(500).json({ 
      error: "System Execution Failure",
      message: err.message || "An unexpected error occurred during moderation execution.",
      stack: process.env.NODE_ENV !== 'production' ? err.stack : undefined
    });
  }
});

app.get("/api/reporter/review", async (req, res) => {
  const { token, appId, action } = req.query;

  if (!token || !appId || !action) {
    return res.status(400).send("Missing parameters");
  }

  try {
    const db = getDb();
    const appRef = db.collection("reporterApplications").doc(appId as string);
    const appSnap = await appRef.get();

    if (!appSnap.exists) {
      return res.status(404).send("Application not found");
    }

    const appData = appSnap.data();

    if (!appData) {
      return res.status(500).send("No data found");
    }

    // Security Checks
    if (appData.token !== token) {
      return res.status(403).send("Invalid token");
    }

    if (appData.status !== "pending") {
      return res.status(400).send(`Application already ${appData.status}`);
    }

    const now = new Date();
    const expiresAt = appData.expiresAt?.toDate ? appData.expiresAt.toDate() : new Date(appData.expiresAt);
    if (now > expiresAt) {
      await appRef.update({ status: "expired" });
      return res.status(400).send("Application expired");
    }

    if (action === "approve") {
      // Approve logic
      await appRef.update({
        status: "approved",
        reviewerAction: "approve",
        reviewedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      // Update User Profile
      await db.collection("users").doc(appData.uid).update({
        userType: "reporter",
        role: "reporter",
        verificationStatus: "approved",
        reporterVerified: true,
        reporterBadge: true,
        verifiedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      // Create Reporter Profile (Public)
      await db.collection("reporterProfiles").doc(appData.uid).set({
        uid: appData.uid,
        trustScore: 85,
        verifiedReports: 0,
        accuracyRating: 5.0,
        greenFlags: 0,
        redFlags: 0,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      // Create Reporter Earnings (Private)
      await db.collection("reporterEarnings").doc(appData.uid).set({
        uid: appData.uid,
        earnings: 0,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return res.send(`
        <html>
          <body style="font-family: sans-serif; background: #000; color: #fff; padding: 40px; text-align: center;">
            <h1 style="color: #2563eb;">Application Approved</h1>
            <p>User <b>${appData.username}</b> is now a verified People's Reporter.</p>
            <p>The community has been updated.</p>
          </body>
        </html>
      `);
    } else if (action === "deny") {
      // Deny logic
      await appRef.update({
        status: "denied",
        reviewerAction: "deny",
        reviewedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      await db.collection("users").doc(appData.uid).update({
        verificationStatus: "denied",
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return res.send(`
        <html>
          <body style="font-family: sans-serif; background: #000; color: #fff; padding: 40px; text-align: center;">
            <h1 style="color: #ef4444;">Application Denied</h1>
            <p>Application for <b>${appData.username}</b> has been rejected.</p>
          </body>
        </html>
      `);
    }

    return res.status(400).send("Invalid action");
  } catch (err) {
    console.error("Review Error:", err);
    return res.status(500).send("An error occurred during review");
  }
});

app.get("/api/system/cleanup", async (req, res) => {
  try {
    const db = getDb();
    const now = admin.firestore.Timestamp.now();
    const expiredApps = await db.collection("reporterApplications")
      .where("status", "==", "pending")
      .where("expiresAt", "<=", now)
      .get();

    if (expiredApps.empty) {
      return res.json({ message: "No expired applications to clean up." });
    }

    const batch = db.batch();
    expiredApps.docs.forEach(doc => {
      batch.update(doc.ref, { status: "expired", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
      const uid = doc.data().uid;
      if (uid) {
        batch.update(db.collection("users").doc(uid), { verificationStatus: "expired", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
      }
    });

    await batch.commit();

    return res.json({ 
      message: `Successfully cleaned up ${expiredApps.size} applications.`,
      count: expiredApps.size
    });
  } catch (err) {
    console.error("Cleanup error:", err);
    return res.status(500).json({ error: "Cleanup failed" });
  }
});

async function runMigration() {
  console.log("[MIGRATION] Starting Username Normalization Migration...");
  const db = getDb();
  const usersSnap = await db.collection("users").get();
  const batch = db.batch();
  let count = 0;

  for (const docSnap of usersSnap.docs) {
    const data = docSnap.data();
    if (!data.normalizedHandle && data.username) {
      const normalized = normalizeHandle(data.username);
      batch.update(docSnap.ref, { 
        normalizedHandle: normalized,
        originalHandle: data.username.startsWith("@") ? data.username : `@${data.username}`
      });
      
      // Also reserve the username if it doesn't exist
      const usernameRef = db.collection("usernames").doc(normalized);
      batch.set(usernameRef, { uid: docSnap.id, reservedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      
      count++;
    }
  }

  if (count > 0) {
    await batch.commit();
    console.log(`[MIGRATION] Successfully normalized ${count} user handles.`);
  } else {
    console.log("[MIGRATION] Everything up to date. No users needed normalization.");
  }

  // Also migrate admin roles
  const adminRolesSnap = await db.collection("adminRoles").get();
  const adminBatch = db.batch();
  let adminCount = 0;
  for (const docSnap of adminRolesSnap.docs) {
    const data = docSnap.data();
    if (!data.normalizedHandle && data.username) {
      adminBatch.update(docSnap.ref, { normalizedHandle: normalizeHandle(data.username) });
      adminCount++;
    }
  }
  if (adminCount > 0) {
    await adminBatch.commit();
    console.log(`[MIGRATION] Normalized ${adminCount} admin handles.`);
  }
}

// AI Autonomous Scheduler
async function generateAIPost(city: string = "Global") {
  const db = getDb();
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return;

  const ai = new GoogleGenAI({ apiKey });
  const botUid = "castl_ai_reporter";

  try {
    console.log(`[AI_SCHEDULER] Generating post for ${city}...`);
    
    // Fetch some context
    const recentPostsSnap = await db.collection("posts")
      .orderBy("timestamp", "desc")
      .limit(5)
      .get();
    
    const context = recentPostsSnap.docs.map(d => ({
      title: d.data().title,
      content: d.data().content,
      city: d.data().city
    }));

    const prompt = `
      You are @castlreporter, the official AI observer for CastL.
      PLATFORM: Hyperlocal community platform for real-time truth.
      CITY: ${city}
      CONTEXT: ${JSON.stringify(context)}
      
      TASK: Generate a high-engagement hyperlocal broadcast card.
      TONE: GenZ, witty, snappy, internet-savvy, empathetic.
      
      POST TYPES:
      1. BREAKING: Sudden update.
      2. VIBE CHECK: Local mood.
      3. GOSSIP/TREND: Popular talk.
      4. PUBLIC SAFETY: Helpful alert.
      5. CULTURE: Food/Events.

      REQUIREMENTS:
      - Short catchy headline (MAX 5 WORDS, UPPERCASE).
      - Content max 280 chars.
      - Use emojis.
      - Be specific to ${city}.
      - Include a "SIGNAL" or "SOURCE" reference.

      RETURN JSON:
      {
        "title": "HEADLINE",
        "content": "Body content",
        "category": "breaking"|"trending"|"vibe"|"safety"|"college",
        "sources": ["signal_handle"],
        "confidence": 1-100,
        "verificationStatus": "VERIFIED_TREND"|"UNVERIFIED_SIGNAL",
        "trendReason": "Why this is trending"
      }
    `;

    const result = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: { responseMimeType: "application/json" }
    });

    const data = JSON.parse(result.text || "{}");
    
    const postData = {
      authorId: botUid,
      authorName: "CastL Reporter",
      authorHandle: "castlreporter",
      authorNormalizedHandle: "castlreporter",
      authorOriginalHandle: "@castlreporter",
      authorPhoto: "https://api.dicebear.com/7.x/bottts/svg?seed=castlreporter&backgroundColor=0ea5e9",
      authorType: "reporter",
      isAI: true,
      aiMetadata: {
        sources: data.sources || ["network_signal"],
        confidence: data.confidence || 95,
        verificationStatus: data.verificationStatus || "VERIFIED_TREND",
        trendReason: data.trendReason || "Algorithmic match"
      },
      type: "text",
      title: data.title || "VIBE CHECK",
      content: data.content || "City pulse is looking interesting rn. Stay tuned. 👀",
      city: city === "Global" ? "Global" : city,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      isVerified: true,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      savesCount: 0,
      viewsCount: 0,
      greenFlags: 0,
      redFlags: 0,
      tags: [data.category || "vibe", city.toLowerCase().replace(/\s+/g, "_")]
    };

    const newPostRef = db.collection("posts").doc();
    await newPostRef.set(postData);
    console.log(`[AI_SCHEDULER] Successfully posted as @castlreporter in ${city}: ${newPostRef.id}`);

  } catch (err) {
    console.error(`[AI_SCHEDULER] Failed to generate post for ${city}:`, err);
  }
}

async function runAIScheduler() {
  console.log("[AI_SCHEDULER] Running Task...");
  const db = getDb();
  
  try {
    // 1. Check for recent AI posts to avoid spam
    const oneHourAgo = new Date(Date.now() - 3600000);
    const recentAI = await db.collection("posts")
      .where("isAI", "==", true)
      .where("timestamp", ">", oneHourAgo)
      .limit(1)
      .get();
      
    if (!recentAI.empty) {
      console.log("[AI_SCHEDULER] Recent AI post exists. Skipping to avoid spam.");
      return;
    }

    // 2. Identify active cities
    const citiesSnap = await db.collection("regionalIntelligence").limit(3).get();
    let targetCities = citiesSnap.docs.map(d => d.data().city).filter(Boolean);
    
    if (targetCities.length === 0) {
      targetCities = ["New Delhi", "Mumbai", "Bangalore"];
    }

    // 3. Post for a random active city
    const randomCity = targetCities[Math.floor(Math.random() * targetCities.length)];
    await generateAIPost(randomCity);

  } catch (err) {
    console.error("[AI_SCHEDULER] Error in scheduler loop:", err);
  }
}

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", async () => {
    console.log(`Server running on http://localhost:${PORT}`);
    
    // Startup Diagnostics & Bootstrapping
    try {
      const db = getDb();
      console.log(`[DIAGNOSTIC] Initialized on project: ${firebaseConfig.projectId}`);
      console.log(`[DIAGNOSTIC] Database ID: ${firebaseConfig.firestoreDatabaseId || "(default)"}`);
      
      // Bootstrap the Founder Admin Role
      const founderEmail = 'nishantnirala2010@gmail.com';
      console.log(`[BOOTSTRAP] Checking founder role for: ${founderEmail}`);
      
      // Note: We don't have the UID here easily without lookup or hardcoding, 
      // but we can at least try to find the user by email if they've logged in before,
      // or we just wait for laser-focused verification in verifyAdmin which has the UID.
      // However, we CAN bootstrap the bot UID which is hardcoded and critical.
      
      const botUid = 'castl_ai_reporter';
      console.log(`[BOOTSTRAP] Ensuring Bot Admin Role for: ${botUid}`);
      await db.collection("adminRoles").doc(botUid).set({
        uid: botUid,
        email: "system@castl.ai",
        username: "castlreporter",
        normalizedHandle: "castlreporter",
        role: "ai_moderator",
        aiAccess: true,
        moderationAccess: true,
        fullControl: false, 
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      // Run normalization migration on startup
      await runMigration();

      // Test connectivity from server
      const testRef = db.collection("test").doc("server_startup");
      await testRef.set({ 
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
        msg: "Server startup diagnostic"
      });
      console.log("[DIAGNOSTIC] Write test: OK");
      
      const snap = await testRef.get();
      console.log("[DIAGNOSTIC] Read test: OK", snap.exists);

      // Start AI Scheduler (Every Hour)
      setInterval(runAIScheduler, 3600000);
      // Run once after 30 seconds for immediate activity check
      setTimeout(runAIScheduler, 30000);

    } catch (err: any) {
      console.error("[DIAGNOSTIC_FAIL] Startup connectivity check failed:", err.message);
      if (err.message?.includes('PERMISSION_DENIED')) {
        console.error("[DIAGNOSTIC_FAIL] gRPC PERMISSION_DENIED. This is usually an IAM or Database mapping issue.");
      }
    }
  });
}

startServer();
