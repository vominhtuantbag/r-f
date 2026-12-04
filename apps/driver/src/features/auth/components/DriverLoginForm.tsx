import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AuthTextField } from './AuthTextField';
import { isValidVnPhone, normalizePhone, validateLogin } from '../validation';
import { BRAND } from '../../../theme/brand';

export function DriverLoginForm({
  loading,
  error,
  onSubmit,
  onForgotPassword,
}: {
  loading: boolean;
  error: string | null;
  onSubmit: (payload: { phone: string; password: string }) => Promise<void>;
  onForgotPassword?: () => void;
}) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const submit = async () => {
    if (loading || submittingRef.current) return;
    const msg = validateLogin({ phone, password });
    if (msg) {
      if (!phone.trim() || !isValidVnPhone(phone)) {
        setPhoneError(
          !phone.trim() ? 'Vui lòng nhập số điện thoại' : 'Số điện thoại không hợp lệ',
        );
      } else {
        setPhoneError(null);
      }
      setPasswordError(!password.trim() ? 'Vui lòng nhập mật khẩu' : null);
      return;
    }
    setPhoneError(null);
    setPasswordError(null);
    submittingRef.current = true;
    try {
      await onSubmit({ phone: normalizePhone(phone), password });
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Đăng nhập</Text>

      <AuthTextField
        label="Số điện thoại"
        leftIcon="phone-portrait-outline"
        placeholder="Nhập số điện thoại"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        value={phone}
        onChangeText={(v) => {
          setPhone(v);
          if (phoneError) setPhoneError(null);
        }}
        editable={!loading}
        error={phoneError}
      />
      <AuthTextField
        label="Mật khẩu"
        leftIcon="lock-closed-outline"
        placeholder="Nhập mật khẩu"
        secureTextEntry
        secureToggle
        autoComplete="password"
        textContentType="password"
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          if (passwordError) setPasswordError(null);
        }}
        editable={!loading}
        error={passwordError}
        onSubmitEditing={() => void submit()}
        returnKeyType="go"
      />

      <Pressable
        style={styles.forgot}
        onPress={onForgotPassword}
        disabled={loading}
        hitSlop={8}
      >
        <Text style={styles.forgotLabel}>Quên mật khẩu?</Text>
      </Pressable>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        style={[styles.cta, loading && styles.ctaDisabled]}
        disabled={loading}
        onPress={() => void submit()}
        accessibilityRole="button"
        accessibilityLabel="Đăng nhập"
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.ctaLabel}>Đăng nhập</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  title: {
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
    color: BRAND.tealDark,
    marginBottom: 4,
  },
  forgot: { alignSelf: 'flex-end', marginTop: -2 },
  forgotLabel: { color: BRAND.tealDark, fontWeight: '700', fontSize: 13 },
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
  ctaDisabled: { opacity: 0.7 },
  ctaLabel: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
