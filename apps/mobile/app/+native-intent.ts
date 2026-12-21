// Route Supabase's code back to the same screen on both cold and warm starts.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  if (!path.startsWith('letmerep://auth/callback')) return path;
  try {
    const url = new URL(path);
    if (url.host !== 'auth' || url.pathname !== '/callback') return '/';
    const code = url.searchParams.get('code');
    const flowId = url.searchParams.get('sb_flow_id');
    if (code && !url.searchParams.has('error')) {
      return '/?code=' + encodeURIComponent(code) + (flowId ? '&flow=' + encodeURIComponent(flowId) : '');
    }
  } catch { /* An invalid link belongs on the sign-in screen. */ }
  return '/?linkError=1';
}
