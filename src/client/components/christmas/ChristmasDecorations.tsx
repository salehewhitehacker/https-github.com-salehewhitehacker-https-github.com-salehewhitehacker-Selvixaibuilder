import React from 'react';
import { Gift, Sparkles } from 'lucide-react';

/**
 * Playful plush Santa hat overlay perched cleanly on the upper-right curve of the
 * official Selvix logo without distorting, cropping, or modifying BrandLogo itself.
 */
export const ChristmasBrandHat: React.FC<{ size?: number; className?: string }> = ({
  size = 54,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={Math.round(size * 0.88)}
      viewBox="0 0 72 64"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <defs>
        <linearGradient id={`xhat-red-${uid}`} x1="14" y1="6" x2="58" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF3B30" />
          <stop offset="55%" stopColor="#DC2626" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
        <linearGradient id={`xhat-trim-${uid}`} x1="8" y1="36" x2="50" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="68%" stopColor="#F1F7FF" />
          <stop offset="100%" stopColor="#CFE4FF" />
        </linearGradient>
      </defs>
      {/* Subtle drop shadow behind hat */}
      <ellipse cx="32" cy="43" rx="22" ry="5" fill="#071B49" opacity="0.16" />
      {/* Conical red velvet body sloping gracefully right */}
      <path
        d="M11 39C14 19 27 7 44 12C53 14.5 59 23 61 33C53 26 45 25 39 30C42 32.5 45 36 47 40L11 39Z"
        fill={`url(#xhat-red-${uid})`}
        stroke="#7F1D1D"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* Plush specular highlight */}
      <path
        d="M19 32C22 20 31 13 42 15"
        stroke="rgba(255,255,255,0.52)"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Soft crease shadow */}
      <path
        d="M36 28C41 21 48 21 54 26"
        stroke="#991B1B"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.45"
      />
      {/* Fluffy white fur cuff */}
      <path
        d="M9 36C12 32 18 32 21 34C25 31 32 31 36 34C41 32 47 33 49 38C50 43 45 47 39 46C34 48 27 47 22 45C15 47 8 44 9 36Z"
        fill={`url(#xhat-trim-${uid})`}
        stroke="#BFDBFE"
        strokeWidth="0.9"
      />
      {/* Fluffy pom-pom */}
      <circle cx="61" cy="36" r="7.5" fill="#FFFFFF" stroke="#BFDBFE" strokeWidth="0.9" />
      <circle cx="59" cy="33.5" r="2.6" fill="#FFFFFF" />
    </svg>
  );
};

/**
 * Crisp decorative 6-point winter snowflake icon matching the reference hero accents.
 */
export const ChristmasSnowflakeAccent: React.FC<{ size?: number; className?: string }> = ({
  size = 28,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none select-none ${className}`}
  >
    <g stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <g key={deg} transform={`rotate(${deg} 20 20)`}>
          <line x1="20" y1="20" x2="20" y2="4" />
          <path d="M15.5 9.5L20 13.5L24.5 9.5" />
          <path d="M17 14.5L20 17L23 14.5" />
        </g>
      ))}
    </g>
    <circle cx="20" cy="20" r="2.6" fill="currentColor" />
  </svg>
);

/**
 * Glowing 4-point golden sparkle star flanking the "Special Christmas Update" badge.
 */
export const ChristmasGoldenSparkle: React.FC<{ size?: number; className?: string }> = ({
  size = 26,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <defs>
        <radialGradient id={`gspark-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="32%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="18" cy="18" r="15" fill={`url(#gspark-${uid})`} opacity="0.5" />
      <path
        d="M18 3L21 15L33 18L21 21L18 33L15 21L3 18L15 15L18 3Z"
        fill="#FBBF24"
        stroke="#FEF08A"
        strokeWidth="0.9"
      />
      <circle cx="18" cy="18" r="2.8" fill="#FFFBEB" />
    </svg>
  );
};

