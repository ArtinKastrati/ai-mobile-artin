import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, ActivityIndicator, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PressableScale } from '@/components/ui/PressableScale';
import { Alert } from '@/lib/alert';
import { haptics } from '@/lib/haptics';
import { shareLink } from '@/lib/share';
import { fetchInviteStats, fetchMyReferralCode, redeemReferral, referralLink } from '@/lib/referral';
import { font, radius, space, type } from '@/constants/theme';

/** Invite friends: you both get free delivery. */
export default function InviteScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = usePreferences();
  const { session } = useAuth();
  const { orders } = useData();
  const userId = session?.user?.id;

  const [code, setCode] = useState<string | null>(null);
  const [stats, setStats] = useState({ joined: 0, rewarded: 0, credits: 0 });
  const [loading, setLoading] = useState(true);
  const [friendCode, setFriendCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const isNew = !orders.some((o) => o.status !== 'cancelled');

  const load = useCallback(async () => {
    if (!userId) return;
    const [c, s] = await Promise.all([fetchMyReferralCode(), fetchInviteStats(userId)]);
    setCode(c);
    setStats(s);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const share = async () => {
    if (!code) return;
    haptics.medium();
    const link = referralLink(code);
    const result = await shareLink(t('invite.shareMessage', { code, link }), link);
    if (result === 'copied') Alert.alert(t('invite.copiedTitle'), t('invite.copiedBody'));
  };

  const redeem = async () => {
    if (!friendCode.trim()) return;
    haptics.medium();
    setRedeeming(true);
    const result = await redeemReferral(friendCode);
    setRedeeming(false);
    if (result === 'ok') {
      haptics.notificationSuccess();
      setFriendCode('');
      Alert.alert(t('invite.welcomeTitle'), t('invite.welcomeBody'));
      load();
    } else {
      Alert.alert(t('common.error'), t(`invite.err_${result}`));
    }
  };

  if (!userId) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title={t('invite.title')} fallback="/profile" />
        <Text style={[type.body, { color: colors.mutedForeground, padding: space.lg, textAlign: 'center' }]}>{t('common.signInRequired')}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title={t('invite.title')} fallback="/profile" />
      <ScrollView contentContainerStyle={{ padding: space.md, gap: space.lg, paddingBottom: insets.bottom + 40 }}>
        {/* Hero */}
        <LinearGradient colors={['#F4511E', '#FF8A3D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View style={styles.giftCircle}>
            <Ionicons name="gift" size={30} color="#F4511E" />
          </View>
          <Text style={[type.h1, { color: '#fff', textAlign: 'center' }]}>{t('invite.headline')}</Text>
          <Text style={[type.body, { color: 'rgba(255,255,255,0.9)', textAlign: 'center' }]}>{t('invite.sub')}</Text>

          <View style={styles.codeBox}>
            <Text style={[type.label, { color: 'rgba(255,255,255,0.8)' }]}>{t('invite.yourCode')}</Text>
            {loading ? (
              <ActivityIndicator color="#fff" style={{ height: 40 }} />
            ) : (
              <Text style={styles.code} selectable>{code ?? '——————'}</Text>
            )}
          </View>

          <PressableScale onPress={share} disabled={!code} style={styles.shareBtn} accessibilityRole="button">
            <Ionicons name="share-social" size={18} color="#F4511E" />
            <Text style={[type.bodyBold, { color: '#F4511E' }]}>{t('invite.share')}</Text>
          </PressableScale>
        </LinearGradient>

        {/* Stats */}
        <View style={styles.stats}>
          <View style={[styles.stat, { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons name="people" size={18} color={colors.foreground} />
            <Text style={[type.h2, { color: colors.foreground }]}>{stats.joined}</Text>
            <Text style={[type.caption, { color: colors.mutedForeground }]}>{t('invite.friendsJoined')}</Text>
          </View>
          <View style={[styles.stat, { backgroundColor: colors.successLight }]}>
            <Ionicons name="bicycle" size={18} color={colors.success} />
            <Text style={[type.h2, { color: colors.success }]}>{stats.credits}</Text>
            <Text style={[type.caption, { color: colors.mutedForeground }]}>{t('invite.creditsLeft')}</Text>
          </View>
        </View>

        {/* How it works */}
        <View style={{ gap: space.sm }}>
          <Text style={[type.h3, { color: colors.foreground }]}>{t('invite.howTitle')}</Text>
          {[1, 2, 3].map((n) => (
            <View key={n} style={styles.step}>
              <View style={[styles.stepNum, { backgroundColor: colors.primaryLight }]}>
                <Text style={[type.smallBold, { color: colors.primary }]}>{n}</Text>
              </View>
              <Text style={[type.body, { color: colors.foreground, flex: 1 }]}>{t(`invite.step${n}`)}</Text>
            </View>
          ))}
        </View>

        {/* New here? Use a friend's code */}
        {isNew && (
          <View style={[styles.redeem, { borderColor: colors.border }]}>
            <Text style={[type.bodyBold, { color: colors.foreground }]}>{t('invite.haveCode')}</Text>
            <View style={styles.redeemRow}>
              <TextInput
                value={friendCode}
                onChangeText={(v) => setFriendCode(v.toUpperCase())}
                placeholder="ABC123"
                placeholderTextColor={colors.muted}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={6}
                accessibilityLabel={t('invite.haveCode')}
                style={[styles.redeemInput, { color: colors.foreground, backgroundColor: colors.surfaceAlt }]}
              />
              <Pressable
                onPress={redeem}
                disabled={redeeming || !friendCode.trim()}
                accessibilityRole="button"
                style={[styles.redeemBtn, { backgroundColor: colors.foreground, opacity: redeeming || !friendCode.trim() ? 0.5 : 1 }]}
              >
                {redeeming ? <ActivityIndicator color={colors.background} /> : <Text style={[type.smallBold, { color: colors.background }]}>{t('invite.apply')}</Text>}
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: { borderRadius: radius.xl, padding: space.lg, alignItems: 'center', gap: space.sm },
  giftCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  codeBox: { alignItems: 'center', gap: 2, marginTop: space.xs, paddingVertical: space.sm, paddingHorizontal: space.lg, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.7)' },
  code: { color: '#fff', fontFamily: font.extrabold, fontSize: 32, letterSpacing: 6 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', paddingHorizontal: space.lg, height: 48, borderRadius: radius.pill, marginTop: space.xs },
  stats: { flexDirection: 'row', gap: space.sm },
  stat: { flex: 1, padding: space.md, borderRadius: radius.lg, gap: 2 },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepNum: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  redeem: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  redeemRow: { flexDirection: 'row', gap: space.sm },
  redeemInput: { flex: 1, height: 46, borderRadius: radius.md, paddingHorizontal: 14, fontFamily: font.bold, fontSize: 16, letterSpacing: 3 },
  redeemBtn: { paddingHorizontal: space.lg, height: 46, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
