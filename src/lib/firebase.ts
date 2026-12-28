import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AuditLogEntry, LoadPlanRecord, UserRole } from '../engine/types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const BOOTSTRAP_ADMIN_EMAIL = 'bogorjasaiklan@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export const signInWithGoogle = () => signInWithPopup(auth, googleProvider);
export const logOut = () => signOut(auth);

export interface UserProfileDoc {
  uid: string;
  email: string;
  role: UserRole;
  displayName: string;
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function ensureUserProfile(user: User): Promise<UserProfileDoc> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: String(data.uid),
        email: String(data.email),
        role: (data.role as UserRole) ?? 'LOAD_PLANNER',
        displayName: String(data.displayName || user.displayName || user.email || 'Planner'),
      };
    }

    const defaultRole: UserRole =
      user.email === BOOTSTRAP_ADMIN_EMAIL ? 'ADMIN' : 'LOAD_PLANNER';
    const profile: UserProfileDoc = {
      uid: user.uid,
      email: user.email || 'planner@example.com',
      role: defaultRole,
      displayName: (user.displayName || user.email || 'Logistics Planner').slice(0, 120),
    };

    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveLoadPlanToCloud(
  plan: LoadPlanRecord,
  user: User,
  publishShareLink = true,
): Promise<void> {
  const path = `load_plans/${plan.id}`;
  const ref = doc(db, 'load_plans', plan.id);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await setDoc(
        ref,
        {
          id: plan.id,
          shareCode: existing.data().shareCode || plan.shareCode,
          title: plan.title.slice(0, 160),
          originPort: plan.originPort.slice(0, 100),
          destinationPort: plan.destinationPort.slice(0, 100),
          containerCode: plan.containerCode.slice(0, 32),
          skus: plan.skus.slice(0, 100),
          totalCbm: plan.totalCbm,
          totalWeightKg: plan.totalWeightKg,
          containerCount: Math.max(1, plan.containerCount),
          volumeUtilizationPct: Math.min(100, Math.max(0, plan.volumeUtilizationPct)),
          estimatedCostUsd: plan.estimatedCostUsd ?? 0,
          ownerId: existing.data().ownerId,
          ownerEmail: existing.data().ownerEmail,
          createdAt: existing.data().createdAt,
          updatedAt: serverTimestamp(),
        },
        { merge: false },
      );
    } else {
      await setDoc(ref, {
        id: plan.id,
        shareCode: plan.shareCode,
        title: plan.title.slice(0, 160),
        originPort: plan.originPort.slice(0, 100),
        destinationPort: plan.destinationPort.slice(0, 100),
        containerCode: plan.containerCode.slice(0, 32),
        skus: plan.skus.slice(0, 100),
        totalCbm: plan.totalCbm,
        totalWeightKg: plan.totalWeightKg,
        containerCount: Math.max(1, plan.containerCount),
        volumeUtilizationPct: Math.min(100, Math.max(0, plan.volumeUtilizationPct)),
        estimatedCostUsd: plan.estimatedCostUsd ?? 0,
        ownerId: user.uid,
        ownerEmail: user.email || 'planner@example.com',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (publishShareLink) {
      const shareRef = doc(db, 'shared_plans', plan.shareCode);
      const existingShare = await getDoc(shareRef);
      await setDoc(shareRef, {
        shareCode: plan.shareCode,
        title: plan.title.slice(0, 160),
        originPort: plan.originPort.slice(0, 100),
        destinationPort: plan.destinationPort.slice(0, 100),
        containerCode: plan.containerCode.slice(0, 32),
        skus: plan.skus.slice(0, 100),
        totalCbm: plan.totalCbm,
        totalWeightKg: plan.totalWeightKg,
        containerCount: Math.max(1, plan.containerCount),
        volumeUtilizationPct: Math.min(100, Math.max(0, plan.volumeUtilizationPct)),
        ownerId: existingShare.exists() ? existingShare.data().ownerId : user.uid,
        createdAt: existingShare.exists() ? existingShare.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listUserLoadPlans(
  user: User,
  role: UserRole,
): Promise<LoadPlanRecord[]> {
  const path = 'load_plans';
  try {
    const q =
      role === 'ADMIN' || role === 'FINANCE'
        ? query(collection(db, 'load_plans'), orderBy('updatedAt', 'desc'), limit(50))
        : query(
            collection(db, 'load_plans'),
            where('ownerId', '==', user.uid),
            limit(50),
          );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id),
        shareCode: String(data.shareCode),
        title: String(data.title),
        originPort: String(data.originPort),
        destinationPort: String(data.destinationPort),
        containerCode: String(data.containerCode),
        skus: Array.isArray(data.skus) ? data.skus : [],
        totalCbm: Number(data.totalCbm ?? 0),
        totalWeightKg: Number(data.totalWeightKg ?? 0),
        containerCount: Number(data.containerCount ?? 1),
        volumeUtilizationPct: Number(data.volumeUtilizationPct ?? 0),
        estimatedCostUsd: Number(data.estimatedCostUsd ?? 0),
        ownerId: String(data.ownerId),
        ownerEmail: String(data.ownerEmail),
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCloudLoadPlan(planId: string, shareCode: string): Promise<void> {
  const path = `load_plans/${planId}`;
  try {
    await deleteDoc(doc(db, 'load_plans', planId));
    await deleteDoc(doc(db, 'shared_plans', shareCode)).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchSharedLoadPlan(shareCode: string): Promise<LoadPlanRecord | null> {
  const cleanCode = shareCode.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanCode) return null;
  const path = `shared_plans/${cleanCode}`;
  try {
    const snap = await getDoc(doc(db, 'shared_plans', cleanCode));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: String(data.shareCode),
      shareCode: String(data.shareCode),
      title: String(data.title),
      originPort: String(data.originPort),
      destinationPort: String(data.destinationPort),
      containerCode: String(data.containerCode),
      skus: Array.isArray(data.skus) ? data.skus : [],
      totalCbm: Number(data.totalCbm ?? 0),
      totalWeightKg: Number(data.totalWeightKg ?? 0),
      containerCount: Number(data.containerCount ?? 1),
      volumeUtilizationPct: Number(data.volumeUtilizationPct ?? 0),
      // Freight cost intentionally omitted from public shared records
      ownerId: String(data.ownerId),
      ownerEmail: 'warehouse-share',
      createdAt: toIso(data.createdAt),
      updatedAt: toIso(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function appendAuditLogToCloud(
  entry: Omit<AuditLogEntry, 'timestamp'>,
  user: User,
): Promise<void> {
  const path = `audit_logs/${entry.id}`;
  try {
    await setDoc(doc(db, 'audit_logs', entry.id), {
      id: entry.id,
      planId: entry.planId,
      planTitle: entry.planTitle.slice(0, 160),
      action: entry.action,
      actorUid: user.uid,
      actorEmail: (user.email || entry.actorEmail).slice(0, 200),
      actorRole: entry.actorRole,
      summary: entry.summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listAuditLogsFromCloud(
  user: User,
  role: UserRole,
): Promise<AuditLogEntry[]> {
  const path = 'audit_logs';
  try {
    const q =
      role === 'ADMIN' || role === 'FINANCE'
        ? query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(50))
        : query(
            collection(db, 'audit_logs'),
            where('actorUid', '==', user.uid),
            limit(50),
          );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id),
        planId: String(data.planId),
        planTitle: String(data.planTitle),
        action: data.action as AuditLogEntry['action'],
        actorEmail: String(data.actorEmail),
        actorRole: data.actorRole as UserRole,
        summary: String(data.summary),
        timestamp: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
