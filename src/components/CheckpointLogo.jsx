import { useState, useEffect } from 'react';
import './CheckpointLogo.css';

/**
 * CheckpointLogo
 * Integrates the official Stitch Checkpoint Logo in both Dark Mode and Light Mode.
 *
 * @param {'dark'|'light'|'auto'} theme - Color scheme. 'auto' dynamically matches document .light-theme
 * @param {'badge'|'navbar'|'icon'} variant - 'badge' (full 600x200 arcade card), 'navbar' (sleek header brand), 'icon' (pixel flag mark)
 * @param {number|string} height - Height of the logo in pixels or CSS units
 * @param {string} className - Optional additional CSS class
 * @param {boolean} animated - Whether to apply subtle hover glow effects
 */
export default function CheckpointLogo({
  theme = 'auto',
  variant = 'navbar',
  height,
  className = '',
  animated = true,
}) {
  const [resolvedTheme, setResolvedTheme] = useState('dark');

  useEffect(() => {
    if (theme !== 'auto') {
      setResolvedTheme(theme);
      return;
    }

    const checkTheme = () => {
      const isLight = document.documentElement.classList.contains('light-theme');
      setResolvedTheme(isLight ? 'light' : 'dark');
    };

    checkTheme();

    // Observe documentElement class attribute changes for instantaneous theme sync
    const observer = new MutationObserver(checkTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => observer.disconnect();
  }, [theme]);

  const isLight = resolvedTheme === 'light';

  // ==========================================
  // 1. ICON ONLY VARIANT (Pixel Flag & Beacon)
  // ==========================================
  if (variant === 'icon') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 120 120"
        height={height || 36}
        width={height || 36}
        className={`checkpoint-logo-svg checkpoint-logo-icon ${animated ? 'checkpoint-logo-animated' : ''} ${className}`}
        role="img"
        aria-label="Checkpoint Flag Logo Mark"
      >
        <g transform="translate(-8, -4)">
          {/* Flagpole & Base */}
          <rect x="18" y="104" width="28" height="8" fill="#7b7b7b" />
          <rect x="22" y="96" width="20" height="8" fill={isLight ? '#0d0d0d' : '#7b7b7b'} />
          <rect x="28" y="20" width="8" height="76" fill={isLight ? '#0d0d0d' : '#ffffff'} />
          <rect x="26" y="20" width="2" height="76" fill="#7b7b7b" />

          {/* Checkpoint Banner / Flag (Pixel Steps in Red & Wine) */}
          <rect x="36" y="20" width="48" height="10" fill="#edac55" />
          <rect x="84" y="20" width="16" height="10" fill="#edac55" />
          <rect x="36" y="30" width="60" height="10" fill="#edac55" />
          <rect x="96" y="30" width="12" height="10" fill="#edac55" />
          <rect x="36" y="40" width="48" height="10" fill="#edac55" />
          <rect x="84" y="40" width="12" height="10" fill="#edac55" />
          <rect x="36" y="50" width="36" height="10" fill="#edac55" />
          <rect x="72" y="50" width="12" height="10" fill="#edac55" />
          <rect x="36" y="60" width="24" height="10" fill="#edac55" />
          <rect x="60" y="60" width="10" height="10" fill="#edac55" />

          {/* Save Point Pixel Star / Checkpoint Beacon on Masthead */}
          <rect x="26" y="8" width="12" height="12" fill={isLight ? '#edac55' : '#ffffff'} />
          <rect x="29" y="5" width="6" height="18" fill={isLight ? '#edac55' : '#ffffff'} />
          <rect x="23" y="11" width="18" height="6" fill={isLight ? '#edac55' : '#ffffff'} />
          <rect x="29" y="11" width="6" height="6" fill={isLight ? '#ffffff' : '#edac55'} />

          {/* Glowing Checkpoint Ring / Halo */}
          <rect x="8" y="40" width="6" height="6" fill="#edac55" opacity={isLight ? '0.6' : '0.8'} />
          <rect x="14" y="28" width="6" height="6" fill="#edac55" opacity={isLight ? '0.4' : '0.6'} />
          <rect x="114" y="26" width="6" height="6" fill="#edac55" opacity={isLight ? '0.7' : '0.8'} />
          <rect x="104" y="46" width="6" height="6" fill="#edac55" opacity={isLight ? '0.4' : '0.5'} />
        </g>
      </svg>
    );
  }

  // ==========================================
  // 2. NAVBAR VARIANT (Sleek Horizontal Brand)
  // ==========================================
  if (variant === 'navbar') {
    return (
      <div className={`checkpoint-navbar-brand ${animated ? 'checkpoint-logo-animated' : ''} ${className}`}>
        {/* Pixel Flag Emblem */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 120 120"
          className="checkpoint-brand-flag"
          role="img"
          aria-hidden="true"
        >
          <g transform="translate(-8, -4)">
            {/* Flagpole & Base */}
            <rect x="18" y="104" width="28" height="8" fill="#7b7b7b" />
            <rect x="22" y="96" width="20" height="8" fill={isLight ? '#0d0d0d' : '#7b7b7b'} />
            <rect x="28" y="20" width="8" height="76" fill={isLight ? '#0d0d0d' : '#ffffff'} />
            <rect x="26" y="20" width="2" height="76" fill="#7b7b7b" />

            {/* Checkpoint Banner / Flag (Pixel Steps in Red & Wine) */}
            <rect x="36" y="20" width="48" height="10" fill="#edac55" />
            <rect x="84" y="20" width="16" height="10" fill="#edac55" />
            <rect x="36" y="30" width="60" height="10" fill="#edac55" />
            <rect x="96" y="30" width="12" height="10" fill="#edac55" />
            <rect x="36" y="40" width="48" height="10" fill="#edac55" />
            <rect x="84" y="40" width="12" height="10" fill="#edac55" />
            <rect x="36" y="50" width="36" height="10" fill="#edac55" />
            <rect x="72" y="50" width="12" height="10" fill="#edac55" />
            <rect x="36" y="60" width="24" height="10" fill="#edac55" />
            <rect x="60" y="60" width="10" height="10" fill="#edac55" />

            {/* Save Point Pixel Star / Checkpoint Beacon on Masthead */}
            <rect x="26" y="8" width="12" height="12" fill={isLight ? '#edac55' : '#ffffff'} />
            <rect x="29" y="5" width="6" height="18" fill={isLight ? '#edac55' : '#ffffff'} />
            <rect x="23" y="11" width="18" height="6" fill={isLight ? '#edac55' : '#ffffff'} />
            <rect x="29" y="11" width="6" height="6" fill={isLight ? '#ffffff' : '#edac55'} />

            {/* Glowing Accent Pixels */}
            <rect x="8" y="40" width="6" height="6" fill="#edac55" opacity={isLight ? '0.6' : '0.8'} />
            <rect x="14" y="28" width="6" height="6" fill="#edac55" opacity={isLight ? '0.4' : '0.6'} />
            <rect x="114" y="26" width="6" height="6" fill="#edac55" opacity={isLight ? '0.7' : '0.8'} />
            <rect x="104" y="46" width="6" height="6" fill="#edac55" opacity={isLight ? '0.4' : '0.5'} />
          </g>
        </svg>

        {/* Wordmark & Subtitle Cluster */}
        <div className="checkpoint-brand-titles">
          <div className="checkpoint-brand-wordmark">
            <span className="checkpoint-brand-text">CHECKPOINT</span>
            <span className="checkpoint-brand-dot" aria-hidden="true">■</span>
          </div>
          <div className="checkpoint-brand-tagline">VIDEO GAME DISCOVERY & JOURNAL</div>
        </div>
      </div>
    );
  }

  // ==========================================
  // 3. FULL BADGE VARIANT (Exact 600x200 Arcade Card)
  // ==========================================
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 600 200"
      height={height || 'auto'}
      className={`checkpoint-logo-svg checkpoint-logo-badge ${animated ? 'checkpoint-logo-animated' : ''} ${className}`}
      role="img"
      aria-label="Checkpoint — Video Game Discovery & Journal"
    >
      {/* Background card with rounded corners */}
      <rect width="600" height="200" fill={isLight ? '#ffffff' : '#0d0d0d'} rx="16" />

      {/* Decorative arcade grid border */}
      <rect
        x="8"
        y="8"
        width="584"
        height="184"
        fill="none"
        stroke={isLight ? '#f0eeee' : '#171717'}
        strokeWidth="2"
        rx="10"
      />
      <rect
        x="12"
        y="12"
        width="576"
        height="176"
        fill="none"
        stroke={isLight ? '#f0eeee' : '#171717'}
        strokeWidth="1"
        rx="8"
      />

      {/* Logo Mark Container (Pixel Checkpoint Flag & Save Gem) */}
      <g transform="translate(36, 36)">
        {/* Flagpole & Base */}
        <rect x="18" y="104" width="28" height="8" fill="#7b7b7b" />
        <rect x="22" y="96" width="20" height="8" fill={isLight ? '#0d0d0d' : '#7b7b7b'} />
        <rect x="28" y="20" width="8" height="76" fill={isLight ? '#0d0d0d' : '#ffffff'} />
        <rect x="26" y="20" width="2" height="76" fill="#7b7b7b" />

        {/* Checkpoint Banner / Flag (Pixel Steps in Red & Wine) */}
        <rect x="36" y="20" width="48" height="10" fill="#edac55" />
        <rect x="84" y="20" width="16" height="10" fill="#edac55" />
        <rect x="36" y="30" width="60" height="10" fill="#edac55" />
        <rect x="96" y="30" width="12" height="10" fill="#edac55" />
        <rect x="36" y="40" width="48" height="10" fill="#edac55" />
        <rect x="84" y="40" width="12" height="10" fill="#edac55" />
        <rect x="36" y="50" width="36" height="10" fill="#edac55" />
        <rect x="72" y="50" width="12" height="10" fill="#edac55" />
        <rect x="36" y="60" width="24" height="10" fill="#edac55" />
        <rect x="60" y="60" width="10" height="10" fill="#edac55" />

        {/* Save Point Pixel Star / Checkpoint Beacon on Masthead */}
        <rect x="26" y="8" width="12" height="12" fill={isLight ? '#edac55' : '#ffffff'} />
        <rect x="29" y="5" width="6" height="18" fill={isLight ? '#edac55' : '#ffffff'} />
        <rect x="23" y="11" width="18" height="6" fill={isLight ? '#edac55' : '#ffffff'} />
        <rect x="29" y="11" width="6" height="6" fill={isLight ? '#ffffff' : '#edac55'} />

        {/* Glowing Checkpoint Ring / Halo */}
        <rect x="8" y="40" width="6" height="6" fill="#edac55" opacity={isLight ? '0.6' : '0.8'} />
        <rect x="14" y="28" width="6" height="6" fill="#edac55" opacity={isLight ? '0.4' : '0.6'} />
        <rect x="114" y="26" width="6" height="6" fill="#edac55" opacity={isLight ? '0.7' : '0.8'} />
        <rect x="104" y="46" width="6" height="6" fill="#edac55" opacity={isLight ? '0.4' : '0.5'} />
      </g>

      {/* Typography: CHECKPOINT */}
      <g transform="translate(170, 72)">
        {/* Wordmark */}
        <text
          x="0"
          y="48"
          fontFamily="'Space Grotesk', 'Pixelify Sans', 'Courier New', monospace"
          fontSize="52"
          fontWeight="900"
          letterSpacing="4"
          fill={isLight ? '#0d0d0d' : '#ffffff'}
        >
          CHECKPOINT
        </text>
        {/* Accent Red Dot on 'I' / End Square */}
        <rect x="388" y="12" width="10" height="10" fill="#edac55" />

        {/* Subtitle / Tagline */}
        <text
          x="2"
          y="76"
          fontFamily="'Space Grotesk', sans-serif"
          fontSize="13"
          fontWeight="700"
          letterSpacing="6"
          fill="#7b7b7b"
        >
          VIDEO GAME DISCOVERY &amp; JOURNAL
        </text>

        {/* Retro Status Indicator Pill */}
        <g transform="translate(2, 92)">
          <rect x="0" y="0" width="8" height="8" fill="#edac55" />
          <text
            x="14"
            y="8"
            fontFamily="'Space Grotesk', monospace"
            fontSize="10"
            fontWeight="700"
            letterSpacing="2"
            fill="#edac55"
          >
            SAVE STATE ACTIVE
          </text>
        </g>
      </g>
    </svg>
  );
}
