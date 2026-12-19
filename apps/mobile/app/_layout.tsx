import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const queryClient = new QueryClient();
export default function Layout() {
  return <QueryClientProvider client={queryClient}><Stack screenOptions={{ headerStyle: { backgroundColor: '#102c30' }, headerTintColor: 'white', contentStyle: { backgroundColor: '#101e21' } }} /></QueryClientProvider>;
}
