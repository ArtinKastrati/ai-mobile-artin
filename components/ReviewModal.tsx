import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useData } from '@/context/DataContext';
import { haptics } from '@/lib/haptics';
import { usePreferences } from '@/context/PreferencesContext';

type Props = {
  visible: boolean;
  onClose: () => void;
  orderId: string;
  restaurantId: string;
  restaurantName: string;
  /** Stars already picked (e.g. from the rate-your-order card). */
  initialRating?: number;
};

export function ReviewModal({ visible, onClose, orderId, restaurantId, restaurantName, initialRating }: Props) {
  const colors = useColors();
  const { t } = usePreferences();
  const insets = useSafeAreaInsets();
  const { submitReview, markOrderReviewed } = useData();

  const [rating, setRating] = useState(initialRating ?? 5);
  const [comment, setComment] = useState('');
  useEffect(() => {
    if (visible && initialRating) setRating(initialRating);
  }, [visible, initialRating]);
  const [focused, setFocused] = useState(false);

  const handleSubmit = async () => {
    const { error } = await submitReview(restaurantId, rating, comment);
    if (error) return; // the error has already been shown to the user
    haptics.notificationSuccess();
    await markOrderReviewed(orderId);
    onClose();
    setComment('');
    setRating(5);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}
      >
        <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.content, { backgroundColor: colors.background }]}>
            
            {/* Header */}
            <View style={styles.header}>
              <Text style={[styles.title, { color: colors.foreground }]}>
                {t('reviews.title')}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  haptics.light();
                  onClose();
                }}
                style={[styles.closeBtn, { backgroundColor: colors.surfaceAlt, borderColor: 'transparent' }]}
              >
                <Ionicons name="close" size={20} color={colors.foreground} />
              </TouchableOpacity>
            </View>

            {/* Restaurant Info */}
            <View style={styles.infoBlock}>
              <Text style={[styles.restPrompt, { color: colors.muted }]}>
                {t('reviews.prompt')}
              </Text>
              <Text style={[styles.restName, { color: colors.foreground }]}>
                {restaurantName}
              </Text>
            </View>

            {/* Stars Row */}
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  activeOpacity={0.7}
                  onPress={() => {
                    haptics.selection();
                    setRating(star);
                  }}
                  style={styles.starBtn}
                >
                  <Ionicons
                    name={star <= rating ? 'star' : 'star-outline'}
                    size={40}
                    color={star <= rating ? colors.accent : colors.border}
                  />
                </TouchableOpacity>
              ))}
            </View>

            {/* Comment Input */}
            <View style={styles.inputContainer}>
              <TextInput
                style={[
                  styles.textInput,
                  {
                    color: colors.foreground,
                    backgroundColor: colors.surfaceAlt,
                    borderColor: focused ? colors.primary : 'transparent',
                  },
                ]}
                placeholder={t('reviews.placeholder')}
                placeholderTextColor={colors.muted}
                value={comment}
                onChangeText={setComment}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                multiline
                numberOfLines={3}
              />
            </View>

            {/* Submit Button */}
            <TouchableOpacity
              onPress={handleSubmit}
              activeOpacity={0.88}
              style={[styles.submitBtn, { backgroundColor: colors.primary, marginBottom: insets.bottom + 16 }]}
            >
              <Text style={styles.submitBtnText}>
                {t('reviews.submit')}
              </Text>
            </TouchableOpacity>

          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  keyboardView: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  content: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  title: {
    fontSize: 20,
    fontFamily: 'App-ExtraBold',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBlock: {
    alignItems: 'center',
    marginBottom: 24,
  },
  restPrompt: {
    fontSize: 14,
    fontFamily: 'App-Regular',
    marginBottom: 4,
  },
  restName: {
    fontSize: 22,
    fontFamily: 'App-ExtraBold',
    textAlign: 'center',
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 24,
  },
  starBtn: {
    padding: 4,
  },
  inputContainer: {
    marginBottom: 24,
  },
  textInput: {
    borderRadius: 14,
    borderWidth: 1.5,
    outlineStyle: 'none',
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 14,
    fontFamily: 'App-Regular',
    textAlignVertical: 'top',
    height: 96,
  } as any,
  submitBtn: {
    height: 54,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    color: '#fff',
    fontSize: 15,
    fontFamily: 'App-ExtraBold',
  },
});
