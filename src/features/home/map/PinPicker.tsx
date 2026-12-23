/**
 * Choosing a place: a tap on the map, or Use My Location where the browser offers it. Nothing asks for the location by
 * itself, only this button.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { semantic, spacing } from '@/theme';
import { Button, Icon, Text } from '@/ui';

import { roundPin, type AreaShape, type Pin } from '../geo';
import { MAP_AVAILABLE, MapView } from './MapView';

const canLocate = () =>
  Platform.OS === 'web' && typeof navigator !== 'undefined' && Boolean(navigator.geolocation);

export function UseMyLocation({
  onPin,
  testID = 'use-my-location',
}: {
  onPin: (pin: Pin) => void;
  testID?: string;
}) {
  const { t } = useTranslation();
  const [state, setState] = useState<'idle' | 'asking' | 'refused' | 'failed'>('idle');
  if (!canLocate()) return null;
  const ask = () => {
    setState('asking');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setState('idle');
        onPin(roundPin({ lat: coords.latitude, lng: coords.longitude }));
      },
      // 1: the person said no, or the browser is set to say no.
      (error) => setState(error.code === 1 ? 'refused' : 'failed'),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  };
  return (
    <View style={styles.stack}>
      <Button
        label={t('homeVisits.map.useMyLocation')}
        icon="locate"
        variant="secondary"
        size="md"
        loading={state === 'asking'}
        onPress={ask}
        testID={testID}
      />
      {state === 'refused' || state === 'failed' ? (
        <Text variant="small" color="textSecondary" accessibilityLiveRegion="polite">
          {t(
            state === 'refused'
              ? 'homeVisits.map.locationRefused'
              : 'homeVisits.map.locationFailed',
          )}
        </Text>
      ) : null}
    </View>
  );
}

export function PinPicker({
  value,
  onChange,
  center,
  zoom,
  salon,
  areas,
  label,
  hint,
  onFail,
  testID,
}: {
  value: Pin | null;
  onChange: (pin: Pin) => void;
  center: Pin;
  zoom?: number;
  salon?: Pin | null;
  areas?: AreaShape[];
  label: string;
  hint?: string;
  onFail?: () => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  return (
    <View style={styles.stack}>
      <Text variant="bodyStrong">{label}</Text>
      {hint && MAP_AVAILABLE && !failed ? (
        <Text variant="small" color="textSecondary">
          {hint}
        </Text>
      ) : null}
      <MapView
        center={center}
        zoom={zoom}
        pin={value}
        onPin={onChange}
        salon={salon}
        areas={areas}
        label={label}
        onFail={() => {
          setFailed(true);
          onFail?.();
        }}
        testID={testID}
      />
      <UseMyLocation onPin={onChange} testID={`${testID}-locate`} />
      {value ? (
        <View style={styles.row} testID={`${testID}-set`}>
          <Icon name="check" size={14} color={semantic.success.pressed} />
          <Text variant="small" color="textSecondary">
            {t('homeVisits.map.pinSet')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
