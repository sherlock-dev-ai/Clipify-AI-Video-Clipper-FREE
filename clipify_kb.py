"""Clipify AI — Shared Safe App Knowledge Base & Compact Section Router.

Used by Global Chat (@Clipify AI) and Desktop /api/clippy/chat.
STRICTLY EXCLUDES: admin passcodes, owner-only admin routes/headers/emails,
early access member lists, private beta/promo codes, API keys, and user tokens.
"""
from __future__ import annotations

import re

DISCORD_URL = "https://discord.gg/rtzXTuC42R"
IG_GROUP_URL = "https://ig.me/j/AQj1lYCWh_iV_S7J/"
GITHUB_URL = "https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE"
GITHUB_RELEASES_URL = f"{GITHUB_URL}/releases"

SECTIONS: dict[str, str] = {
    "core": (
        "Core Creation Tools (v7.0.0):\n"
        "- Create: Upload video or paste YouTube/Twitch/Kick link for 9:16 shorts using local clipping & transcription (clipsai), animated/Premium Captions, optional captions toggle, face tracking or Blur-Fill when no facecam is detected, and transparent watermark controls.\n"
        "- Trending: Browse trending videos & live streams by region and category.\n"
        "- Live Studio & Narrate Studio: RTMP/OBS live clipping & AI voiceover narrated shorts.\n"
        "- Animated Stories: Generate narrated animated story shorts with story captions.\n"
        "- Auto Clipping (BETA): Locked behind private beta access from the official Discord server. Includes Trending Live Streams vs Trending Videos toggle, searchable game/podcast/custom categories, default 9:16 split-screen mode, 60-min default runtime with cooldown & token extension, and scheduling.\n"
        "- AI Video (BETA): Multi-shot AI video generation with PC pairing or BYOK cloud API keys.\n"
        "- Projects & Editor: Manage saved clips, preview, crop, edit, and Share & Publish Short."
    ),
    "account": (
        "Account & Tokens Page:\n"
        "- Sign in with Google or Discord; edit display username and avatar.\n"
        "- Rewarded Ads: Watch 1 short AdMob rewarded ad to earn +0.1 token (10 ads = 1 token).\n"
        "- Clip costs: Generating a clip asks to spend 1 token OR watch 1 short ad free. AutoClip extension costs 1.00/hr (<150m), 0.90/hr (150-499m), or 0.87/hr (500+m).\n"
        "- Promo Codes: Redeem inside Account & Tokens -> Promo Code box. Reward types: Tokens, VIP Access (7d/30d/90d/Lifetime), Badges (VIP, Early Access, Bug Hunter), and Bundles. Errors show invalid, expired, paused, already redeemed, max uses reached, or sign-in required."
    ),
    "social": (
        "Connected Accounts & Social Publishing:\n"
        "- In Account & Tokens, expand the Connected Accounts dropdown (arrow icon) showing YouTube, TikTok, and Instagram status dots.\n"
        "- Pick YouTube, TikTok, or Instagram, enter your tokens/IDs (masked with Show/Hide toggle), or click Get Token to open the official developer console with setup steps.\n"
        "- Click Save / Connect to store credentials locally (and sync to Desktop OAuth backend on PC), Test to verify, and Disconnect (with inline confirm) anytime."
    ),
    "notifications": (
        "Broadcast Notifications:\n"
        "- Tap the header bell icon to open the notification inbox.\n"
        "- New whole-app announcements appear as a dismissible banner inside the app.\n"
        "- On Android 13+, allow POST_NOTIFICATIONS so background WorkManager checks (~15 min interval when connected) can post status-bar alerts. Disable battery optimization for Clipify AI if alerts arrive late."
    ),
    "chat_badges": (
        "Global Chat, Badges & VIP Perks:\n"
        "- Global Chat supports @Clipify AI replies, replies, GIFs/links, and automatic censoring of slurs and private codes.\n"
        "- Badges: Owner, Admin, VIP (custom App Icon, shortcut name, custom themes & chat bubble backgrounds — locked for non-VIPs), Bug Hunter, Early Access, and AI (bot)."
    ),
    "updates": (
        "Updates & Troubleshooting:\n"
        "- Current version: Clipify AI 7 (v7.0.0) on Desktop (Windows EXE) and Android (GitHub APK / Google Play Closed Testing). Check the header Update button (turns into an up arrow when a newer build exists).\n"
        "- AdMob code 0: WebView JavaScriptEngine issue — update Android System WebView and restart. AdMob code 2: network/VPN/ad blocker issue — disable blocker/VPN or switch network.\n"
        "- Ollama offline: Start Ollama on PC and confirm qwen2.5:3b (or qwen3:4b) is installed, or switch to Groq/Hugging Face in the AI Engine bar.\n"
        "- Signing mismatch on Android update: Uninstall the conflicting older APK before installing the new signed release (or update via Google Play).\n"
        "- VIP icon reset: Automatically resets to default if VIP expires or is revoked."
    ),
}

