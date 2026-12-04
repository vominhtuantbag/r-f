import React from 'react';
import { Stack } from 'expo-router';
import { BRAND } from '../../src/theme/brand';

export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: BRAND.bg },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="documents" />
      <Stack.Screen name="vehicle" />
    </Stack>
  );
}
