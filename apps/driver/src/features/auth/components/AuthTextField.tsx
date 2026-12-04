import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';

export function AuthTextField({
  label,
  leftIcon,
  secureToggle,
  error,
  ...inputProps
}: {
  label?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  secureToggle?: boolean;
  error?: string | null;
} & TextInputProps) {
  const [secure, setSecure] = useState(Boolean(inputProps.secureTextEntry));
  const keyboardType: KeyboardTypeOptions =
    inputProps.keyboardType ??
    (leftIcon === 'phone-portrait-outline' ? 'phone-pad' : 'default');

  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.field, error ? styles.fieldError : null]}>
        {leftIcon ? (
          <View style={styles.leftBadge}>
            <Ionicons name={leftIcon} size={16} color={BRAND.tealDark} />
          </View>
        ) : null}
        <TextInput
          {...inputProps}
          style={[
            styles.input,
            leftIcon ? styles.inputWithLeft : null,
            secureToggle ? styles.inputWithEye : null,
            inputProps.style,
          ]}
          placeholderTextColor="#B0BABC"
          secureTextEntry={secureToggle ? secure : inputProps.secureTextEntry}
          keyboardType={keyboardType}
        />
        {secureToggle ? (
          <Pressable
            style={styles.eye}
            onPress={() => setSecure((v) => !v)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={secure ? 'Hiện mật khẩu' : 'Ẩn mật khẩu'}
          >
            <Ionicons
              name={secure ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={BRAND.textMuted}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: BRAND.text,
  },
  field: {
    position: 'relative',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: BRAND.border,
    backgroundColor: BRAND.surface,
    borderRadius: 12,
    minHeight: 50,
  },
  fieldError: {
    borderColor: BRAND.danger,
  },
  leftBadge: {
    position: 'absolute',
    left: 10,
    zIndex: 2,
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 14,
    color: BRAND.text,
  },
  inputWithLeft: {
    paddingLeft: 48,
  },
  inputWithEye: {
    paddingRight: 44,
  },
  eye: {
    position: 'absolute',
    right: 12,
    height: '100%',
    justifyContent: 'center',
  },
  error: {
    color: BRAND.danger,
    fontSize: 12,
    fontWeight: '600',
  },
});
