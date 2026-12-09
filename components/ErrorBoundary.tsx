import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { reloadAppAsync } from 'expo';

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
  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }
  render() {
    if (this.state.hasError) return <ErrorFallback />;
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAFAFA',
    padding: 32,
  },
  title: { fontSize: 22, fontWeight: '700', color: '#1C1C1E', marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 15, color: '#8E8E93', textAlign: 'center', marginBottom: 32, lineHeight: 22 },
  button: {
    backgroundColor: '#FF6B35',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 14,
  },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
