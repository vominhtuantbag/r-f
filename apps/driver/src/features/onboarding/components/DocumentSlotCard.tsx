import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';

export function DocumentSlotCard({
  title,
  subtitle,
  uri,
  onPress,
  busy,
}: {
  title: string;
  subtitle: string;
  uri: string | null;
  onPress: () => void;
  busy?: boolean;
}) {
  const uploaded = Boolean(uri);

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed ? styles.cardPressed : null]}
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={uploaded ? `${title} — đã tải lên, nhấn để thay` : `${title} — tải lên`}
    >
      <View style={styles.textCol}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
        {uploaded ? <Text style={styles.hint}>Nhấn để thay ảnh</Text> : null}
      </View>
      <View style={styles.right}>
        {uploaded && uri ? (
          <Image source={{ uri }} style={styles.thumb} />
        ) : null}
        <View style={[styles.action, uploaded ? styles.actionDone : styles.actionEmpty]}>
          <Ionicons
            name={uploaded ? 'checkmark' : 'cloud-upload-outline'}
            size={uploaded ? 22 : 20}
            color={uploaded ? '#fff' : '#94A3B8'}
          />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BRAND.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BRAND.border,
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardPressed: { opacity: 0.92 },
  textCol: { flex: 1, paddingRight: 8 },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: BRAND.text,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    color: BRAND.textMuted,
  },
  hint: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '600',
    color: BRAND.tealDark,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  action: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionEmpty: {
    backgroundColor: '#F1F5F9',
  },
  actionDone: {
    backgroundColor: BRAND.tealDark,
  },
});
