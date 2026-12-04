import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  type ViewStyle,
} from 'react-native';
import { BRAND } from '../../../theme/brand';

interface WebSafeButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  variant?: 'primary' | 'muted';
  testID?: string;
  style?: ViewStyle;
}

/**
 * Web: nút DOM thuần — RN Pressable thường bị iframe map nuốt click.
 * Native: Pressable bình thường.
 */
export function WebSafeButton({
  label,
  onPress,
  disabled,
  busy,
  variant = 'primary',
  testID,
  style,
}: WebSafeButtonProps) {
  const isDisabled = Boolean(disabled || busy);
  const bg =
    variant === 'muted' ? '#CBD5E1' : isDisabled && variant === 'primary' ? '#94A3B8' : BRAND.tealDark;

  const fire = () => {
    if (!isDisabled) onPress();
  };

  if (Platform.OS === 'web') {
    return (
      <button
        type="button"
        data-testid={testID}
        aria-label={label}
        disabled={isDisabled}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          fire();
        }}
        style={{
          width: '100%',
          height: 52,
          borderRadius: 14,
          border: 'none',
          backgroundColor: bg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: isDisabled ? 'not-allowed' : 'pointer',
          opacity: busy ? 0.85 : 1,
          zIndex: 2147483001,
          position: 'relative',
          WebkitTapHighlightColor: 'transparent',
          touchAction: 'manipulation',
          ...(style as object),
        }}
      >
        {busy ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <span
            style={{
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: 16,
              fontFamily: 'system-ui, sans-serif',
              pointerEvents: 'none',
            }}
          >
            {label}
          </span>
        )}
      </button>
    );
  }

  return (
    <Pressable
      style={[styles.btn, { backgroundColor: bg }, style, isDisabled && styles.disabled]}
      onPress={fire}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
    >
      {busy ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <Text style={styles.label}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.85 },
  label: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
});
