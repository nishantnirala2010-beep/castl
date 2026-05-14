import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

// specialized error handler as per skill instructions
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  }
  console.error('[FIRESTORE_DEBUG]', JSON.stringify(errInfo, null, 2));
  throw new Error(JSON.stringify(errInfo));
}

// Connectivity Test
async function testConnection() {
  console.log("[FIREBASE_INIT] Testing connection to database:", firebaseConfig.firestoreDatabaseId);
  try {
    const snap = await getDocFromServer(doc(db, 'test', 'connection'));
    console.log("[FIREBASE_INIT] Connectivity check: OK");
  } catch (error: any) {
    console.error("[FIREBASE_INIT] Connectivity check: FAILED", error.message);
    if(error.message?.includes('the client is offline')) {
      console.warn("CRITICAL: Firestore Client is OFFLINE. Check if database exists and network is reachable.");
    }
  }
}
testConnection();
