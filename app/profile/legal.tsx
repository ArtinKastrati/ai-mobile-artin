import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { haptics } from '@/lib/haptics';
import { goBack } from '@/lib/navigation';
import { ScreenHeader } from '@/components/ui/ScreenHeader';

export default function LegalScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = usePreferences();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  const sections = [
    { title: t('legal.termsTitle'), body: t('legal.termsBody') },
    { title: t('legal.privacyTitle'), body: t('legal.privacyBody') },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title={t('legal.title')} fallback="/profile" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[styles.updated, { color: colors.muted }]}>{t('legal.lastUpdated')}</Text>
        {sections.map((section, i) => (
          <View key={i} style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>{section.title}</Text>
            <Text style={[styles.sectionBody, { color: colors.muted }]}>{section.body}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  backBtn: { padding: 4 },
  title: { fontSize: 20, fontFamily: 'App-ExtraBold' },
  content: { padding: 20, gap: 16, paddingBottom: 40 },
  updated: { fontSize: 12, fontFamily: 'App-Regular', marginBottom: 4 },
  section: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 10 },
  sectionTitle: { fontSize: 16, fontFamily: 'App-ExtraBold' },
  sectionBody: { fontSize: 13, fontFamily: 'App-Regular', lineHeight: 20 },
});
