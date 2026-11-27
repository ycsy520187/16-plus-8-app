import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Theme } from '@/src/theme';

interface MealPhotoModalProps {
  visible: boolean;
  previewUri: string | null;
  timestampText: string;
  albumName: string;
  placeholder: string;
  saveLabel: string;
  cancelLabel: string;
  albumHint: string;
  onCancel: () => void;
  onConfirm: (note: string) => Promise<void>;
}

export function MealPhotoModal({
  visible,
  previewUri,
  timestampText,
  albumName,
  placeholder,
  saveLabel,
  cancelLabel,
  albumHint,
  onCancel,
  onConfirm,
}: MealPhotoModalProps) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await onConfirm(note);
      setNote('');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    if (saving) return;
    setNote('');
    onCancel();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <View style={styles.card}>
          {previewUri ? (
            <View style={styles.previewWrap}>
              <Image source={{ uri: previewUri }} style={styles.preview} resizeMode="cover" />
              <View style={styles.timestampOverlay}>
                <Text style={styles.timestampText}>⏱ {timestampText}</Text>
              </View>
            </View>
          ) : null}
          <Text style={styles.albumBadge}>
            📁 {albumHint}: {albumName}
          </Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={placeholder}
            placeholderTextColor={Theme.textMuted}
            style={styles.input}
            maxLength={80}
          />
          <View style={styles.actions}>
            <Pressable style={[styles.btn, styles.cancelBtn]} onPress={handleClose} disabled={saving}>
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </Pressable>
            <Pressable style={[styles.btn, styles.saveBtn]} onPress={handleSave} disabled={saving}>
              {saving ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.saveText}>{saveLabel}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: Theme.card,
    borderRadius: 20,
    padding: 16,
  },
  previewWrap: {
    position: 'relative',
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 12,
    backgroundColor: '#E4E4E7',
  },
  preview: {
    width: '100%',
    height: 240,
  },
  timestampOverlay: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  timestampText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.4,
  },
  albumBadge: {
    fontSize: 12,
    color: Theme.primaryDark,
    backgroundColor: Theme.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    marginBottom: 12,
    fontWeight: '600',
    overflow: 'hidden',
  },
  input: {
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: Theme.text,
    marginBottom: 14,
    backgroundColor: Theme.bg,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  btn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    backgroundColor: '#F4F4F5',
  },
  cancelText: {
    color: Theme.textSecondary,
    fontWeight: '700',
    fontSize: 14,
  },
  saveBtn: {
    backgroundColor: Theme.primary,
  },
  saveText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});
