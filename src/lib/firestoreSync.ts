import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase.ts';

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
  path: string | null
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

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return VALID_ID_REGEX.test(cleaned) ? cleaned : '';
}

function clampString(raw: string | null | undefined, maxLength: number): string {
  if (!raw) return '';
  return raw.trim().slice(0, maxLength);
}

export async function syncAuthenticatedUserToFirestore(overrides?: {
  displayName?: string | null;
  workspaceName?: string | null;
  marketRegion?: string | null;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;

  const uid = sanitizeFirestoreId(currentUser.uid);
  if (!uid) return;

  const displayName =
    clampString(overrides?.displayName || currentUser.displayName || 'Selvix Builder', 120) ||
    'Selvix Builder';
  const photoURL = clampString(currentUser.photoURL, 512);
  const email = clampString(currentUser.email, 254);

  const profilePath = `users/${uid}`;
  const profileRef = doc(db, 'users', uid);

  let existingProfile: Record<string, unknown> | null = null;
  try {
    const snap = await getDoc(profileRef);
    existingProfile = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  if (!existingProfile) {
    try {
      const payload: Record<string, unknown> = {
        uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(profileRef, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, profilePath);
    }
  } else {
    const nextPhoto = photoURL || (typeof existingProfile.photoURL === 'string' ? existingProfile.photoURL : '');
    const changed =
      existingProfile.displayName !== displayName ||
      (photoURL && existingProfile.photoURL !== nextPhoto);
    if (changed) {
      try {
        const updatePayload: Record<string, unknown> = {
          displayName,
          updatedAt: serverTimestamp(),
        };
        if (nextPhoto) updatePayload.photoURL = clampString(nextPhoto, 512);
        await updateDoc(profileRef, updatePayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, profilePath);
      }
    }
  }

  if (!email || email.length < 3) return;

  const privatePath = `users/${uid}/private/account`;
  const privateRef = doc(db, 'users', uid, 'private', 'account');

  let existingPrivate: Record<string, unknown> | null = null;
  try {
    const snap = await getDoc(privateRef);
    existingPrivate = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, privatePath);
  }

  const workspaceName = clampString(overrides?.workspaceName, 120);
  const marketRegion = clampString(overrides?.marketRegion, 80);

  if (!existingPrivate) {
    try {
      const payload: Record<string, unknown> = {
        uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (workspaceName) payload.workspaceName = workspaceName;
      if (marketRegion) payload.marketRegion = marketRegion;
      await setDoc(privateRef, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, privatePath);
    }
  } else {
    const changed =
      existingPrivate.email !== email ||
      (workspaceName && existingPrivate.workspaceName !== workspaceName) ||
      (marketRegion && existingPrivate.marketRegion !== marketRegion);
    if (changed) {
      try {
        const updatePayload: Record<string, unknown> = {
          email,
          updatedAt: serverTimestamp(),
        };
        if (workspaceName) updatePayload.workspaceName = workspaceName;
        if (marketRegion) updatePayload.marketRegion = marketRegion;
        await updateDoc(privateRef, updatePayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, privatePath);
      }
    }
  }
}

const syncedProjectSignatures = new Map<string, string>();

export async function syncWorkspaceProjectToFirestore(input: {
  id: string;
  name: string;
  description?: string | null;
  status?: 'draft' | 'building' | 'ready' | 'archived';
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;

  const uid = sanitizeFirestoreId(currentUser.uid);
  const projectId = sanitizeFirestoreId(input.id);
  if (!uid || !projectId) return;

  const name = clampString(input.name || 'Untitled Project', 140) || 'Untitled Project';
  const description = clampString(input.description, 600);
  const status = input.status ?? 'ready';
  const cacheKey = `${uid}:${projectId}`;
  const signature = `${name}|${description}|${status}`;
  if (syncedProjectSignatures.get(cacheKey) === signature) {
    return;
  }

  const path = `users/${uid}/projects/${projectId}`;
  const ref = doc(db, 'users', uid, 'projects', projectId);

  let existing: Record<string, unknown> | null = null;
  try {
    const snap = await getDoc(ref);
    existing = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!existing) {
    try {
      const payload: Record<string, unknown> = {
        projectId,
        ownerId: uid,
        name,
        status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (description) payload.description = description;
      await setDoc(ref, payload);
      syncedProjectSignatures.set(cacheKey, signature);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return;
  }

  if (existing.status === 'archived') {
    syncedProjectSignatures.set(cacheKey, signature);
    return;
  }

  const changed =
    existing.name !== name ||
    (description && existing.description !== description) ||
    existing.status !== status;

  if (!changed) {
    syncedProjectSignatures.set(cacheKey, signature);
    return;
  }

  try {
    const updatePayload: Record<string, unknown> = {
      name,
      status,
      updatedAt: serverTimestamp(),
    };
    if (description) updatePayload.description = description;
    await updateDoc(ref, updatePayload);
    syncedProjectSignatures.set(cacheKey, signature);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
