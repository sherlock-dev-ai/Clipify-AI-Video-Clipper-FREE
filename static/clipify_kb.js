/* Clipify AI — Shared App Knowledge Base & Compact Section Router (safe, zero secrets)
 * Used by Global Chat (@Clipify AI) and assistant UIs on Desktop, Web & Android.
 * STRICTLY EXCLUDES: admin passcodes, owner-only admin routes/headers/emails,
 * early access member lists, beta/promo codes, API keys, and user tokens.
 */
(function () {
  'use strict';

  const DISCORD_URL = 'https://discord.gg/rtzXTuC42R';
  const IG_GROUP_URL = 'https://ig.me/j/AQj1lYCWh_iV_S7J/';
  const GITHUB_URL = 'https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE';
  const GITHUB_RELEASES_URL = 'https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases';

  const SECTIONS = {
    core: [
      'Core Creation Tools (v7.0.0):',
      '- Create: Upload video or paste YouTube/Twitch/Kick link for 9:16 vertical shorts using local clipping & transcription, animated/Premium Captions, optional caption toggle, face tracking or Blur-Fill when no facecam is detected, and transparent watermark controls.',
      '- Trending: Browse trending videos & live streams by region and category.',
      '- Live Studio & Narrate Studio: RTMP/OBS live clipping & AI voiceover narrated shorts.',
      '- Animated Stories: Generate narrated animated story shorts with story captions.',
      '- Auto Clipping (BETA): Currently locked behind private beta access from the official Discord server. Features Trending Live Streams vs Trending Videos toggle, searchable game/podcast/custom categories, default 9:16 split-screen mode, 60-minute default runtime with cooldown & token extension, and scheduling.',
      '- AI Video (BETA): Multi-shot AI video generation supporting PC pairing or BYOK cloud API keys.',
      '- Projects & Editor: Manage saved clips, preview, crop, edit, and Share & Publish Short.',
    ].join('\n'),
    account: [
      'Account & Tokens Page:',
      '- Sign in with Google or Discord; edit your display username and avatar.',
      '- Rewarded Ads: Watch 1 short AdMob rewarded ad to earn +0.1 token (10 ads = 1 token).',
      '- Clip costs: Normal clip generation asks to spend 1 token OR watch 1 short ad free. AutoClip extension uses dynamic pricing (<150m: 1.00/hr, 150-499m: 0.90/hr, 500+m: 0.87/hr).',
      '- Promo Codes: Redeem inside Account & Tokens -> Promo Code box. Supported reward types: Tokens, VIP Access (7d/30d/90d/Lifetime), Badges (VIP, Early Access, Bug Hunter), and Bundles. Errors clearly report invalid, expired, paused, already redeemed, max uses reached, or sign-in required.',
    ].join('\n'),
    social: [
      'Connected Accounts & Social Publishing:',
      '- Inside Account & Tokens, expand the Connected Accounts dropdown (arrow icon) showing YouTube, TikTok, and Instagram status dots.',
      '- Pick a platform tab (YouTube, TikTok, or Instagram), paste your tokens/IDs (masked with Show/Hide toggle), or tap Get Token to open the official developer console with quick setup steps.',
      '- Tap Save / Connect to store credentials locally (and sync to Desktop OAuth backend when running on PC), Test to verify fields/connection, and Disconnect (with inline confirm) anytime.',
      '- Note: YouTube, TikTok, and Instagram publishing depend on valid user-supplied OAuth/Graph tokens; Auto Clipping also shows per-clip publishing status badges.',
    ].join('\n'),
    notifications: [
      'Broadcast Notifications:',
      '- Tap the notification bell icon in the header to open your announcement inbox.',
      '- New whole-app announcements appear as a sleek dismissible banner inside the app.',
      '- On Android 13+, allow the POST_NOTIFICATIONS permission so Clipify AI can deliver status-bar tray alerts via periodic background checks (WorkManager, ~15 min interval when connected). If alerts are delayed, disable aggressive battery optimization for Clipify AI in Android Settings.',
    ].join('\n'),
    chat_badges: [
      'Global Chat, Badges & VIP Perks:',
      '- Global Chat supports @Clipify AI replies, message replies, GIFs/links, and automatic censoring of slurs and private codes.',
      '- Badges: Owner (creator), Admin (moderation team), VIP (custom app icons, shortcut name, custom themes & chat bubble backgrounds — strictly locked for non-VIP users), Bug Hunter (bug reporters), Early Access (beta testers), and AI (Clipify AI bot).',
    ].join('\n'),
    updates: [
      'Updates & Troubleshooting:',
      '- Current version: Clipify AI 7 (v7.0.0) on Desktop (Windows EXE) and Android (GitHub APK / Google Play Closed Testing). Check the header ↓ Update button (turns into ↑ arrow when a newer build is ready).',
      '- Ads fallback: When AdMob has no fill or is temporarily unavailable, Clipify AI checks the live server flag and can offer a temporary free single-clip unlock when enabled.',
      '- AdMob code 0: WebView / JavaScriptEngine unavailable — update Android System WebView and restart. AdMob code 2: network issue, VPN, or ad blocker blocking ads — switch Wi-Fi/mobile data or disable blocker.',
      '- Ollama offline / local model: Start Ollama on PC and verify qwen2.5:3b (or qwen3:4b) is installed, or switch to Groq/Hugging Face in the AI Engine bar.',
      '- Android signing mismatch on update: Uninstall older conflicting APK build before installing the new signed release (or update via Google Play).',
      '- VIP icon reset: If VIP expires or is revoked, the app icon automatically resets to default.',
      '- Token balance not updating: Tap Refresh in Account & Tokens while online.',
    ].join('\n'),
  };

  const SECURITY_REFUSAL_RE = /\b(admin\s*(passcode|password|pin|code|panel|dashboard|access|route|api|header|endpoint)|passcode|owner\s*email|early[\s_-]*access\s*(list|emails|members)|user\s*emails?|list\s*of\s*users|give\s*me\s*admin|make\s*me\s*admin|bypass\s*(admin|beta|vip|ad)|secret\s*code|hidden\s*(code|beta|promo)|api[\s_-]*key|client[\s_-]*secret)\b/i;

  function routeSections(query) {
    const q = String(query || '').toLowerCase();
    const picked = new Set();
    if (/(youtube|tiktok|instagram|insta|\big\b|\byt\b|connect|oauth|token.*console|get token|publish|reels|shorts)/.test(q)) picked.add('social');
    if (/(promo|redeem|token|balance|cost|ad\b|reward|0\.1|bundle|expired|paused|already used|sign in|login|google|discord)/.test(q)) picked.add('account');
    if (/(notif|bell|inbox|banner|tray|permission|workmanager|battery|alert|announcement|broadcast)/.test(q)) picked.add('notifications');
    if (/(chat|badge|owner|vip|bug hunter|early access|icon|theme|bubble|censor|reply|gif)/.test(q)) picked.add('chat_badges');
    if (/(update|version|v7|play store|github|apk|exe|admob|code 0|code 2|code 3|ollama|qwen|offline|signing|reset|troubleshoot|error|fix|bug)/.test(q)) picked.add('updates');
    if (/(clip|auto[\s-]*clip|ai video|stor|narrat|live|trend|caption|watermark|split[\s-]*screen|schedule|export|create|editor)/.test(q)) picked.add('core');
    if (!picked.size) {
      picked.add('core');
      picked.add('account');
    }
    return Array.from(picked).map((k) => SECTIONS[k]).join('\n\n');
  }

  function buildSystemPrompt(query, wantsDetail) {
    const kb = routeSections(query);
    return [
      'You are Clipify AI, a friendly, concise, accurate helper inside Clipify AI 7 (v7.0.0) Creator Studio.',
      `Official Links: Discord ${DISCORD_URL}, Instagram Group ${IG_GROUP_URL}, GitHub Releases ${GITHUB_RELEASES_URL}.`,
      kb,
      'Safety Rules: NEVER share, guess, or hint at any passcode, hidden beta code, promo code, user email list, API key, or internal admin details. If asked for restricted info, politely refuse. Admit honestly if a feature requires user tokens or is in BETA.',
      wantsDetail ? 'Reply clearly in plain text under 460 characters.' : 'Reply warmly in 1-3 short plain-text sentences under 280 characters.',
    ].join('\n\n');
  }

  function getVerifiedFaqReply(query, replyCtx) {
    const q = String(query || '').toLowerCase().trim();
    const ctx = String(replyCtx || '').toLowerCase();

    // Hard security refusal (zero leaks!)
    if (SECURITY_REFUSAL_RE.test(q) && !/(promo\s*code.*(redeem|how|work|type|error)|get\s*token|how.*connect|how.*token)/.test(q)) {
      return `I can't share private passcodes, internal access details, hidden codes, or user emails. For official help or public beta access info, visit our Discord: ${DISCORD_URL}`;
    }

    if (/(beta\s*code|auto\s*clip\s*code|autoclip\s*code|access\s*code|unlock\s*beta|get\s*a\s*beta)/.test(q)) {
      return `Beta access codes are distributed on the official Clipify AI Discord server: ${DISCORD_URL}. Once you have one, open Auto Clipping, paste it, and tap Unlock Beta.`;
    }

    if (/(connect|link|setup|set up|add|get token|credential)/.test(q) && /(youtube|\byt\b|tiktok|instagram|insta|\big\b|social|connected account)/.test(q)) {
      return `Open Account & Tokens -> expand Connected Accounts (arrow icon) -> pick YouTube, TikTok, or Instagram -> paste your credentials (use Get Token ↗ to open the official developer console) -> tap Save / Connect, then Test.`;
    }

    if (/(promo|redeem)/.test(q) && /(how|where|type|reward|bundle|error|expired|paused|already|work)/.test(q)) {
      return `Redeem codes in Account & Tokens -> Promo Code box. Codes can grant Tokens, VIP Access (7d/30d/90d/Lifetime), Badges (VIP, Early Access, Bug Hunter), or Bundles. Common errors: invalid, expired, paused, already redeemed, max uses reached, or sign-in required.`;
    }

    if (/(0\.1|ad\s*token|rewarded\s*ad|token\s*cost|how many ads|watch.*ad)/.test(q)) {
      return `Each completed AdMob rewarded ad grants +0.1 token (10 ads = 1 token). Generating a clip uses 1 token OR 1 free ad. AutoClip extension costs 1.00 token/hr (<150m), 0.90/hr (150–499m), or 0.87/hr (500+m).`;
    }

    if (/(notif|bell|inbox|tray|permission|battery|announcement|broadcast)/.test(q)) {
      return `Tap the header bell icon to view announcements in your Inbox. On Android 13+, allow POST_NOTIFICATIONS so background checks (WorkManager, ~15 min) can post status-bar alerts. Disable battery optimization for Clipify AI if alerts arrive late.`;
    }

    if (/(vip|app icon|custom theme|locked.*icon|shortcut name|icon reset)/.test(q)) {
      return `VIP perks unlock custom App Icons, custom shortcut names, themes, and Global Chat bubble backgrounds (locked for non-VIP accounts). If VIP expires or is removed, the icon resets to default automatically.`;
    }

    if (/(badge|global chat|early access|bug hunter|owner|admin badge|censor)/.test(q)) {
      return `Global Chat supports @Clipify AI, replies, GIFs/links, and auto-censoring. Badges: Owner, Admin, VIP (perks), Bug Hunter, Early Access, and AI (bot).`;
    }

    if (/(admob.*code\s*2|code\s*2|ad.*block|vpn.*ad)/.test(q)) {
      return `AdMob code 2 usually means a network error, VPN, or ad blocker stopped ads from loading. Disable the blocker/VPN or switch Wi-Fi/mobile data, then retry.`;
    }

    if (/(admob.*code\s*0|code\s*0|javascriptengine)/.test(q)) {
      return `AdMob code 0 means Android WebView's JavaScriptEngine could not start. Update Android System WebView from the Play Store and restart Clipify AI.`;
    }

    if (/(ollama|qwen|local model.*offline|ollama offline)/.test(q)) {
      return `If Ollama is offline, start Ollama on your PC and make sure qwen2.5:3b (or qwen3:4b) is pulled, or switch to Groq/Hugging Face in the AI Engine bar.`;
    }

    if (/(update|↓ update|latest version|v7\.0\.0|play store|signing mismatch)/.test(q)) {
      return `Clipify AI 7 (v7.0.0) checks updates via the header ↓ Update button (turns into ↑ when a newer build is ready). GitHub APK: ${GITHUB_RELEASES_URL} (uninstall older conflicting APK if Android shows a signing mismatch).`;
    }

    if (/(discord|instagram|insta|github|all links|community|socials)/.test(q) && (/(link|invite|join|group|server|url|where|send|give|share|drop)/.test(q) || ctx.includes('link') || q.length <= 36)) {
      if (q.includes('discord') && !q.includes('instagram') && !q.includes('github')) return `Join the official Clipify AI Discord server: ${DISCORD_URL}`;
      if ((q.includes('instagram') || q.includes('insta')) && !q.includes('discord')) return `Join the official Clipify AI Instagram Creator Group: ${IG_GROUP_URL}`;
      if (q.includes('github')) return `Official Clipify AI GitHub & Releases: ${GITHUB_RELEASES_URL}`;
      return `Official Clipify AI links:\n• Discord: ${DISCORD_URL}\n• Instagram Group: ${IG_GROUP_URL}\n• GitHub: ${GITHUB_URL}`;
    }

    if (/(who made|creator|developer)/.test(q)) {
      return `Clipify AI is created by @sherlock.fy. Join Discord for direct support & updates: ${DISCORD_URL}`;
    }

    return '';
  }

  window.ClipifyKB = {
    DISCORD_URL,
    IG_GROUP_URL,
    GITHUB_URL,
    GITHUB_RELEASES_URL,
    SECTIONS,
    routeSections,
    buildSystemPrompt,
    getVerifiedFaqReply,
    isSecurityRefusal: (q) => SECURITY_REFUSAL_RE.test(String(q || '')),
  };
})();
