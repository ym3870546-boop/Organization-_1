import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { GovernmentTransaction, Project, Role, UserProfile } from '../types/bunyan';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

function clampStr(val: string | undefined, max: number, fallback = ''): string {
  return (val ?? fallback).slice(0, max);
}

function clampNonEmpty(val: string | undefined, minLen: number, max: number, fallback: string): string {
  const trimmed = (val ?? '').trim();
  const base = trimmed.length >= minLen ? trimmed : fallback;
  return base.slice(0, max);
}

// Removes oversized inline base64 URLs before storing Project doc in Firestore (those live in document_chunks)
export function buildFirestoreProjectPayload(
  project: Project,
  ownerId: string,
  isNew: boolean
): Record<string, unknown> {
  const cleanDocs = (project.documents || []).slice(0, 100).map((d) => ({
    id: d.id,
    name: clampStr(d.name, 200),
    category: d.category,
    mimeType: clampStr(d.mimeType, 120),
    sizeBytes: Number(d.sizeBytes) || 0,
    uploadedAt: clampStr(d.uploadedAt, 40),
    ...(d.manifestId ? { manifestId: d.manifestId } : {}),
  }));

  const cleanSheets = (project.takeoffSheets || []).slice(0, 100).map((s) => ({
    id: s.id,
    code: s.code,
    title: clampStr(s.title, 160),
    titleEn: clampStr(s.titleEn, 160),
    discipline: s.discipline,
    sourceKind: s.sourceKind,
    width: s.width,
    height: s.height,
    pixelsPerMeter: s.pixelsPerMeter,
    scaleLabel: s.scaleLabel,
    calibrated: s.calibrated,
    pageNumber: s.pageNumber,
    rotation: s.rotation,
    ...(s.svgPreset ? { svgPreset: s.svgPreset } : {}),
    ...(s.manifestId ? { manifestId: s.manifestId } : {}),
  }));

  return {
    id: sanitizeId(project.id),
    ownerId: sanitizeId(ownerId),
    ...(project.serialNo !== undefined ? { serialNo: Number(project.serialNo) } : {}),
    ...(project.projectNumber ? { projectNumber: clampStr(project.projectNumber, 64) } : {}),
    code: clampNonEmpty(project.code, 2, 40, 'SHJ-2026'),
    name: clampNonEmpty(project.name, 1, 200, 'مشروع جديد'),
    nameEn: clampNonEmpty(project.nameEn, 1, 200, 'New Project'),
    category: clampStr(project.category, 100, 'المشاريع الإنشائية'),
    ...(project.regionGroup ? { regionGroup: clampStr(project.regionGroup, 160) } : {}),
    projectType: project.projectType,
    status: project.status,
    ...(project.municipalStatusLabel ? { municipalStatusLabel: clampStr(project.municipalStatusLabel, 64) } : {}),
    ownerName: clampStr(project.ownerName, 160),
    ownerPhone: clampStr(project.ownerPhone, 40),
    ownerEmail: clampStr(project.ownerEmail, 160),
    ownerNationalId: clampStr(project.ownerNationalId, 64),
    consultantOffice: clampStr(project.consultantOffice, 200),
    consultantEngineer: clampStr(project.consultantEngineer, 160),
    consultantPhone: clampStr(project.consultantPhone, 40),
    consultantLicenseNo: clampStr(project.consultantLicenseNo, 80),
    residentEngineer: clampStr(project.residentEngineer, 160),
    ...(project.engineerCardNo ? { engineerCardNo: clampStr(project.engineerCardNo, 64) } : {}),
    contractorBranch: clampStr(project.contractorBranch, 160),
    ...(project.contractorLicenseNo ? { contractorLicenseNo: clampStr(project.contractorLicenseNo, 64) } : {}),
    permitNumber: clampStr(project.permitNumber, 80),
    permitDate: clampStr(project.permitDate, 40),
    permitExpiryDate: clampStr(project.permitExpiryDate, 40),
    licensingAuthority: clampStr(project.licensingAuthority, 160),
    ...(project.registryNotes ? { registryNotes: clampStr(project.registryNotes, 500) } : {}),
    approvedBudget: Math.max(0, Number(project.approvedBudget) || 0),
    invoicedAmount: Math.max(0, Number(project.invoicedAmount) || 0),
    paidAmount: Math.max(0, Number(project.paidAmount) || 0),
    retentionPercentage: Math.min(100, Math.max(0, Number(project.retentionPercentage) || 0)),
    actualProgress: Math.min(100, Math.max(0, Number(project.actualProgress) || 0)),
    plannedProgress: Math.min(100, Math.max(0, Number(project.plannedProgress) || 0)),
    phases: (project.phases || []).slice(0, 50),
    paymentMilestones: (project.paymentMilestones || []).slice(0, 50),
    documents: cleanDocs,
    gisData: project.gisData || {},
    bimElements: (project.bimElements || []).slice(0, 500),
    bimCalibration: project.bimCalibration || {},
    takeoffSheets: cleanSheets,
    takeoffMeasurements: (project.takeoffMeasurements || []).slice(0, 500),
    ...(isNew ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  };
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
  preferredRole: Role = 'engineer'
): Promise<UserProfile> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const safeRole: Role = preferredRole === 'admin' ? 'engineer' : preferredRole;
    const profile: UserProfile = {
      uid: safeUid,
      email: clampStr(email, 200),
      displayName: clampStr(displayName || email.split('@')[0], 160),
      role: safeRole,
      companyName: 'Bunyan Engineering Consultancy',
      biometricRegistered: false,
    };
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveUserBiometric(uid: string, profile: UserProfile, biometricRegistered: boolean): Promise<void> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}`;
  try {
    await setDoc(
      doc(db, 'users', safeUid),
      {
        uid: safeUid,
        email: profile.email,
        displayName: profile.displayName,
        role: profile.role,
        companyName: profile.companyName || '',
        biometricRegistered,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveProjectToCloud(project: Project): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = sanitizeId(project.id);
  const path = `projects/${safeId}`;
  try {
    const existing = await getDoc(doc(db, 'projects', safeId));
    const payload = buildFirestoreProjectPayload(project, user.uid, !existing.exists());
    await setDoc(doc(db, 'projects', safeId), payload, { merge: existing.exists() });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchCloudProjectTimestamp(projectId: string): Promise<{
  exists: boolean;
  cloudUpdatedAt: string | null;
  cloudProject?: Project;
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { exists: false, cloudUpdatedAt: null };
  }
  const safeId = sanitizeId(projectId);
  const snap = await getDoc(doc(db, 'projects', safeId));
  if (!snap.exists()) {
    return { exists: false, cloudUpdatedAt: null };
  }
  const data = snap.data() as Record<string, unknown>;
  const rawUpdated = data.updatedAt as
    | { toDate?: () => Date; seconds?: number }
    | string
    | undefined;
  let iso: string | null = null;
  if (typeof rawUpdated === 'string') {
    iso = rawUpdated;
  } else if (rawUpdated && typeof rawUpdated.toDate === 'function') {
    iso = rawUpdated.toDate().toISOString();
  } else if (rawUpdated && typeof rawUpdated.seconds === 'number') {
    iso = new Date(rawUpdated.seconds * 1000).toISOString();
  }
  return {
    exists: true,
    cloudUpdatedAt: iso,
    cloudProject: data as unknown as Project,
  };
}

export async function deleteProjectFromCloud(projectId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = sanitizeId(projectId);
  const path = `projects/${safeId}`;
  try {
    await deleteDoc(doc(db, 'projects', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveTransactionToCloud(
  tx: GovernmentTransaction,
  parentProject?: Project
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = sanitizeId(tx.id);
  const safeProjId = sanitizeId(tx.projectId);
  const path = `government_transactions/${safeId}`;
  try {
    if (parentProject) {
      const parentRef = doc(db, 'projects', safeProjId);
      const parentSnap = await getDoc(parentRef);
      if (!parentSnap.exists()) {
        const parentPayload = buildFirestoreProjectPayload(parentProject, user.uid, true);
        await setDoc(parentRef, parentPayload);
      }
    }

    const existing = await getDoc(doc(db, 'government_transactions', safeId));
    const payload: Record<string, unknown> = {
      id: safeId,
      ownerId: sanitizeId(user.uid),
      projectId: safeProjId,
      authority: tx.authority,
      transactionNumber: clampNonEmpty(tx.transactionNumber, 1, 80, `TX-${safeId}`),
      serviceName: clampNonEmpty(tx.serviceName, 1, 200, 'Municipal Transaction'),
      status: tx.status,
      reviewEngineer: clampStr(tx.reviewEngineer, 160),
      officialPortalUrl: clampStr(tx.officialPortalUrl, 500),
      submissionDate: clampStr(tx.submissionDate, 40),
      notes: clampStr(tx.notes, 1000),
      ...(existing.exists() ? {} : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'government_transactions', safeId), payload, {
      merge: existing.exists(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteTransactionFromCloud(txId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = sanitizeId(txId);
  const path = `government_transactions/${safeId}`;
  try {
    await deleteDoc(doc(db, 'government_transactions', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeToCloudWorkspace(
  uid: string,
  onProjects: (projects: Project[]) => void,
  onTransactions: (txs: GovernmentTransaction[]) => void,
  onError?: (err: Error) => void
): () => void {
  const projectsPath = 'projects';
  const txPath = 'government_transactions';

  const qProj = query(collection(db, projectsPath), where('ownerId', '==', uid));
  const unsubProj = onSnapshot(
    qProj,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as Project);
      onProjects(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, projectsPath);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const qTx = query(collection(db, txPath), where('ownerId', '==', uid));
  const unsubTx = onSnapshot(
    qTx,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as GovernmentTransaction);
      onTransactions(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, txPath);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubProj();
    unsubTx();
  };
}
