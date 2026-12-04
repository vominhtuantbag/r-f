import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { OnlineStatusPill } from './OnlineStatusPill';

interface HomeTopBarProps {
  online: boolean;
  canGoOnline: boolean;
  onlineBusy?: boolean;
  onToggleOnline: (next: boolean) => void;
  onOpenMenu: () => void;
  topInset: number;
}

export function HomeTopBar({
  online,
  canGoOnline,
  onlineBusy,
  onToggleOnline,
  onOpenMenu,
  topInset,
}: HomeTopBarProps) {
  return (
    <View style={[styles.bar, { paddingTop: topInset + 8 }]} pointerEvents="box-none">
      <Pressable
        style={styles.menuBtn}
        onPress={onOpenMenu}
        accessibilityRole="button"
        accessibilityLabel="Mở menu"
      >
        <Ionicons name="grid-outline" size={20} color="#1E293B" />
      </Pressable>
      <OnlineStatusPill
        online={online}
        disabled={!canGoOnline}
        busy={onlineBusy}
        onToggle={onToggleOnline}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  menuBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.12,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 4 },
      web: { boxShadow: '0 6px 18px rgba(15,23,42,0.12)' } as object,
      default: {},
    }),
  },
});
