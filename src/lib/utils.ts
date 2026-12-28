export const getURL = () => {
    let url =
        process?.env?.NEXT_PUBLIC_SITE_URL ?? // Set this to your site URL in production
        process?.env?.NEXT_PUBLIC_VERCEL_URL ?? // Automatically set by Vercel for preview deployments
        'http://localhost:3000/';

    // Make sure to include `https://` when not localhost
    url = url.includes('http') ? url : `https://${url}`;

    // Make sure to include a trailing slash
    url = url.endsWith('/') ? url : `${url}/`;

    return url;
};

type UserLike = {
    user_metadata?: Record<string, unknown> | null;
    identities?: Array<{
        provider?: string;
        identity_data?: Record<string, unknown> | null;
    }> | null;
} | null | undefined;

function extractName(data: Record<string, unknown> | null | undefined): string {
    if (!data) return '';
    const candidates = [data.full_name, data.name, data.u_name, data.displayName];
    for (const value of candidates) {
        if (typeof value === 'string' && value.trim()) {
            return value.trim();
        }
    }
    const given = typeof data.given_name === 'string' ? data.given_name.trim() : '';
    const family = typeof data.family_name === 'string' ? data.family_name.trim() : '';
    return [given, family].filter(Boolean).join(' ');
}

export function getDisplayNameFromUser(user: UserLike): string {
    if (!user) return '';

    const fromMeta = extractName(user.user_metadata);
    if (fromMeta) return fromMeta;

    const identities = user.identities || [];
    const googleIdentity = identities.find((id) => id.provider === 'google');
    const fromGoogle = extractName(googleIdentity?.identity_data);
    if (fromGoogle) return fromGoogle;

    for (const identity of identities) {
        const fromIdentity = extractName(identity.identity_data);
        if (fromIdentity) return fromIdentity;
    }

    return '';
}
