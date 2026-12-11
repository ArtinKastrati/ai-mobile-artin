import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Alert } from '@/lib/alert';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { setPendingReferral } from '@/lib/referral';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { haptics } from '@/lib/haptics';
import { takePendingRoute } from '@/lib/pendingRoute';
import { useData } from '@/context/DataContext';
import { sizedImage } from '@/lib/image';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';

export default function AuthScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { signIn, signUp, setGuestMode } = useAuth();
  const { t } = usePreferences();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'name' | 'email' | 'password' | 'invite' | null>(null);
  // An invite link (/auth?ref=CODE) opens sign-up with the code filled in
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const [inviteCode, setInviteCode] = useState(typeof ref === 'string' ? ref.toUpperCase().slice(0, 6) : '');
  useEffect(() => {
    if (typeof ref === 'string' && ref) {
      setMode('signup');
      setInviteCode(ref.toUpperCase().slice(0, 6));
    }
  }, [ref]);

  const topPadding = Platform.OS === 'web' ? 12 : insets.top;
  const { restaurants } = useData();
  const heroImage = (restaurants.find((r) => r.featured) ?? restaurants[0])?.imageUrl;

  const friendlyError = (raw: string): string => {
    const r = raw.toLowerCase();
    if (r.includes('rate limit') || r.includes('email rate'))
      return t('auth.errRateLimit');
    if (r.includes('invalid login') || r.includes('invalid credentials'))
      return t('auth.errInvalidLogin');
    if (r.includes('already registered') || r.includes('already been registered'))
      return t('auth.errAlreadyRegistered');
    if (r.includes('password') && r.includes('6'))
      return t('auth.errPasswordLength');
    if (r.includes('invalid email') || r.includes('valid email'))
      return t('auth.errInvalidEmail');
    if (r.includes('network') || r.includes('fetch'))
      return t('auth.errNetwork');
    return raw;
  };

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert(t('common.error'), t('auth.fillAllFields'));
      return;
    }
    haptics.heavy();
    setLoading(true);
    try {
      if (mode === 'signin') {
        const { error } = await signIn(email, password);
        if (error) Alert.alert(t('auth.signInFailed'), friendlyError(error));
        else router.replace((takePendingRoute() as any) ?? '/(tabs)');
      } else {
        if (!fullName.trim()) {
          Alert.alert(t('common.error'), t('auth.enterFullName'));
          setLoading(false);
          return;
        }
        // used as soon as the new account is signed in (see AuthContext)
        await setPendingReferral(inviteCode || null);
        const { error } = await signUp(email, password, fullName);
        if (error) {
          Alert.alert(t('auth.signUpFailed'), friendlyError(error));
        } else {
          // Try auto-sign-in immediately (works when email confirmation is disabled)
          const { error: signInErr } = await signIn(email, password);
          if (!signInErr) {
            router.replace((takePendingRoute() as any) ?? '/(tabs)');
          } else {
            Alert.alert(
              t('auth.accountCreated'),
              t('auth.accountCreatedConfirm'),
              [{ text: t('common.ok'), onPress: () => setMode('signin') }]
            );
          }
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const field = (
    key: 'name' | 'email' | 'password' | 'invite',
    icon: React.ComponentProps<typeof Ionicons>['name'],
    input: React.ReactNode,
    trailing?: React.ReactNode
  ) => (
    <View
      style={[
        styles.field,
        { backgroundColor: colors.surfaceAlt, borderColor: focusedField === key ? colors.primary : 'transparent' },
      ]}
    >
      <Ionicons name={icon} size={19} color={focusedField === key ? colors.primary : colors.mutedForeground} />
      {input}
      {trailing}
    </View>
  );

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
        {/* Hero */}
        <View style={[styles.hero, { backgroundColor: colors.primary }]}>
          {heroImage ? <Image source={{ uri: sizedImage(heroImage, 480) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} /> : null}
          <LinearGradient colors={['rgba(0,0,0,0.15)', 'rgba(0,0,0,0.75)']} style={StyleSheet.absoluteFill} />
          <View style={[styles.heroTop, { paddingTop: topPadding + 8 }]}>
            <View style={styles.brand}>
              <View style={[styles.logo, { backgroundColor: colors.primary }]}>
                <Ionicons name="fast-food" size={20} color="#fff" />
              </View>
              <Text style={styles.brandText}>FoodRush</Text>
            </View>
            <Pressable
              onPress={() => {
                haptics.light();
                setGuestMode(true);
                router.replace('/(tabs)');
              }}
              style={styles.guestBtn}
              accessibilityRole="button"
            >
              <Text style={styles.guestText}>{t('auth.continueAsGuest')}</Text>
              <Ionicons name="chevron-forward" size={15} color="#fff" />
            </Pressable>
          </View>
          <View style={styles.heroText}>
            <Text style={styles.heroTitle}>{t('auth.heroTitle')}</Text>
            <Text style={styles.heroSub}>{t('auth.heroSub')}</Text>
          </View>
        </View>

        {/* Form sheet */}
        <View style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: insets.bottom + space.xl }]}>
          <View style={[styles.segment, { backgroundColor: colors.surfaceAlt }]}>
            {(['signin', 'signup'] as const).map((m) => {
              const active = mode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => {
                    haptics.selection();
                    setMode(m);
                  }}
                  style={[styles.segmentBtn, active && [{ backgroundColor: colors.card }, styles.segmentActive]]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[type.bodyBold, { color: active ? colors.foreground : colors.mutedForeground }]}>
                    {m === 'signin' ? t('auth.signIn') : t('auth.signUp')}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[type.h1, { color: colors.foreground, marginTop: space.lg }]}>
            {mode === 'signin' ? t('auth.welcomeBack') : t('auth.createAccount')}
          </Text>

          <View style={styles.form}>
            {mode === 'signup' &&
              field(
                'name',
                'person-outline',
                <TextInput
                  style={[styles.input, { color: colors.foreground }]}
                  placeholder={t('auth.fullName')}
                  placeholderTextColor={colors.muted}
                  value={fullName}
                  onChangeText={setFullName}
                  autoCapitalize="words"
                  autoComplete="name"
                  onFocus={() => setFocusedField('name')}
                  onBlur={() => setFocusedField(null)}
                />
              )}

            {field(
              'email',
              'mail-outline',
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                placeholder={t('auth.email')}
                placeholderTextColor={colors.muted}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                onFocus={() => setFocusedField('email')}
                onBlur={() => setFocusedField(null)}
              />
            )}

            {field(
              'password',
              'lock-closed-outline',
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                placeholder={t('auth.password')}
                placeholderTextColor={colors.muted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                onSubmitEditing={handleSubmit}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
              />,
              <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={8} accessibilityRole="button">
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={colors.mutedForeground} />
              </Pressable>
            )}

            {mode === 'signup' &&
              field(
                'invite',
                'gift-outline',
                <TextInput
                  style={[styles.input, { color: colors.foreground }]}
                  placeholder={t('invite.codeOptional')}
                  placeholderTextColor={colors.muted}
                  value={inviteCode}
                  onChangeText={(v) => setInviteCode(v.toUpperCase())}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={6}
                  onFocus={() => setFocusedField('invite')}
                  onBlur={() => setFocusedField(null)}
                />,
                inviteCode ? <Text style={[type.caption, { color: colors.success }]}>{t('invite.freeDeliveryShort')}</Text> : undefined
              )}

            <PressableScale
              onPress={handleSubmit}
              disabled={loading}
              style={[styles.submit, { backgroundColor: colors.primary, opacity: loading ? 0.7 : 1 }]}
              accessibilityRole="button"
            >
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>{mode === 'signin' ? t('auth.signIn') : t('auth.signUp')}</Text>}
            </PressableScale>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: { height: 300, overflow: 'hidden', justifyContent: 'space-between' },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  brandText: { color: '#fff', fontSize: 20, fontFamily: font.extrabold, letterSpacing: -0.3 },
  guestBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 12, height: 34, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.2)' },
  guestText: { color: '#fff', fontSize: 13, fontFamily: font.semibold },
  heroText: { paddingHorizontal: space.md, paddingBottom: space.xxl + space.md, gap: 6 },
  heroTitle: { color: '#fff', fontSize: 28, lineHeight: 34, fontFamily: font.extrabold, letterSpacing: -0.6 },
  heroSub: { color: 'rgba(255,255,255,0.85)', fontSize: 15, fontFamily: font.medium },
  sheet: { flex: 1, marginTop: -space.xl, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: space.md, paddingTop: space.lg },
  segment: { flexDirection: 'row', padding: 4, borderRadius: radius.pill },
  segmentBtn: { flex: 1, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { boxShadow: '0px 1px 4px rgba(0,0,0,0.12)' } as any,
  form: { gap: space.sm, marginTop: space.md },
  field: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 54, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1.5 },
  input: { flex: 1, fontSize: 15, fontFamily: font.medium, padding: 0, outlineStyle: 'none' } as any,
  submit: { height: 56, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: space.xs },
  submitText: { color: '#fff', fontSize: 16, fontFamily: font.bold },
});
