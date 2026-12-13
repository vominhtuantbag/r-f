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
import { isValidVnPhone, normalizePhone } from '../validation';
import { BRAND } from '../../../theme/brand';

export function PartnerRegisterForm({
  brandName = 'Hỏa Tiễn Đối Tác',
  loading,
  error,
  onSubmit,
  onBackToLogin,
}: {
  brandName?: string;
  loading: boolean;
  error: string | null;
  onSubmit: (payload: {
    fullName: string;
    phone: string;
    password: string;
  }) => Promise<void>;
  onBackToLogin?: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  /** Mặc định đã đồng ý điều khoản — giống apps/rider. */
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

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
    if (!fullName.trim() || fullName.trim().length < 2) {
      setLocalError('Vui lòng nhập họ tên chủ quán');
      return;
    }
    if (!isValidVnPhone(phone)) {
      setLocalError('Số điện thoại không hợp lệ (10 số, ví dụ 0987123456)');
      return;
    }
    if (password.length < 8) {
      setLocalError('Mật khẩu tối thiểu 8 ký tự');
      return;
    }
    if (password !== passwordConfirm) {
      setLocalError('Mật khẩu nhập lại chưa khớp');
      return;
    }
    if (!acceptedTerms) {
      setLocalError('Vui lòng đồng ý với quy chế sử dụng và chính sách bảo mật');
      return;
    }
    setLocalError(null);
    await onSubmit({
      fullName: fullName.trim(),
      phone: normalizePhone(phone),
      password,
    });
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Đăng ký mở quán</Text>
      <Text style={styles.subtitle}>Tài khoản đối tác quán ăn</Text>

      <AuthTextField
        label="Họ tên *"
        leftIcon="person-outline"
        placeholder="VD: Nguyễn Thị Hoa"
        value={fullName}
        onChangeText={setFullName}
        autoComplete="name"
        editable={!loading}
      />
      <AuthTextField
        label="Số điện thoại *"
        leftIcon="phone-portrait-outline"
        placeholder="VD: 0938123456"
        keyboardType="phone-pad"
        value={phone}
        onChangeText={setPhone}
        editable={!loading}
      />
      <AuthTextField
        label="Mật khẩu *"
        leftIcon="lock-closed-outline"
        placeholder="Nhập mật khẩu (tối thiểu 8 ký tự)"
        secureTextEntry
        secureToggle
        value={password}
        onChangeText={setPassword}
        editable={!loading}
      />
      <AuthTextField
        label="Nhập lại mật khẩu *"
        leftIcon="lock-closed-outline"
        placeholder="Nhập lại mật khẩu"
        secureTextEntry
        secureToggle
        value={passwordConfirm}
        onChangeText={setPasswordConfirm}
        editable={!loading}
        onSubmitEditing={() => void submit()}
        returnKeyType="go"
      />

      <Pressable
        style={styles.termsRow}
        onPress={() => setAcceptedTerms((v) => !v)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: acceptedTerms }}
      >
        <View style={[styles.checkbox, acceptedTerms && styles.checkboxOn]}>
          {acceptedTerms ? (
            <Ionicons name="checkmark" size={14} color="#FFFFFF" />
          ) : null}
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
        style={[styles.cta, (!canSubmit || loading) && styles.ctaMuted]}
        disabled={!canSubmit || loading}
        onPress={() => void submit()}
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.ctaLabel}>Đăng ký mở quán</Text>
        )}
      </Pressable>

      {onBackToLogin ? (
        <Pressable
          style={styles.loginBtn}
          onPress={onBackToLogin}
          disabled={loading}
        >
          <Text style={styles.loginText}>
            Đã có tài khoản đối tác?{' '}
            <Text style={styles.loginLink}>Đăng nhập</Text>
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, marginTop: 2 },
  title: {
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
    color: BRAND.tealDark,
  },
  subtitle: {
    textAlign: 'center',
    fontSize: 13,
    color: BRAND.textMuted,
    marginBottom: 4,
  },
  termsRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 2 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: BRAND.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxOn: {
    backgroundColor: BRAND.tealDark,
    borderColor: BRAND.tealDark,
  },
  termsText: { flex: 1, fontSize: 12, color: BRAND.textMuted, lineHeight: 18 },
  termsLink: {
    color: BRAND.tealDark,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  error: { color: BRAND.danger, fontSize: 13, fontWeight: '600' },
  cta: {
    marginTop: 4,
    backgroundColor: BRAND.tealDark,
    borderRadius: 12,
    minHeight: 50,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaMuted: {
    backgroundColor: '#9ED7DD',
  },
  ctaLabel: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  loginBtn: {
    marginTop: 4,
    alignItems: 'center',
    paddingVertical: 6,
  },
  loginText: { fontSize: 13, color: BRAND.textMuted },
  loginLink: { color: BRAND.tealDark, fontWeight: '700' },
});
