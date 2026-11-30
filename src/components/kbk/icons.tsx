'use client';

/**
 * KBK Icon-Set — PixelFlow-basiert.
 *
 * Standard-Icons (play, chat, mic, eye, volume, etc.) liegen direkt unter
 * /public/icons/pixel/*.png (110 Stück aus PixelFlow Mini Round 1).
 *
 * KBK-Custom-Icons (15 Stück, lightning/flame/sparkle/auraPulse/camera/
 * musicNote/vinyl/waveform/broadcastTower/calendar/headphones/discordLogo/
 * tiktokLogo/instagramLogo/eyeGlitch) liegen size-bucketed unter
 * /public/icons/pixel/<size>/<name>.png mit Sizes 16/24/32/64.
 *
 * pickSize() rundet die Display-Size auf die nächstgrößere Render-Size
 * — so wird immer pixel-perfect heruntergerechnet (kein Sub-Pixel-Aliasing).
 */

import type { CSSProperties } from 'react';

type IconProps = {
  size?: number;
  className?: string;
  style?: CSSProperties;
};

// KBK-Custom-Icons mit Multi-Size-Render (16/24/32/64). Alle anderen Icons
// liegen weiterhin direkt unter /icons/pixel/<name>.png.
const KBK_ICONS = new Set([
  'lightning', 'flame', 'sparkle', 'auraPulse', 'camera', 'musicNote',
  'vinyl', 'waveform', 'broadcastTower', 'calendar', 'headphones',
  'discordLogo', 'tiktokLogo', 'instagramLogo', 'eyeGlitch',
]);

function pickSize(target: number): 16 | 24 | 32 | 64 {
  if (target <= 16) return 16;
  if (target <= 24) return 24;
  if (target <= 32) return 32;
  return 64;
}

/**
 * PixelIcon — generischer Wrapper um ein PixelFlow-PNG.
 * `name` = Datei-Basisname ohne .png.
 *
 * Bei KBK-Icons wird die nächstgrößere Render-Size geladen (16/24/32/64).
 * Andere Icons laden aus dem Wurzel-Ordner.
 */
function PixelIcon({
  name,
  size = 24,
  className = '',
  style = {},
  alt = '',
}: IconProps & { name: string; alt?: string }) {
  const isKbk = KBK_ICONS.has(name);
  const src = isKbk
    ? `/icons/pixel/${pickSize(size)}/${name}.png`
    : `/icons/pixel/${name}.png`;
  return (
    // Pixel-Art-Icon (dynamische src + imageRendering:pixelated) — Next <Image> wäre
    // hier kontraproduktiv; bewusstes <img>.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      width={size}
      height={size}
      alt={alt}
      className={className}
      style={{
        imageRendering: 'pixelated',
        display: 'inline-block',
        verticalAlign: 'middle',
        ...style,
      }}
      draggable={false}
    />
  );
}

