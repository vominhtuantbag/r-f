import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthTextField } from './AuthTextField';
import { GoogleSignInButton } from './GoogleSignInButton';
import { OrDivider } from './OrDivider';
import { normalizePhone, validateRegister } from '../validation';
import { GOXE } from '../../../theme/goxe';

export function RegisterForm({
  brandName,
  loading,
  googleLoading,
  error,
  onSubmit,
  onGoogle,
}: {
  brandName: string;
  loading: boolean;
  googleLoading?: boolean;
  error: string | null;
  onSubmit: (payload: {
    fullName: string;
    phone: string;
    password: string;
    referralCode?: string;
  }) => Promise<void>;
  onGoogle: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showReferral, setShowReferral] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  /** Mặc định đã đồng ý điều khoản — vẫn cho phép bỏ chọn. */
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const busy = loading || Boolean(googleLoading);

  const canSubmit = useMemo(() => {
    return (
      fullName.trim().length > 1 &&
      phone.trim().length >= 9 &&
      password.length >= 8 &&
      password === passwordConfirm &&
      acceptedTerms
    );
  }, [acceptedTerms, fullName, password, passwordConfirm, phone]);

  const submit = async () => {
    const msg = validateRegister({
      fullName,
      phone,
      password,
      passwordConfirm,
      acceptedTerms,
      showReferral,
      referralCode,
    });
    if (msg) {
      setLocalError(msg);
      return;
    }
    setLocalError(null);
    await onSubmit({
      fullName: fullName.trim(),
      phone: normalizePhone(phone),
      password,
      referralCode: showReferral ? referralCode.trim() : undefined,
    });
  };

  const submitGoogle = () => {
    if (!acceptedTerms) {
      setLocalError('Vui lòng đồng ý với điều khoản trước khi tiếp tục với Google');
      return;
    }
    setLocalError(null);
    onGoogle();
  };

  return (
    <View style={styles.wrap}>
      <AuthTextField
        label="Họ tên"
        required
        placeholder="VD: Nguyễn Văn A"
        value={fullName}
        onChangeText={setFullName}
        autoComplete="name"
      />
      <AuthTextField
        label="Số điện thoại"
        required
        placeholder="VD: 0938123456"
        keyboardType="phone-pad"
        value={phone}
        onChangeText={setPhone}
      />

      <Pressable
        style={styles.referralToggle}
        onPress={() => setShowReferral((v) => !v)}
      >
        <Ionicons name="gift-outline" size={18} color="#2E9E5B" />
        <Text style={styles.referralLabel}>Tôi có mã giới thiệu</Text>
        <Ionicons
          name={showReferral ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={GOXE.tealDark}
        />
      </Pressable>
      {showReferral ? (
        <AuthTextField
          placeholder="Nhập mã giới thiệu"
          value={referralCode}
          onChangeText={setReferralCode}
          autoCapitalize="characters"
        />
      ) : null}

      <AuthTextField
        label="Mật khẩu"
        required
        placeholder="Nhập mật khẩu (tối thiểu 8 ký tự)"
        secureTextEntry
        secureToggle
        value={password}
        onChangeText={setPassword}
      />
      <AuthTextField
        label="Nhập lại mật khẩu"
        required
        placeholder="Nhập lại mật khẩu"
        secureTextEntry
        secureToggle
        value={passwordConfirm}
        onChangeText={setPasswordConfirm}
      />

      <Pressable
        style={styles.termsRow}
        onPress={() => setAcceptedTerms((v) => !v)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: acceptedTerms }}
      >
        <View style={[styles.checkbox, acceptedTerms && styles.checkboxOn]}>
          {acceptedTerms ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
        </View>
        <Text style={styles.termsText}>
          Tôi đồng ý với các{' '}
          <Text style={styles.termsLink}>QUY CHẾ SỬ DỤNG</Text>
          {' và '}
          <Text style={styles.termsLink}>CHÍNH SÁCH BẢO MẬT</Text>
          {` của ${brandName}`}
        </Text>
      </Pressable>

      {localError || error ? (
        <Text style={styles.error}>{localError ?? error}</Text>
      ) : null}

      <Pressable
        style={[styles.cta, (!canSubmit || busy) && styles.ctaMuted]}
        disabled={!canSubmit || busy}
        onPress={() => void submit()}
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.ctaLabel}>Đăng ký</Text>
        )}
      </Pressable>

      <OrDivider />
      <GoogleSignInButton
        loading={Boolean(googleLoading)}
        disabled={busy && !googleLoading}
        onPress={submitGoogle}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, marginTop: 2 },
  referralToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  referralLabel: { flex: 1, color: GOXE.tealDark, fontWeight: '700', fontSize: 13 },
  termsRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 2 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: GOXE.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxOn: {
    backgroundColor: GOXE.tealDark,
    borderColor: GOXE.tealDark,
  },
  termsText: { flex: 1, fontSize: 12, color: GOXE.textSub, lineHeight: 18 },
  termsLink: {
    color: GOXE.tealDark,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  error: { color: GOXE.danger, fontSize: 13, fontWeight: '600' },
  cta: {
    marginTop: 2,
    backgroundColor: GOXE.tealDark,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  ctaMuted: {
    backgroundColor: '#9ED7DD',
  },
  ctaLabel: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
