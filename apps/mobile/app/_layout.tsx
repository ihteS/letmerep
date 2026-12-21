import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const queryClient = new QueryClient();
export default function Layout() {
  return <QueryClientProvider client={queryClient}><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#0a2022' } }} /></QueryClientProvider>;
}