/**
 * Lush upper-corner pine garlands with warm golden glowing lights and metallic
 * golden + royal blue Christmas baubles matching the reference screenshot.
 */
export const ChristmasTopGarland: React.FC<{ side: 'left' | 'right'; className?: string }> = ({
  side,
  className = '',
}) => {
  const isRight = side === 'right';
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 340 165"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${isRight ? '-scale-x-100' : ''} ${className}`}
    >
      <defs>
        <radialGradient id={`orn-gold-${uid}`} cx="34%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="28%" stopColor="#FCD34D" />
          <stop offset="68%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </radialGradient>
        <radialGradient id={`orn-blue-${uid}`} cx="34%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#DBEAFE" />
          <stop offset="28%" stopColor="#3B82F6" />
          <stop offset="68%" stopColor="#1455D9" />
          <stop offset="100%" stopColor="#071B49" />
        </radialGradient>
        <radialGradient id={`bulb-glow-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#F59E0B" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`pine-${uid}`} x1="0" y1="0" x2="290" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#064E3B" />
          <stop offset="48%" stopColor="#15803D" />
          <stop offset="100%" stopColor="#14532D" />
        </linearGradient>
      </defs>

      {/* Deep pine needle fan base */}
      <path
        d="M-10 -8C72 16 172 22 276 4C224 28 152 46 66 36C32 32 6 24 -10 14Z"
        fill={`url(#pine-${uid})`}
      />
      {/* Layered lush pine needle clusters */}
      <g stroke="#166534" strokeWidth="3.2" strokeLinecap="round">
        <path d="M12 10L-4 40" />
        <path d="M24 14L12 46" />
        <path d="M38 18L28 50" />
        <path d="M54 20L46 52" />
        <path d="M72 22L68 54" />
        <path d="M94 24L90 54" />
        <path d="M118 24L118 52" />
        <path d="M142 22L146 50" />
        <path d="M168 18L178 44" />
        <path d="M196 14L208 38" />
        <path d="M222 10L238 30" />
      </g>
      <g stroke="#22C55E" strokeWidth="1.9" strokeLinecap="round" opacity="0.72">
        <path d="M16 12L4 36" />
        <path d="M34 16L24 42" />
        <path d="M58 22L52 44" />
        <path d="M84 24L82 46" />
        <path d="M108 24L108 45" />
        <path d="M134 22L138 42" />
        <path d="M160 18L170 38" />
        <path d="M188 14L202 32" />
        <path d="M214 10L230 26" />
      </g>
      {/* Subtle frosted snow tips on pine needles */}
      <g stroke="#EAF4FF" strokeWidth="1.8" strokeLinecap="round" opacity="0.55">
        <path d="M10 30L6 38" />
        <path d="M46 42L44 48" />
        <path d="M86 44L86 49" />
        <path d="M138 40L142 46" />
        <path d="M194 26L200 32" />
      </g>

      {/* Hanging royal blue small ornament near edge */}
      <g className="xmas-sway-alt">
        <line x1="22" y1="22" x2="22" y2="62" stroke="#FDE68A" strokeWidth="1.5" />
        <rect x="18" y="59" width="8" height="4.5" rx="1.4" fill="#FCD34D" />
        <circle cx="22" cy="76" r="14" fill={`url(#orn-blue-${uid})`} />
        <ellipse cx="17" cy="70" rx="4" ry="2.4" transform="rotate(-26 17 70)" fill="#FFFFFF" opacity="0.72" />
      </g>

      {/* Hanging primary golden ornament (big & glossy, matching reference left side) */}
      <g className="xmas-sway">
        <line x1="78" y1="24" x2="78" y2="72" stroke="#FCD34D" strokeWidth="1.8" />
        <rect x="72" y="69" width="12" height="6" rx="1.6" fill="#FDE68A" />
        <circle cx="78" cy="98" r="24" fill={`url(#orn-gold-${uid})`} />
        <ellipse cx="70" cy="88" rx="6.5" ry="3.8" transform="rotate(-28 70 88)" fill="#FFFFFF" opacity="0.72" />
        <circle cx="67" cy="95" r="2.2" fill="#FFFBEB" opacity="0.8" />
      </g>

      {/* Hanging royal blue ornament mid-right */}
      <g className="xmas-sway-alt">
        <line x1="142" y1="22" x2="142" y2="88" stroke="#FDE68A" strokeWidth="1.6" />
        <rect x="137" y="85" width="10" height="5" rx="1.5" fill="#FCD34D" />
        <circle cx="142" cy="108" r="18.5" fill={`url(#orn-blue-${uid})`} />
        <ellipse cx="135.5" cy="100.5" rx="5.2" ry="3" transform="rotate(-28 135.5 100.5)" fill="#FFFFFF" opacity="0.68" />
      </g>

      {/* Light wire draped under pine boughs */}
      <path
        d="M-6 18C52 48 132 46 238 14"
        stroke="#064E3B"
        strokeWidth="1.6"
        opacity="0.6"
      />

      {/* Warm glowing golden Christmas fairy lights */}
      {[
        { cx: 18, cy: 27, cls: 'xmas-bulb-a', r: 4.5 },
        { cx: 48, cy: 36, cls: 'xmas-bulb-b', r: 5 },
        { cx: 88, cy: 40, cls: 'xmas-bulb-c', r: 5.2 },
        { cx: 120, cy: 38, cls: 'xmas-bulb-a', r: 4.8 },
        { cx: 156, cy: 32, cls: 'xmas-bulb-b', r: 5 },
        { cx: 188, cy: 25, cls: 'xmas-bulb-c', r: 4.6 },
        { cx: 218, cy: 17, cls: 'xmas-bulb-a', r: 4.5 },
      ].map((b, idx) => (
        <g key={idx} className={b.cls}>
          <circle cx={b.cx} cy={b.cy} r={b.r * 3.1} fill={`url(#bulb-glow-${uid})`} />
          <circle cx={b.cx} cy={b.cy} r={b.r} fill="#FEF08A" />
          <circle cx={b.cx - 1.2} cy={b.cy - 1.2} r={b.r * 0.42} fill="#FFFFFF" />
        </g>
      ))}
    </svg>
  );
};

/**
 * Slim string of alternating Christmas fairy lights used above banners or the footer.
 */
export const ChristmasFairyLightsBar: React.FC<{ className?: string }> = ({ className = '' }) => {
  const bulbs = [
    { color: '#258BFF', cls: 'xmas-bulb-a' },
    { color: '#FCD34D', cls: 'xmas-bulb-b' },
    { color: '#FFFFFF', cls: 'xmas-bulb-c' },
    { color: '#F28C28', cls: 'xmas-bulb-a' },
    { color: '#60A5FA', cls: 'xmas-bulb-b' },
    { color: '#FDE68A', cls: 'xmas-bulb-c' },
    { color: '#FFFFFF', cls: 'xmas-bulb-a' },
    { color: '#258BFF', cls: 'xmas-bulb-b' },
    { color: '#F28C28', cls: 'xmas-bulb-c' },
    { color: '#FCD34D', cls: 'xmas-bulb-a' },
    { color: '#60A5FA', cls: 'xmas-bulb-b' },
    { color: '#FFFFFF', cls: 'xmas-bulb-c' },
  ];
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none w-full overflow-hidden flex items-center justify-around py-1 ${className}`}
    >
      {bulbs.map((b, i) => (
        <span
          key={i}
          className={`relative inline-block w-2 h-2 rounded-full ${b.cls}`}
          style={{
            backgroundColor: b.color,
            boxShadow: `0 0 8px 2px ${b.color}`,
          }}
        />
      ))}
    </div>
  );
};

/**
 * Dual snow-covered Christmas trees matching the left side of the reference:
 * main decorated evergreen pine tree + smaller misty frosted pine behind it.
 */
export const ChristmasTreeIllustration: React.FC<{ className?: string }> = ({ className = '' }) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 185 180"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <defs>
        <linearGradient id={`xtree-main-${uid}`} x1="20" y1="20" x2="112" y2="160" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#16A34A" />
          <stop offset="52%" stopColor="#14532D" />
          <stop offset="100%" stopColor="#052E16" />
        </linearGradient>
        <linearGradient id={`xtree-bg-${uid}`} x1="125" y1="78" x2="168" y2="165" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7CB8F5" />
          <stop offset="58%" stopColor="#3B82D6" />
          <stop offset="100%" stopColor="#1E58A8" />
        </linearGradient>
      </defs>

      {/* Secondary misty frosted pine tree (background right, matching reference depth) */}
      <g opacity="0.88">
        <path d="M144 82L124 116H164L144 82Z" fill={`url(#xtree-bg-${uid})`} />
        <path d="M144 98L118 136H170L144 98Z" fill={`url(#xtree-bg-${uid})`} />
        <path d="M144 116L113 158H175L144 116Z" fill={`url(#xtree-bg-${uid})`} />
        {/* Soft snow caps */}
        <path d="M132 108L144 86L156 108C149 111 139 111 132 108Z" fill="#EAF4FF" opacity="0.72" />
        <path d="M126 128L144 108L162 128C152 132 136 132 126 128Z" fill="#FFFFFF" opacity="0.6" />
        <path d="M120 150L144 128L168 150C154 155 134 155 120 150Z" fill="#FFFFFF" opacity="0.55" />
      </g>

      {/* Foreground main decorated Christmas tree */}
      <rect x="58" y="150" width="16" height="20" rx="3" fill="#78350F" />
      <ellipse cx="66" cy="168" rx="54" ry="8" fill="#EAF4FF" opacity="0.96" />

      {/* Tier 4 (bottom) */}
      <path d="M66 94L8 158H124L66 94Z" fill={`url(#xtree-main-${uid})`} />
      <path d="M14 150C32 156 48 148 66 153C84 158 101 148 118 151L124 158H8L14 150Z" fill="#FFFFFF" opacity="0.95" />

      {/* Tier 3 */}
      <path d="M66 66L18 128H114L66 66Z" fill={`url(#xtree-main-${uid})`} />
      <path d="M26 120C40 126 53 118 66 123C80 127 93 118 106 121L114 128H18L26 120Z" fill="#FFFFFF" opacity="0.95" />

      {/* Tier 2 */}
      <path d="M66 42L28 96H104L66 42Z" fill={`url(#xtree-main-${uid})`} />
      <path d="M36 88C48 93 56 87 66 91C77 94 86 87 96 90L104 96H28L36 88Z" fill="#EAF4FF" opacity="0.94" />

      {/* Tier 1 (top) */}
      <path d="M66 18L40 66H92L66 18Z" fill={`url(#xtree-main-${uid})`} />
      <path d="M46 58C54 62 60 57 66 60C73 63 79 57 86 60L92 66H40L46 58Z" fill="#FFFFFF" opacity="0.94" />

      {/* Golden garland drape curves */}
      <path d="M36 106C54 114 78 114 96 104" stroke="#FDE68A" strokeWidth="1.8" opacity="0.82" fill="none" />
      <path d="M24 136C48 146 84 146 108 134" stroke="#FDE68A" strokeWidth="1.8" opacity="0.82" fill="none" />

      {/* Glowing golden star topper */}
      <g className="xmas-bulb-a">
        <circle cx="66" cy="18" r="14" fill="#FDE047" opacity="0.38" />
        <path
          d="M66 3L69.8 13.5L80.5 14L72.2 21L75 31.5L66 25.4L57 31.5L59.8 21L51.5 14L62.2 13.5L66 3Z"
          fill="#FCD34D"
          stroke="#FEF9C3"
          strokeWidth="0.9"
        />
      </g>

      {/* Festive ornaments & twinkling warm lights */}
      <circle cx="56" cy="52" r="3.6" fill="#EF4444" className="xmas-bulb-b" />
      <circle cx="76" cy="56" r="3.4" fill="#FCD34D" className="xmas-bulb-a" />
      <circle cx="48" cy="78" r="4.2" fill="#258BFF" className="xmas-bulb-c" />
      <circle cx="66" cy="82" r="3.8" fill="#FEF08A" className="xmas-bulb-b" />
      <circle cx="84" cy="76" r="4.2" fill="#F28C28" className="xmas-bulb-a" />
      <circle cx="38" cy="108" r="4.5" fill="#EF4444" className="xmas-bulb-c" />
      <circle cx="58" cy="104" r="4.2" fill="#258BFF" className="xmas-bulb-a" />
      <circle cx="78" cy="108" r="4.4" fill="#FCD34D" className="xmas-bulb-b" />
      <circle cx="94" cy="102" r="3.8" fill="#FFFFFF" className="xmas-bulb-c" />
      <circle cx="28" cy="138" r="4.8" fill="#FCD34D" className="xmas-bulb-b" />
      <circle cx="49" cy="134" r="4.5" fill="#EF4444" className="xmas-bulb-a" />
      <circle cx="71" cy="138" r="4.8" fill="#258BFF" className="xmas-bulb-c" />
      <circle cx="93" cy="132" r="4.5" fill="#F28C28" className="xmas-bulb-b" />
      <circle cx="109" cy="142" r="3.5" fill="#FEF08A" className="xmas-bulb-a" />
    </svg>
  );
};

/**
 * Cheerful friendly Santa Claus giving a thumbs-up while holding a royal blue
 * gift box with golden/orange ribbon (original vector artwork matching reference layout).
 */
export const ChristmasSantaIllustration: React.FC<{ className?: string }> = ({ className = '' }) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 185 185"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <defs>
        <linearGradient id={`scoat-${uid}`} x1="42" y1="68" x2="138" y2="174" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF3B30" />
          <stop offset="56%" stopColor="#DC2626" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
        <linearGradient id={`sgift-${uid}`} x1="94" y1="98" x2="156" y2="158" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#258BFF" />
          <stop offset="100%" stopColor="#1455D9" />
        </linearGradient>
        <linearGradient id={`sgift-lid-${uid}`} x1="90" y1="92" x2="160" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>

      {/* Soft snow contact shadow */}
      <ellipse cx="95" cy="176" rx="68" ry="8" fill="#BBD9FA" opacity="0.7" />

      {/* Coat body */}
      <path d="M40 176C42 114 58 92 92 92C128 92 146 114 150 176H40Z" fill={`url(#scoat-${uid})`} />
      {/* White fur coat front vertical trim */}
      <rect x="84" y="102" width="16" height="72" rx="7" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.9" />
      {/* Coat bottom white fur hem */}
      <rect x="38" y="166" width="114" height="12" rx="6" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.9" />

      {/* Leather belt & golden buckle */}
      <path d="M44 136C72 144 114 144 142 136L143 150C114 158 72 158 43 150L44 136Z" fill="#291E1B" />
      <rect x="78" y="133" width="26" height="20" rx="4" stroke="#FCD34D" strokeWidth="3.8" fill="#3B2F2B" />

      {/* Thumbs-up raised left arm */}
      <path d="M52 116C30 112 20 100 22 86" stroke="#DC2626" strokeWidth="22" strokeLinecap="round" />
      <path d="M50 116C32 112 24 102 25 89" stroke="#EF4444" strokeWidth="8" strokeLinecap="round" opacity="0.4" />
      {/* White fluffy cuff */}
      <ellipse cx="26" cy="91" rx="12" ry="7.5" transform="rotate(-14 26 91)" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.9" />
      {/* Thumbs-up hand */}
      <path d="M21 81V68C21 63 28 63 28 68V81" fill="#FDE2C8" stroke="#E5B58D" strokeWidth="0.9" />
      <rect x="17" y="75" width="18" height="15" rx="6" fill="#FDE2C8" stroke="#E5B58D" strokeWidth="0.9" />

      {/* Santa head */}
      <circle cx="91" cy="64" r="30" fill="#FDE2C8" stroke="#E5B58D" strokeWidth="0.8" />
      {/* Rosy cheeks */}
      <ellipse cx="75" cy="68" rx="6.5" ry="4.2" fill="#FCA5A5" opacity="0.72" />
      <ellipse cx="107" cy="68" rx="6.5" ry="4.2" fill="#FCA5A5" opacity="0.72" />
      {/* White bushy eyebrows */}
      <path d="M73 51C77 48 82 48 85 51" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M97 51C100 48 105 48 109 51" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
      {/* Happy crescent eyes */}
      <path d="M75 59C78 54.5 82 54.5 85 59" stroke="#3B2314" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M97 59C100 54.5 104 54.5 107 59" stroke="#3B2314" strokeWidth="2.6" strokeLinecap="round" />
      {/* Cute round rosy nose */}
      <circle cx="91" cy="65" r="5" fill="#F87171" />
      <circle cx="89.4" cy="63.4" r="1.5" fill="#FEE2E2" />

      {/* Plush cloud-like white beard */}
      <path
        d="M58 68C55 96 68 118 91 121C114 118 127 96 124 68C115 78 105 78 91 77C77 78 67 78 58 68Z"
        fill="#FFFFFF"
        stroke="#E2E8F0"
        strokeWidth="1"
      />
      {/* Mustache */}
      <path
        d="M68 74C76 68 85 69 91 74C97 69 106 68 114 74C108 81 98 81 91 77C84 81 74 81 68 74Z"
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth="0.9"
      />
      {/* Joyful smile */}
      <path d="M84 80C88 86 94 86 98 80" fill="#B91C1C" stroke="#991B1B" strokeWidth="1" />

      {/* Plush Santa hat */}
      <path d="M60 47C64 19 86 6 112 13C129 18 139 30 142 46C132 36 120 35 113 42L60 47Z" fill="#DC2626" />
      <path d="M68 38C74 22 90 13 108 16" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.4" />
      <rect x="55" y="40" width="68" height="14" rx="7" fill="#FFFFFF" stroke="#DCE8F5" strokeWidth="1" />
      <circle cx="144" cy="48" r="8.8" fill="#FFFFFF" stroke="#DCE8F5" strokeWidth="1" />

      {/* Royal blue & golden-orange wrapped gift box held on right */}
      <g transform="rotate(7 132 130)">
        <rect x="102" y="106" width="58" height="50" rx="5.5" fill={`url(#sgift-${uid})`} stroke="#071B49" strokeWidth="0.9" />
        <rect x="98" y="99" width="66" height="12" rx="3.2" fill={`url(#sgift-lid-${uid})`} stroke="#071B49" strokeWidth="0.8" />
        {/* Golden/orange satin ribbon cross */}
        <rect x="126.5" y="99" width="9" height="57" fill="#FBBF24" />
        <rect x="102" y="126" width="58" height="8" fill="#FBBF24" />
        {/* Ribbon bow */}
        <path d="M131 99C120 84 109 89 116 99H131Z" fill="#F28C28" />
        <path d="M131 99C142 84 153 89 146 99H131Z" fill="#FBBF24" />
        <circle cx="131" cy="99" r="4" fill="#EA580C" />
      </g>

      {/* White gloved hand cradling the gift */}
      <circle cx="107" cy="128" r="9.5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.9" />
    </svg>
  );
};

