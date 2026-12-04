import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';
import { isValidPinInput } from '../utils/pin';

interface PickupPinVerifyBlockProps {
  expectedPin: string;
  enabled?: boolean;
  riderPhone?: string | null;
  verified: boolean;
  onVerifiedChange: (ok: boolean, pin?: string) => void;
  allowSkip?: boolean;
  onSkipConfirmed?: (pin: string) => void;
}

/**
 * Khối PIN 4 số — Web + Native.
 * Dùng 1 TextInput ẩn (maxLength 4) + 4 ô hiển thị để paste/backspace ổn định trên trình duyệt.
 */
export function PickupPinVerifyBlock({
  expectedPin,
  enabled = true,
  riderPhone,
  verified,
  onVerifiedChange,
  allowSkip = true,
  onSkipConfirmed,
}: PickupPinVerifyBlockProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!enabled) {
      onVerifiedChange(true, expectedPin);
      return;
    }
    onVerifiedChange(false);
    setValue('');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, expectedPin]);

  useEffect(() => {
    if (!enabled) return;
    const t = setTimeout(() => inputRef.current?.focus(), 250);
    return () => clearTimeout(t);
  }, [enabled, expectedPin]);

  const applyCode = (raw: string) => {
    const code = raw.replace(/\D/g, '').slice(0, 4);
    setValue(code);
    if (!isValidPinInput(code)) {
      if (verified) onVerifiedChange(false);
      setError(code.length === 4 ? 'Mã PIN chưa khớp, vui lòng kiểm tra lại với khách' : null);
      return;
    }
    if (code === expectedPin) {
      setError(null);
      onVerifiedChange(true, code);
    } else {
      setError('Mã PIN chưa khớp, vui lòng kiểm tra lại với khách');
      onVerifiedChange(false);
    }
  };

  const openSkipFlow = () => {
    const buttons: {
      text: string;
      style?: 'cancel' | 'destructive' | 'default';
      onPress?: () => void;
    }[] = [{ text: 'Đóng', style: 'cancel' }];
    if (riderPhone) {
      buttons.push({
        text: 'Gọi khách',
        onPress: () => void Linking.openURL(`tel:${riderPhone}`),
      });
    }
    buttons.push({
      text: 'Bỏ qua xác thực',
      style: 'destructive',
      onPress: () => {
        Alert.alert(
          'Xác nhận bỏ qua PIN',
          'Bạn xác nhận đã đón đúng khách và chịu trách nhiệm bỏ qua mã PIN?',
          [
            { text: 'Không', style: 'cancel' },
            {
              text: 'Xác nhận đã đón',
              onPress: () => {
                setError(null);
                setValue(expectedPin);
                onVerifiedChange(true, expectedPin);
                onSkipConfirmed?.(expectedPin);
              },
            },
          ],
        );
      },
    });
    Alert.alert(
      'Khách không xem được mã?',
      'Bạn có thể gọi khách hoặc xác nhận đã đón thủ công nếu mã không đọc được.',
      buttons,
    );
  };

  if (!enabled) return null;

  const digits = [0, 1, 2, 3].map((i) => value[i] ?? '');

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Xác thực mã PIN lên xe</Text>
        <MaterialCommunityIcons name="key-variant" size={18} color={BRAND.teal} />
      </View>
      <Text style={styles.prompt}>
        Nhập mã PIN 4 số khách đọc để bắt đầu chuyến
      </Text>

      <Pressable
        style={styles.boxes}
        onPress={() => inputRef.current?.focus()}
        accessibilityRole="button"
        accessibilityLabel="Nhập mã PIN 4 số"
      >
        {digits.map((d, i) => (
          <View
            key={i}
            style={[
              styles.box,
              d ? styles.boxFilled : null,
              focused && i === value.length && value.length < 4 ? styles.boxActive : null,
              verified ? styles.boxOk : null,
              error && value.length === 4 ? styles.boxErr : null,
            ]}
          >
            <Text style={styles.boxDigit}>{d}</Text>
          </View>
        ))}
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={applyCode}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={4}
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          importantForAutofill="yes"
          caretHidden={Platform.OS !== 'web'}
          style={styles.hiddenInput}
          accessibilityLabel="Ô nhập mã PIN"
        />
      </Pressable>

      {Platform.OS === 'web' ? (
        <Text style={styles.webHint}>Nhấp vào các ô rồi gõ hoặc dán 4 số</Text>
      ) : null}

      {verified ? (
        <View style={styles.okRow}>
          <Ionicons name="checkmark-circle" size={16} color={BRAND.tealDark} />
          <Text style={styles.okText}>Đã xác thực mã PIN</Text>
        </View>
      ) : null}

      {error && !verified ? <Text style={styles.error}>{error}</Text> : null}

      {allowSkip && !verified ? (
        <Pressable onPress={openSkipFlow} style={styles.skipBtn} accessibilityRole="button">
          <Text style={styles.skipLabel}>Khách không xem được mã</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#EBF9FA',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BRAND.teal,
    padding: 14,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: BRAND.text,
  },
  prompt: {
    fontSize: 12,
    fontWeight: '600',
    color: BRAND.textMuted,
    lineHeight: 17,
    marginBottom: 12,
  },
  boxes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    position: 'relative',
  },
  box: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#BCEBF0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxFilled: { borderColor: BRAND.tealDark },
  boxActive: {
    borderColor: BRAND.tealDark,
    borderWidth: 2,
  },
  boxOk: {
    borderColor: BRAND.tealDark,
    backgroundColor: '#E6F7F8',
  },
  boxErr: { borderColor: '#F87171' },
  boxDigit: {
    fontSize: 22,
    fontWeight: '800',
    color: BRAND.text,
  },
  hiddenInput: {
    ...StyleSheet.absoluteFillObject,
    opacity: Platform.OS === 'web' ? 0.02 : 0,
    color: 'transparent',
    // Web: keep clickable over boxes
    zIndex: 2,
    fontSize: 16,
  },
  webHint: {
    marginTop: 8,
    fontSize: 11,
    color: BRAND.textMuted,
    fontWeight: '600',
    textAlign: 'center',
  },
  okRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  okText: {
    fontSize: 13,
    fontWeight: '800',
    color: BRAND.tealDark,
  },
  error: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '700',
    color: '#DC4C3E',
    lineHeight: 17,
  },
  skipBtn: {
    marginTop: 10,
    alignItems: 'center',
    paddingVertical: 6,
  },
  skipLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: BRAND.textMuted,
    textDecorationLine: 'underline',
  },
});
