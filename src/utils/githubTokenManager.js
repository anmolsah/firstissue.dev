import { supabase } from "../lib/supabase";

/**
 * Check if user has a valid GitHub token
 */
export const hasValidGitHubToken = async (userId) => {
    try {
        const { data: profile, error } = await supabase
            .from('profiles')
            .select('github_token, github_token_expires_at')
            .eq('id', userId)
            .single();

        if (error || !profile?.github_token) {
            return false;
        }

        // Check expiry
        if (profile.github_token_expires_at) {
            const expiresAt = new Date(profile.github_token_expires_at);
            if (expiresAt < new Date()) {
                return false;
            }
        }

        return true;
    } catch (error) {
        console.error("Error checking GitHub token:", error);
        return false;
    }
};

/**
 * Get GitHub token from database
 */
export const getStoredGitHubToken = async (userId) => {
    try {
        const { data: profile, error } = await supabase
            .from('profiles')
            .select('github_token, github_token_expires_at')
            .eq('id', userId)
            .single();

        if (error) throw error;
        if (!profile?.github_token || Date.parse(profile.github_token_expires_at) <= Date.now()) {
            return null;
        }

        return profile.github_token;
    } catch (error) {
        throw new Error("Could not check your GitHub connection. Please try again.", { cause: error });
    }
};

// A fresh OAuth session can arrive before AuthContext finishes its profile upsert.
// A refreshed Supabase session may no longer carry the GitHub provider token.
export async function getGitHubTokenForUser(userId) {
    const { data, error } = await supabase.auth.getSession();
    if (error || !userId || data.session?.user?.id !== userId) return null;
    return data.session.provider_token || getStoredGitHubToken(userId);
}

/**
 * Clear GitHub token (for logout or reconnect)
 */
export const clearGitHubToken = async (userId) => {
    try {
        const { error } = await supabase
            .from('profiles')
            .update({
                github_token: null,
                github_token_expires_at: null,
                updated_at: new Date().toISOString(),
            })
            .eq('id', userId);

        if (error) {
            console.error("Error clearing GitHub token:", error);
            return false;
        }

        return true;
    } catch (error) {
        console.error("Error in clearGitHubToken:", error);
        return false;
    }
};