/**
 * Blue & gold + smaller orange & white wrapped gift cluster with pine sprig &
 * holly berries for the bottom-left corner of the prompt composer.
 */
export const ChristmasGiftCluster: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 112 86"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none select-none ${className}`}
  >
    {/* Lush pine sprigs tucked behind boxes */}
    <g stroke="#15803D" strokeWidth="3.6" strokeLinecap="round">
      <path d="M18 52L4 22" />
      <path d="M22 46L14 14" />
      <path d="M26 44L30 16" />
      <path d="M16 58L2 42" />
    </g>
    <g stroke="#22C55E" strokeWidth="1.6" strokeLinecap="round" opacity="0.7">
      <path d="M14 40L8 28" />
      <path d="M20 34L16 20" />
      <path d="M26 32L28 22" />
    </g>

    {/* Large royal blue gift box */}
    <rect x="16" y="34" width="48" height="42" rx="4.5" fill="#1455D9" stroke="#0B2E8A" strokeWidth="0.8" />
    <rect x="12" y="27" width="56" height="11" rx="2.8" fill="#258BFF" stroke="#0B2E8A" strokeWidth="0.7" />
    {/* Golden-orange ribbon */}
    <rect x="36" y="27" width="8.5" height="49" fill="#FBBF24" />
    <rect x="16" y="51" width="48" height="7" fill="#FBBF24" />
    {/* Bow loops */}
    <path d="M40.2 27C28 12 17 18 25 27H40.2Z" fill="#F28C28" />
    <path d="M40.2 27C52 12 63 18 55 27H40.2Z" fill="#FBBF24" />
    <circle cx="40.2" cy="27" r="3.6" fill="#EA580C" />

    {/* Smaller orange gift box with crisp white ribbon */}
    <rect x="61" y="48" width="35" height="28" rx="3.8" fill="#F28C28" stroke="#C2410C" strokeWidth="0.8" />
    <rect x="58" y="42" width="41" height="9" rx="2.4" fill="#FB923C" stroke="#C2410C" strokeWidth="0.7" />
    <rect x="75.5" y="42" width="6" height="34" fill="#FFFFFF" />
    <path d="M78.5 42C71 32 64 36 69 42H78.5Z" fill="#FDE68A" />
    <path d="M78.5 42C86 32 93 36 88 42H78.5Z" fill="#FFFFFF" />

    {/* Red holly berries */}
    <circle cx="22" cy="36" r="3.4" fill="#DC2626" />
    <circle cx="28.5" cy="32" r="2.8" fill="#EF4444" />
    <circle cx="27" cy="39" r="2.4" fill="#B91C1C" />
  </svg>
);

