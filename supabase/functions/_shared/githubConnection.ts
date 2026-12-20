import type { createAdminClient } from './supabaseClient.ts';

// userId must come from auth.getUser(), never a request parameter.
export async function storedGitHubToken(admin: ReturnType<typeof createAdminClient>, userId: string) {
  const { data, error } = await admin.from('github_connections')
    .select('access_token').eq('user_id', userId)
    .gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) throw new Error('Could not check the GitHub connection.');
  return data?.access_token || '';
}