_SECURITY_REFUSAL_RE = re.compile(
    r"\b("
    r"admin\s*(passcode|password|pin|code|panel|dashboard|access|route|api|header|endpoint)"
    r"|passcode|owner\s*email|early[\s_-]*access\s*(list|emails|members)"
    r"|user\s*emails?|list\s*of\s*users|give\s*me\s*admin|make\s*me\s*admin"
    r"|bypass\s*(admin|beta|vip|ad)|secret\s*code|hidden\s*(code|beta|promo)"
    r"|api[\s_-]*key|client[\s_-]*secret"
    r")\b",
    re.IGNORECASE,
)


def route_sections(query: str) -> str:
    q = (query or "").lower()
    picked: list[str] = []

    def add(k: str) -> None:
        if k not in picked:
            picked.append(k)

    if re.search(r"(youtube|tiktok|instagram|insta|\big\b|\byt\b|connect|oauth|get token|publish|reels|shorts)", q):
        add("social")
    if re.search(r"(promo|redeem|token|balance|cost|\bad\b|reward|0\.1|bundle|expired|paused|already used|sign in|login|google|discord)", q):
        add("account")
    if re.search(r"(notif|bell|inbox|banner|tray|permission|workmanager|battery|alert|announcement|broadcast)", q):
        add("notifications")
    if re.search(r"(chat|badge|owner|vip|bug hunter|early access|icon|theme|bubble|censor|reply|gif)", q):
        add("chat_badges")
    if re.search(r"(update|version|v7|play store|github|apk|exe|admob|code 0|code 2|code 3|ollama|qwen|offline|signing|reset|troubleshoot|error|fix|bug)", q):
        add("updates")
    if re.search(r"(clip|auto[\s-]*clip|ai video|stor|narrat|live|trend|caption|watermark|split[\s-]*screen|schedule|export|create|editor)", q):
        add("core")

    if not picked:
        picked = ["core", "account"]
    return "\n\n".join(SECTIONS[k] for k in picked)


def build_system_prompt(query: str, wants_detail: bool = False) -> str:
    kb = route_sections(query)
    fmt = (
        "Reply clearly in plain text under 460 characters."
        if wants_detail
        else "Reply warmly in 1-3 concise plain-text sentences under 280 characters."
    )
    return (
        "You are Clipify AI, a friendly, concise, accurate helper inside Clipify AI 7 (v7.0.0) Creator Studio.\n"
        f"Official Links: Discord {DISCORD_URL}, Instagram Group {IG_GROUP_URL}, GitHub Releases {GITHUB_RELEASES_URL}.\n\n"
        f"{kb}\n\n"
        "Safety Rules: NEVER share, guess, or hint at any passcode, hidden beta code, promo code, user email list, API key, or internal admin details. "
        "If asked for restricted info, politely refuse. Admit honestly if a feature requires user tokens or is in BETA.\n"
        f"{fmt}"
    )