/**
 * Festive crimson satin bow with green holly leaves & berries for the upper-right
 * corner of the prompt input container.
 */
export const ChristmasCornerRibbon: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 84 80"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none select-none ${className}`}
  >
    {/* Holly leaves */}
    <path d="M38 28C28 8 11 10 17 27C25 32 34 32 38 28Z" fill="#15803D" stroke="#065F46" strokeWidth="0.8" />
    <path d="M46 26C56 6 73 10 67 27C59 32 50 32 46 26Z" fill="#16A34A" stroke="#065F46" strokeWidth="0.8" />
    <path d="M42 26C38 8 46 4 46 24Z" fill="#166534" opacity="0.85" />
    {/* Ribbon tails */}
    <path d="M39 36L22 72L33 65L42 38Z" fill="#B91C1C" />
    <path d="M45 36L64 72L53 65L42 38Z" fill="#DC2626" />
    {/* Satin bow loops */}
    <ellipse cx="26" cy="31" rx="15" ry="9.5" transform="rotate(-18 26 31)" fill="#EF4444" stroke="#991B1B" strokeWidth="1" />
    <ellipse cx="58" cy="31" rx="15" ry="9.5" transform="rotate(18 58 31)" fill="#DC2626" stroke="#991B1B" strokeWidth="1" />
    {/* Specular satin highlight */}
    <path d="M18 28C23 25 29 25 34 28" stroke="#FCA5A5" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
    <path d="M50 28C55 25 61 25 66 28" stroke="#FCA5A5" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
    {/* Center knot */}
    <circle cx="42" cy="32" r="6.5" fill="#B91C1C" stroke="#FECACA" strokeWidth="1.2" />
    {/* Holly berries */}
    <circle cx="35" cy="24" r="2.8" fill="#DC2626" stroke="#7F1D1D" strokeWidth="0.5" />
    <circle cx="49" cy="24" r="2.8" fill="#EF4444" stroke="#7F1D1D" strokeWidth="0.5" />
    <circle cx="42" cy="19" r="2.5" fill="#B91C1C" />
  </svg>
);