// === Direct-Match PixelFlow-Icons ===
// Alle Ico*-Symbole stehen neben einem sichtbaren oder vorgelesenen Text und
// sind deshalb Schmuck (alt=""). Feste englische alt-Wörter wurden in jeder
// Sprache vorgelesen. Wer ein Symbol allein einsetzt, gibt alt mit.
export const IcoHome = (p: IconProps) => <PixelIcon name="home" alt="" {...p} />;
export const IcoPlay = (p: IconProps) => <PixelIcon name="play" alt="" {...p} />;
export const IcoPause = (p: IconProps) => <PixelIcon name="pause" alt="" {...p} />;
export const IcoSkip = (p: IconProps) => <PixelIcon name="skipNext" alt="" {...p} />;
export const IcoPrev = (p: IconProps) => <PixelIcon name="skipPrev" alt="" {...p} />;
export const IcoVolume = (p: IconProps) => <PixelIcon name="volume" alt="" {...p} />;
export const IcoMute = (p: IconProps) => <PixelIcon name="mute" alt="" {...p} />;
export const IcoChat = (p: IconProps) => <PixelIcon name="chat" alt="" {...p} />;
export const IcoUsers = (p: IconProps) => <PixelIcon name="userGroup" alt="" {...p} />;
export const IcoUser = (p: IconProps) => <PixelIcon name="user" alt="" {...p} />;
export const IcoSend = (p: IconProps) => <PixelIcon name="send" alt="" {...p} />;
export const IcoSettings = (p: IconProps) => <PixelIcon name="settings" alt="" {...p} />;
export const IcoSearch = (p: IconProps) => <PixelIcon name="search" alt="" {...p} />;
export const IcoX = (p: IconProps) => <PixelIcon name="x" alt="" {...p} />;
export const IcoClose = (p: IconProps) => <PixelIcon name="close" alt="" {...p} />;
export const IcoMenu = (p: IconProps) => <PixelIcon name="menu" alt="" {...p} />;
export const IcoPlus = (p: IconProps) => <PixelIcon name="plus" alt="" {...p} />;
export const IcoMinus = (p: IconProps) => <PixelIcon name="minus" alt="" {...p} />;
export const IcoCheck = (p: IconProps) => <PixelIcon name="check" alt="" {...p} />;
export const IcoRefresh = (p: IconProps) => <PixelIcon name="refresh" alt="" {...p} />;
export const IcoHeart = (p: IconProps) => <PixelIcon name="heart" alt="" {...p} />;
export const IcoStar = (p: IconProps) => <PixelIcon name="starFilled" alt="" {...p} />;
export const IcoBell = (p: IconProps) => <PixelIcon name="bell" alt="" {...p} />;
export const IcoKey = (p: IconProps) => <PixelIcon name="key" alt="" {...p} />;
export const IcoShield = (p: IconProps) => <PixelIcon name="shield" alt="" {...p} />;
export const IcoMail = (p: IconProps) => <PixelIcon name="mail" alt="" {...p} />;
export const IcoFolder = (p: IconProps) => <PixelIcon name="folder" alt="" {...p} />;
export const IcoUpload = (p: IconProps) => <PixelIcon name="upload" alt="" {...p} />;
export const IcoDownload = (p: IconProps) => <PixelIcon name="download" alt="" {...p} />;
export const IcoSave = (p: IconProps) => <PixelIcon name="save" alt="" {...p} />;
export const IcoTrash = (p: IconProps) => <PixelIcon name="trash" alt="" {...p} />;
export const IcoClipboard = (p: IconProps) => <PixelIcon name="clipboard" alt="" {...p} />;
export const IcoBookmark = (p: IconProps) => <PixelIcon name="bookmark" alt="" {...p} />;
export const IcoFlag = (p: IconProps) => <PixelIcon name="flag" alt="" {...p} />;
export const IcoMic = (p: IconProps) => <PixelIcon name="mic" alt="" {...p} />;
export const IcoMap = (p: IconProps) => <PixelIcon name="map" alt="" {...p} />;
export const IcoChart = (p: IconProps) => <PixelIcon name="chart" alt="" {...p} />;
export const IcoDatabase = (p: IconProps) => <PixelIcon name="database" alt="" {...p} />;
export const IcoError = (p: IconProps) => <PixelIcon name="error" alt="" {...p} />;
export const IcoSuccess = (p: IconProps) => <PixelIcon name="success" alt="" {...p} />;
export const IcoWarning = (p: IconProps) => <PixelIcon name="warning" alt="" {...p} />;
export const IcoInfo = (p: IconProps) => <PixelIcon name="info" alt="" {...p} />;
export const IcoLoading = (p: IconProps) => <PixelIcon name="loading" alt="" {...p} />;
export const IcoLogin = (p: IconProps) => <PixelIcon name="login" alt="" {...p} />;
export const IcoLogout = (p: IconProps) => <PixelIcon name="logout" alt="" {...p} />;
export const IcoFox = (p: IconProps) => <PixelIcon name="fox" alt="" {...p} />;
export const IcoBot = (p: IconProps) => <PixelIcon name="bot" alt="" {...p} />;

// === Mapping für KBK-Kontext — wo kein direktes PixelFlow-Icon existiert,
// wird ein sinnverwandtes Icon gewählt. ===

