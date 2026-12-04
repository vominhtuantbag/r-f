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
import { BRAND } from '../../../theme/brand';

const QUICK_REPLIES = [
  'Tôi sắp đến điểm đón',
  'Tôi đã đến, vui lòng ra xe',
  'Đang trên đường đến điểm trả',
  'Xin chờ một chút',
] as const;

interface TripChatModalProps {
  visible: boolean;
  customerName: string;
  messages: RideChatMessage[];
  loading?: boolean;
  sending?: boolean;
  onSend: (body: string) => void | Promise<void>;
  onClose: () => void;
}

/** Chat trong chuyến — tài xế ↔ khách, chip tiếng Việt. */
export function TripChatModal({
  visible,
  customerName,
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
            <Ionicons name="chevron-back" size={24} color={BRAND.text} />
          </Pressable>
          <View style={styles.headerMid}>
            <Text style={styles.title}>Nhắn tin với khách</Text>
            <Text style={styles.sub}>{customerName}</Text>
          </View>
          <View style={{ width: 24 }} />
        </View>

        {loading && messages.length === 0 ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={BRAND.tealDark} />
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
                Chưa có tin nhắn. Gửi nhanh để khách biết bạn đang đến.
              </Text>
            }
            renderItem={({ item }) => {
              const mine = item.senderRole === 'driver';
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
            placeholderTextColor={BRAND.textMuted}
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
  root: { flex: 1, backgroundColor: BRAND.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 52,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BRAND.border,
  },
  headerMid: { flex: 1, alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '800', color: BRAND.text },
  sub: { fontSize: 12, color: BRAND.textMuted, marginTop: 2 },
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: { color: BRAND.textMuted, fontWeight: '600' },
  list: { padding: 16, flexGrow: 1 },
  empty: {
    textAlign: 'center',
    color: BRAND.textMuted,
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
    backgroundColor: BRAND.tealDark,
  },
  bubbleTheirs: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: BRAND.border,
  },
  bubbleText: { fontSize: 14, fontWeight: '600', color: BRAND.text, lineHeight: 20 },
  bubbleTextMine: { color: '#FFFFFF' },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  chip: {
    backgroundColor: BRAND.tealSoft,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BRAND.teal,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipText: { fontSize: 12, fontWeight: '700', color: BRAND.tealDark },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 24,
    paddingTop: 8,
    backgroundColor: '#FFFFFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BRAND.border,
  },
  input: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND.border,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '600',
    color: BRAND.text,
    backgroundColor: BRAND.tealSoft,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
