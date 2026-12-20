import { supabase } from "../lib/supabase";


export async function hasValidGitHubToken(userId) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!userId || session?.user?.id !== userId) return false;
  if (session.provider_token) return true;
  const { data, error } = await supabase.rpc('has_my_github_token');
  return !error && data === true;
}

export async function clearGitHubToken(userId) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!userId || session?.user?.id !== userId) return false;
  const { error } = await supabase.rpc('clear_my_github_token');
  return !error;
}