/**
 * Clean, non-intrusive Christmas announcement banner.
 */
export const ChristmasAnnouncementBanner: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <div
    className={`relative rounded-xl border border-[#258BFF]/25 dark:border-[#258BFF]/35 bg-gradient-to-r from-[#EAF4FF] via-white to-[#FFF7ED] dark:from-[#071B49]/90 dark:via-[#0B1E4E]/80 dark:to-[#1F1A24]/85 px-4 py-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center shadow-xs ${className}`}
  >
    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#071B49] dark:text-white">
      <Gift className="w-3.5 h-3.5 text-[#F28C28] shrink-0" />
      <span>Celebrate Christmas with Selvix AI Builder!</span>
    </span>
    <span className="text-[11px] sm:text-xs text-slate-600 dark:text-blue-100/85">
      Your ideas never stop growing. Create, innovate and build something amazing this festive season.
    </span>
    <Sparkles className="hidden sm:inline w-3.5 h-3.5 text-[#258BFF] shrink-0" />
  </div>
);

/**
 * Smooth sweeping arched snow-covered horizon matching the reference screenshot's
 * seamless curve separating the winter sky hero from the frosted prompt area.
 */
export const ChristmasSnowDriftEdge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 1440 84"
    preserveAspectRatio="none"
    aria-hidden="true"
    className={`pointer-events-none select-none w-full block ${className}`}
  >
    <defs>
      <linearGradient id="xmas-snow-bank-top" x1="0" y1="0" x2="0" y2="84" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="55%" stopColor="#EEF6FF" />
        <stop offset="100%" stopColor="#DCEEFF" />
      </linearGradient>
    </defs>
    {/* Subtle secondary translucent snow ridge */}
    <path
      d="M0 44C260 6 520 4 720 4C920 4 1180 6 1440 44V84H0V44Z"
      fill="#CFE6FF"
      opacity="0.72"
    />
    {/* Crisp main arched foreground snow horizon */}
    <path
      d="M0 54C240 16 500 10 720 10C940 10 1200 16 1440 54V84H0V54Z"
      className="fill-[#EAF4FF] dark:fill-[#071126]"
    />
    <path
      d="M0 54C240 16 500 10 720 10C940 10 1200 16 1440 54"
      stroke="rgba(255,255,255,0.92)"
      strokeWidth="3.5"
      fill="none"
    />
  </svg>
);

/**
 * Hand-drawn style vibrant orange brush-stroke underline perched under "{firstName}?"
 */
export const ChristmasOrangeUnderline: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 120 14"
    fill="none"
    preserveAspectRatio="none"
    aria-hidden="true"
    className={`pointer-events-none select-none w-full block ${className}`}
  >
    <path
      d="M4 9C34 2 84 2 116 8"
      stroke="#F28C28"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M16 12C48 7.5 82 7 108 11"
      stroke="#FBBF24"
      strokeWidth="1.8"
      strokeLinecap="round"
      opacity="0.85"
    />
  </svg>
);
