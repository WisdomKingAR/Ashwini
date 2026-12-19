import React from 'react';
import { router } from 'expo-router';
import { HomeScreen } from '@/features/home';
import { useServerStatus } from '@/shared/api';

export default function HomeRoute() {
  const status = useServerStatus();
  return (
    <HomeScreen
      serverStatus={status}
      onTryCrew={() => router.push('/crew')}
      onSeeEvidence={() => router.push('/evidence')}
      onOpenHospital={() => router.push('/hospital')}
    />
  );
}
