const API_VERSION = 'v27.0';

export async function inspectReel(code, env = process.env) {
  const userId = env.INSTAGRAM_USER_ID;
  const token = env.INSTAGRAM_ACCESS_TOKEN;
  if (!/^[\w-]{3,40}$/.test(code || '') || !/^\d+$/.test(userId || '') || !token) return null;

  const url = new URL(`https://graph.instagram.com/${API_VERSION}/${userId}/media`);
  // shortcut: inspect only 50 recent media items; paginate if older owned reels need matching.
  url.search = new URLSearchParams({
    fields: 'caption,permalink,shortcode,username',
    limit: '50',
    access_token: token
  });

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(2500),
      redirect: 'manual',
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) return null;
    const { data } = await response.json();
    const media = data?.find(item => {
      if (item.shortcode === code) return true;
      try {
        const permalink = new URL(item.permalink);
        return ['instagram.com', 'www.instagram.com'].includes(permalink.hostname) &&
          permalink.pathname.split('/').filter(Boolean).at(-1) === code;
      } catch { return false; }
    });
    return media?.username ? { handle: media.username, text: media.caption || '' } : null;
  } catch {
    return null;
  }
}
