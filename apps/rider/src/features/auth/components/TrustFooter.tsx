import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GOXE } from '../../../theme/goxe';
import type { AuthTab } from '../types';

export function TrustFooter({
  tab,
  onSwitchTab,
}: {
  tab: AuthTab;
  onSwitchTab: (tab: AuthTab) => void;
}) {
  return (
    <View style={styles.wrap}>
      {tab === 'register' ? (
        <Text style={styles.switchLine}>
          Bạn đã có tài khoản?{' '}
          <Text style={styles.link} onPress={() => onSwitchTab('login')}>
            Đăng nhập ngay
          </Text>
        </Text>
      ) : (
        <Text style={styles.switchLine}>
          Bạn chưa có tài khoản?{' '}
          <Text style={styles.link} onPress={() => onSwitchTab('register')}>
            Đăng ký ngay
          </Text>
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 14,
    paddingBottom: 8,
  },
  switchLine: {
    fontSize: 13,
    color: GOXE.textSub,
    textAlign: 'center',
  },
  link: {
    color: GOXE.tealDark,
    fontWeight: '700',
  },
});