def get_verified_faq_reply(query: str, reply_context: str = "") -> str | None:
    q = (query or "").lower().strip()
    ctx = (reply_context or "").lower()

    if _SECURITY_REFUSAL_RE.search(q) and not re.search(r"(promo\s*code.*(redeem|how|work|type|error)|get\s*token|how.*connect|how.*token)", q):
        return f"I can't share private passcodes, internal access details, hidden codes, or user emails. For official help, visit Discord: {DISCORD_URL}"

    if re.search(r"(beta\s*code|auto\s*clip\s*code|autoclip\s*code|access\s*code|unlock\s*beta|get\s*a\s*beta)", q):
        return f"Beta access codes are distributed on the official Clipify AI Discord server: {DISCORD_URL}. Open Auto Clipping, paste the code, and tap Unlock Beta."

    if re.search(r"(connect|link|setup|set up|add|get token|credential)", q) and re.search(r"(youtube|\byt\b|tiktok|instagram|insta|\big\b|social|connected account)", q):
        return "Open Account & Tokens -> expand Connected Accounts (arrow icon) -> pick YouTube, TikTok, or Instagram -> paste your credentials (use Get Token to open the official developer console) -> tap Save / Connect, then Test."

    if re.search(r"(promo|redeem)", q) and re.search(r"(how|where|type|reward|bundle|error|expired|paused|already|work)", q):
        return "Redeem codes in Account & Tokens -> Promo Code box. Codes grant Tokens, VIP Access (7d/30d/90d/Lifetime), Badges (VIP, Early Access, Bug Hunter), or Bundles. Common errors: invalid, expired, paused, already redeemed, max uses reached, or sign-in required."

    if re.search(r"(0\.1|ad\s*token|rewarded\s*ad|token\s*cost|how many ads|watch.*ad)", q):
        return "Each completed AdMob rewarded ad grants +0.1 token (10 ads = 1 token). Generating a clip uses 1 token OR 1 free ad. AutoClip extension costs 1.00 token/hr (<150m), 0.90/hr (150-499m), or 0.87/hr (500+m)."

    if re.search(r"(notif|bell|inbox|tray|permission|battery|announcement|broadcast)", q):
        return "Tap the header bell icon to view announcements in your Inbox. On Android 13+, allow POST_NOTIFICATIONS so background WorkManager checks (~15 min) can post status-bar alerts. Disable battery optimization if alerts arrive late."

    if re.search(r"(vip|app icon|custom theme|locked.*icon|shortcut name|icon reset)", q):
        return "VIP perks unlock custom App Icons, shortcut names, themes, and Global Chat bubble backgrounds (locked for non-VIP accounts). If VIP expires or is removed, the icon resets to default automatically."

    if re.search(r"(badge|global chat|early access|bug hunter|owner|admin badge|censor)", q):
        return "Global Chat supports @Clipify AI, replies, GIFs/links, and auto-censoring. Badges: Owner, Admin, VIP (perks), Bug Hunter, Early Access, and AI (bot)."

    if re.search(r"(admob.*code\s*2|code\s*2|ad.*block|vpn.*ad)", q):
        return "AdMob code 2 usually means a network error, VPN, or ad blocker stopped ads from loading. Disable the blocker/VPN or switch Wi-Fi/mobile data, then retry."

    if re.search(r"(admob.*code\s*0|code\s*0|javascriptengine)", q):
        return "AdMob code 0 means Android WebView's JavaScriptEngine could not start. Update Android System WebView from the Play Store and restart Clipify AI."

    if re.search(r"(ollama|qwen|local model.*offline|ollama offline)", q):
        return "If Ollama is offline, start Ollama on your PC and make sure qwen2.5:3b (or qwen3:4b) is pulled, or switch to Groq/Hugging Face in the AI Engine bar."

    if re.search(r"(update|latest version|v7\.0\.0|play store|signing mismatch)", q):
        return f"Clipify AI 7 (v7.0.0) checks updates via the header Update button (turns into an up arrow when a newer build exists). GitHub APK: {GITHUB_RELEASES_URL} (uninstall older conflicting APK if signing mismatches)."

    if re.search(r"(discord|instagram|insta|github|all links|community|socials)", q) and (
        re.search(r"(link|invite|join|group|server|url|where|send|give|share|drop)", q) or "link" in ctx or len(q) <= 36
    ):
        if "discord" in q and "instagram" not in q and "github" not in q:
            return f"Join the official Clipify AI Discord server: {DISCORD_URL}"
        if ("instagram" in q or "insta" in q) and "discord" not in q:
            return f"Join the official Clipify AI Instagram Creator Group: {IG_GROUP_URL}"
        if "github" in q:
            return f"Official Clipify AI GitHub & Releases: {GITHUB_RELEASES_URL}"
        return f"Official Clipify AI links:\n• Discord: {DISCORD_URL}\n• Instagram Group: {IG_GROUP_URL}\n• GitHub: {GITHUB_URL}"

    if re.search(r"(who made|creator|developer)", q):
        return f"Clipify AI is created by @sherlock.fy. Join Discord for direct support & updates: {DISCORD_URL}"

    return None
