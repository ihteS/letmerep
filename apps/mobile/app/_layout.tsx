import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { colors, MotionProvider } from '../lib/theme';

const queryClient = new QueryClient();
export default function Layout() {
  return <QueryClientProvider client={queryClient}>
    <MotionProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }} />
    </MotionProvider>
  </QueryClientProvider>;
}
