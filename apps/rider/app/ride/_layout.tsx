import React from 'react';
import { Stack } from 'expo-router';
import { RideBookingProvider } from '../../src/features/ride/context/RideBookingContext';

export default function RideLayout() {
  return (
    <RideBookingProvider>
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="book" />
        <Stack.Screen name="confirm" />
        <Stack.Screen name="map-pick" />
        <Stack.Screen name="[id]/searching" />
        <Stack.Screen name="[id]/tracking" />
      </Stack>
    </RideBookingProvider>
  );
}
