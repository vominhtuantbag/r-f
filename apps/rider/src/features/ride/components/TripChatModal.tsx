import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { RideChatMessage } from '@ridefood/types';
import { GOXE } from '../../../theme/goxe';

const QUICK_REPLIES = [
  'Tôi đang đứng ở cổng chính',
  'Tôi mặc áo xanh',
  'Sắp ra ngay',
  'Cảm ơn tài xế',
] as const;

interface TripChatModalProps {
  visible: boolean;
  driverName: string;
  messages: RideChatMessage[];
  loading?: boolean;
  sending?: boolean;
  onSend: (body: string) => void | Promise<void>;
  onClose: () => void;
}

/** Chat trong chuyến — realtime theo ride_id + chip tiếng Việt. */
export function TripChatModal({
  visible,
  driverName,
  messages,
  loading,
  sending,
  onSend,
  onClose,
}: TripChatModalProps) {
  const [text, setText] = useState('');
  const listRef = useRef<FlatList<RideChatMessage>>(null);

  useEffect(() => {
    if (!visible || messages.length === 0) return;
    const t = setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 80);
    return () => clearTimeout(t);
  }, [messages.length, visible]);

  const send = async (body: string) => {
    const trimmed = body.trim();
    if (!trimmed || sending) return;
    setText('');
    await onSend(trimmed);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Đóng">
            <Ionicons name="chevron-back" size={24} color={GOXE.text} />
          </Pressable>
          <View style={styles.headerMid}>
            <Text style={styles.title}>Nhắn tin với tài xế</Text>
            <Text style={styles.sub}>{driverName}</Text>
          </View>
          <View style={{ width: 24 }} />
        </View>

        {loading && messages.length === 0 ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={GOXE.tealDark} />
            <Text style={styles.loadingText}>Đang tải tin nhắn…</Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <Text style={styles.empty}>
                Chưa có tin nhắn. Gửi nhanh một dòng để tài xế biết bạn đang ở đâu.
              </Text>
            }
            renderItem={({ item }) => {
              const mine = item.senderRole === 'rider';
              return (
                <View
                  style={[
                    styles.bubble,
                    mine ? styles.bubbleMine : styles.bubbleTheirs,
                  ]}
                >
                  <Text
                    style={[styles.bubbleText, mine && styles.bubbleTextMine]}
                  >
                    {item.body}
                  </Text>
                </View>
              );
            }}
          />
        )}

        <View style={styles.chips}>
          {QUICK_REPLIES.map((q) => (
            <Pressable
              key={q}
              style={styles.chip}
              onPress={() => void send(q)}
              disabled={sending}
            >
              <Text style={styles.chipText}>{q}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.composer}>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            placeholder="Nhập tin nhắn…"
            placeholderTextColor={GOXE.textMuted}
            onSubmitEditing={() => void send(text)}
            returnKeyType="send"
            editable={!sending}
          />
          <Pressable
            style={[styles.sendBtn, sending && { opacity: 0.6 }]}
            onPress={() => void send(text)}
            disabled={sending}
          >
            {sending ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Ionicons name="send" size={18} color="#FFFFFF" />
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: GOXE.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 52,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: GOXE.border,
  },
  headerMid: { flex: 1, alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '800', color: GOXE.text },
  sub: { fontSize: 12, color: GOXE.textMuted, marginTop: 2 },
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: { color: GOXE.textMuted, fontWeight: '600' },
  list: { padding: 16, flexGrow: 1 },
  empty: {
    textAlign: 'center',
    color: GOXE.textMuted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 40,
    paddingHorizontal: 24,
  },
  bubble: {
    maxWidth: '78%',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  bubbleMine: {
    alignSelf: 'flex-end',
    backgroundColor: GOXE.tealDark,
  },
  bubbleTheirs: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: GOXE.border,
  },
  bubbleText: { fontSize: 14, color: GOXE.text, lineHeight: 20 },
  bubbleTextMine: { color: '#FFFFFF' },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  chip: {
    backgroundColor: GOXE.tealSoft,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#BCEBF0',
  },
  chipText: { fontSize: 12, fontWeight: '700', color: GOXE.tealDark },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 24,
    paddingTop: 8,
    backgroundColor: '#FFFFFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: GOXE.border,
  },
  input: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: GOXE.bg,
    paddingHorizontal: 12,
    color: GOXE.text,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: GOXE.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
