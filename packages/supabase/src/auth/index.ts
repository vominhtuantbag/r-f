export {
  assertStaffAccess,
  ensureRiderProfile,
  fetchProfile,
  isAdminRole,
  isStaffRole,
  mapProfileToUser,
  mockUserForRole,
  resolveUserFromSession,
  tokensFromSession,
  type ProfileRow,
} from './profile';

export {
  ensureStaffSessionUser,
  signInStaffWithPassword,
  type SignInStaffOptions,
} from './staff';

export {
  buildAuthSessionFromSupabase,
  ensureSupabaseSession,
  getCurrentAuthSession,
  isJwtAuthFailure,
  onAuthStateChange,
  refreshSupabaseSession,
  signOut,
  type AuthStateListener,
} from './session';

export {
  formatVnPhoneDisplay,
  isValidVnPhone,
  normalizeAuthPhone,
  normalizeVnPhone,
  signInWithPhonePassword,
  signUpRider,
  toSupabaseAuthPhone,
  type AppAuthRole,
  type SignInWithPhonePasswordOptions,
  type SignUpRiderOptions,
  type SignUpRiderResult,
} from './phone';

export {
  completeGoogleOAuthFromRedirectUrl,
  createMockGoogleAuthSession,
  signInWithGoogle,
  type GoogleAuthRole,
  type GoogleSignInOptions,
  type GoogleSignInResult,
} from './google';

export {
  provisionDriverAccount,
  provisionPartnerAccount,
  provisionRiderAccount,
  provisionStaffAccount,
  type ProvisionDriverInput,
  type ProvisionDriverResult,
  type ProvisionPartnerInput,
  type ProvisionRiderInput,
  type ProvisionRiderResult,
  type ProvisionStaffInput,
  type ProvisionStaffResult,
  type StaffProvisionRole,
} from './adminProvision';
