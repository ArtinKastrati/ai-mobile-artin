import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { reloadAppAsync } from 'expo';
import { Colors } from '@/constants/colors';
import { reportError } from '@/lib/monitoring';
import { font, radius } from '@/constants/theme';

const C = Colors.light;

// This screen shows when the app itself has crashed, so it can't rely on the
// language provider; it reads the saved language directly instead.
const TEXT = {
  en: { title: 'Something went wrong', subtitle: 'The app encountered an unexpected error.', restart: 'Restart App' },
  sq: { title: 'Diçka shkoi keq', subtitle: 'Aplikacioni hasi në një gabim të papritur.', restart: 'Rinis Aplikacionin' },
};

function ErrorFallback() {
  const insets = useSafeAreaInsets();
  const [lang, setLang] = useState<'en' | 'sq'>('en');
  useEffect(() => {
    AsyncStorage.getItem('user_language').then((l) => { if (l === 'sq') setLang('sq'); }).catch(() => {});
  }, []);
  const text = TEXT[lang];
  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <Text style={styles.title}>{text.title}</Text>
      <Text style={styles.subtitle}>{text.subtitle}</Text>
      <TouchableOpacity style={styles.button} onPress={() => reloadAppAsync()}>
        <Text style={styles.buttonText}>{text.restart}</Text>
      </TouchableOpacity>
    </View>
  );
}

type State = { hasError: boolean };
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error);
    reportError(error, { componentStack: info.componentStack });
  }
  render() {
    if (this.state.hasError) return <ErrorFallback />;
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.background, padding: 32 },
  title: { fontSize: 22, fontFamily: font.extrabold, color: C.foreground, marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 15, fontFamily: font.medium, color: C.mutedForeground, textAlign: 'center', marginBottom: 32, lineHeight: 22 },
  button: { backgroundColor: C.primary, paddingHorizontal: 32, height: 52, justifyContent: 'center', borderRadius: radius.pill },
  buttonText: { color: '#fff', fontFamily: font.bold, fontSize: 16 },
});