// === KBK-Custom-Icons (pixel-art, 25.04.) ===
// Eigene Pixel-Art pro Konzept, nicht mehr starFilled/eye/mic/volume-Doppelmappings.

// "Aura+" (Community-Upvote) — concentric pulses + radiating spikes
export const IcoAura = (p: IconProps) => <PixelIcon name="auraPulse" alt="" {...p} />;
// "Sus" (Anti-AI-Flag) — Eye mit Glitch-Cross
export const IcoSus = (p: IconProps) => <PixelIcon name="eyeGlitch" alt="" {...p} />;
// "Radio" — Mic bleibt (Broadcasting-Konzept) — kein Konflikt mehr mit IcoNote
export const IcoRadio = (p: IconProps) => <PixelIcon name="mic" alt="" {...p} />;
// "Track/Vinyl" — Vinyl-Record mit Center-Hole + Grooves
export const IcoTrack = (p: IconProps) => <PixelIcon name="vinyl" alt="" {...p} />;
// "Zap" (Blitz, Bass-Drop) — jagged neon Lightning-Bolt
export const IcoZap = (p: IconProps) => <PixelIcon name="lightning" alt="" {...p} />;
// "Fire" (Hot/Trending) — Multi-Layer Flame
export const IcoFire = (p: IconProps) => <PixelIcon name="flame" alt="" {...p} />;
// "Wave" (SoundCloud) — oscillating Waveform-Bars
export const IcoWave = (p: IconProps) => <PixelIcon name="waveform" alt="" {...p} />;
// "Cam" (Instagram) — Camera mit Lens
export const IcoCam = (p: IconProps) => <PixelIcon name="camera" alt="" {...p} />;
// "Note" (TikTok) — Music-Note (eighth note silhouette)
export const IcoNote = (p: IconProps) => <PixelIcon name="musicNote" alt="" {...p} />;
// "YT" (YouTube) — Play-Icon
export const IcoYT = (p: IconProps) => <PixelIcon name="play" alt="" {...p} />;
// "Live" (Stream) — Broadcast-Tower mit Antenna + Signal-Lines
export const IcoLive = (p: IconProps) => <PixelIcon name="broadcastTower" alt="" {...p} />;
// "Discord" — Chat-Icon
export const IcoDiscord = (p: IconProps) => <PixelIcon name="chat" alt="" {...p} />;
// "Calendar" — eigenes Calendar mit Grid + highlighted Date
export const IcoCalendar = (p: IconProps) => <PixelIcon name="calendar" alt="" {...p} />;
// "Cans" (Headphones) — Headphones mit Band + Cans
export const IcoCans = (p: IconProps) => <PixelIcon name="headphones" alt="" {...p} />;
// "Spark" — 4-pointed Sparkle + Dots
export const IcoSpark = (p: IconProps) => <PixelIcon name="sparkle" alt="" {...p} />;

// === Brand-Logos (Round 3, official-style Pixel-Tributes) ===
// Nur für SocialsSection o.ae., wo Brand-Recognition wichtig ist.
// Generic IcoDiscord/IcoNote/IcoCam (Chat/Note/Camera) bleiben für andere
// Use-Cases verfügbar (Photo-Upload, Generic-Music, Generic-Chat).

// Discord-Clyde-Wumpus: Body in Discord-Lila, weisse Augen mit Lila-Pupillen
export const IcoDiscordLogo = (p: IconProps) => <PixelIcon name="discordLogo" alt="" {...p} />;
// TikTok-Glitch-Note: Cyan/Magenta-Offset + Weiss zentriert
export const IcoTikTokLogo = (p: IconProps) => <PixelIcon name="tiktokLogo" alt="" {...p} />;
// Instagram-Camera-Square: Pink/Orange-Outline + Lens + Sucher
export const IcoInstagramLogo = (p: IconProps) => <PixelIcon name="instagramLogo" alt="" {...p} />;

// Default-Export für generische Nutzung
export { PixelIcon };
export default PixelIcon;
