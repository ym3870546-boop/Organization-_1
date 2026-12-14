import React, { useState } from 'react';
import { Fingerprint, LogIn, LogOut, ShieldCheck, X } from 'lucide-react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../services/firebase';
import { saveUserBiometric } from '../services/firestoreSync';
import { Language, Role, UserProfile } from '../types/bunyan';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  userProfile: UserProfile | null;
  onProfileUpdate: (profile: UserProfile | null) => void;
  onRoleChangeLocal: (role: Role) => void;
  currentRole: Role;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  lang,
  userProfile,
  onProfileUpdate,
  onRoleChangeLocal,
  currentRole,
}) => {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bioMsg, setBioMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const isAr = lang === 'ar';

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut(auth);
      onProfileUpdate(null);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleBiometricToggle = async () => {
    if (!userProfile) {
      setBioMsg(
        isAr
          ? 'قم بتسجيل الدخول السحابي أولاً لتفعيل البصمة البيومترية.'
          : 'Sign in with Google first to bind biometric credential.'
      );
      return;
    }
    setBusy(true);
    setBioMsg(null);
    try {
      const nextState = !userProfile.biometricRegistered;
      await saveUserBiometric(userProfile.uid, userProfile, nextState);
      onProfileUpdate({ ...userProfile, biometricRegistered: nextState });
      setBioMsg(
        nextState
          ? isAr
            ? 'تم تسجيل التوثيق البيومتري بنجاح.'
            : 'Biometric authentication flag registered.'
          : isAr
            ? 'تم إلغاء ربط البصمة.'
            : 'Biometric flag disabled.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B18]/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md holo-card rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-sky-600 dark:text-[#00F0FF]" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isAr ? 'الهوية الهندسية والمزامنة السحابية' : 'Engineering Identity & Cloud Auth'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {userProfile ? (
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {userProfile.displayName}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {userProfile.email} · {userProfile.role.toUpperCase()}
              </div>
              <div className="text-xs text-emerald-600 dark:text-emerald-400">
                {isAr
                  ? 'متصل بقاعدة بيانات Firestore السحابية'
                  : 'Connected to Cloud Firestore persistence'}
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {isAr ? 'وضع العمل المحلي النشط' : 'Local Engineering Session Active'}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {isAr
                  ? 'يمكنك استعراض مشروع فيلا الشارقة وحصر الكميات محلياً الآن، أو تسجيل الدخول بحساب Google لمزامنة المشاريع والمرفقات المشفرة في السحابة.'
                  : 'Explore the Sharjah Villa workspace locally or sign in with Google to persist projects, municipal transactions, and chunked CAD/PDF binaries in Firestore.'}
              </p>
            </div>
          )}

          {/* Role Switcher for Workspace Permissions */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {isAr ? 'دور المستخدم في بيئة العمل' : 'Active Workspace Role'}
              </label>
              {userProfile && (
                <span className="text-[10px] font-mono text-emerald-600 dark:text-[#00E5A8]">
                  {isAr ? 'مُوثق سحابياً' : 'Firestore Role'}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['admin', 'engineer', 'accountant'] as Role[]).map((r) => {
                const blockedInProd = import.meta.env.PROD && r === 'admin';
                const isDisabled = Boolean(userProfile) || blockedInProd;
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => onRoleChangeLocal(r)}
                    className={`py-2 px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                      currentRole === r
                        ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] border-transparent font-bold'
                        : 'bg-white dark:bg-[#050B18]/75 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/15 hover:border-sky-500 dark:hover:border-[#00F0FF]'
                    } ${isDisabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    {r === 'admin'
                      ? isAr
                        ? 'مدير عام'
                        : 'Admin'
                      : r === 'engineer'
                        ? isAr
                          ? 'مهندس مشاريع'
                          : 'Engineer'
                        : isAr
                          ? 'محاسب تكاليف'
                          : 'Accountant'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Biometric Enrollment */}
          <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-3">
              <Fingerprint className="w-5 h-5 text-sky-600 dark:text-[#00F0FF] shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {isAr ? 'التوثيق البيومتري للموافقة على المستخلصات' : 'Biometric BOQ & Claim Sign-Off'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {userProfile?.biometricRegistered
                    ? isAr
                      ? 'مُفعّل على هذا الحساب'
                      : 'Enrolled'
                    : isAr
                      ? 'غير مفعل'
                      : 'Not enrolled'}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleBiometricToggle}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors"
            >
              {userProfile?.biometricRegistered
                ? isAr
                  ? 'تعطيل'
                  : 'Disable'
                : isAr
                  ? 'تفعيل'
                  : 'Enroll'}
            </button>
          </div>

          {bioMsg && (
            <div className="text-xs text-emerald-600 dark:text-emerald-400">{bioMsg}</div>
          )}
          {errorMsg && (
            <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 p-2.5 rounded-lg">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            {userProfile ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleSignOut}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-rose-600 hover:bg-rose-700 text-white transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold bg-gradient-to-l from-[#00F0FF] to-[#1677FF] hover:brightness-110 text-[#050B18] transition-all"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {busy
                    ? isAr
                      ? 'جاري الاتصال...'
                      : 'Connecting...'
                    : isAr
                      ? 'تسجيل الدخول عبر Google'
                      : 'Sign In with Google'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
