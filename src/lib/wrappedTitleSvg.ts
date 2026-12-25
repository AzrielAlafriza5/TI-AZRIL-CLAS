import type { AnyWrappedTitleId } from '../types/index.ts';

const ADMIN_TITLE_IDS = new Set<string>([
  'arsitek_kelas',
  'penilai_berdedikasi',
  'penggerak_semangat',
  'penjaga_ritme',
  'nakhoda_pembelajaran',
]);

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildCenterIconPath(titleId: AnyWrappedTitleId): string {
  switch (titleId) {
    case 'kilat_deadline':
      // Crisp lightning bolt
      return `<path d="M126 70 L94 126 H119 L112 170 L148 111 H122 Z" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="2" stroke-linejoin="round"/>`;
    case 'arsitek_pengetahuan':
      // Open book + compass star
      return `
        <path d="M84 102 C98 96 111 98 120 106 C129 98 142 96 156 102 V146 C142 140 129 142 120 150 C111 142 98 140 84 146 Z" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="2" stroke-linejoin="round"/>
        <line x1="120" y1="106" x2="120" y2="150" stroke="#5A3F08" stroke-width="2"/>
        <polygon points="120,76 124,86 134,86 126,92 129,102 120,96 111,102 114,92 106,86 116,86" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="1.4"/>
      `;
    case 'benteng_pantang_runtuh':
      // Shield / fortress crest
      return `
        <path d="M120 74 L154 88 V120 C154 143 139 158 120 168 C101 158 86 143 86 120 V88 Z" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M104 104 H136 V114 H128 V136 H112 V114 H104 Z" fill="#3B2906" opacity="0.72"/>
      `;
    case 'penjaga_konsistensi':
      // Precision clock / steady rhythm dial
      return `
        <circle cx="120" cy="120" r="34" fill="none" stroke="url(#goldMain)" stroke-width="6"/>
        <path d="M104 120 L115 131 L138 106" fill="none" stroke="url(#goldMain)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="120" cy="79" r="3.5" fill="url(#goldMain)"/>
        <circle cx="120" cy="161" r="3.5" fill="url(#goldMain)"/>
        <circle cx="79" cy="120" r="3.5" fill="url(#goldMain)"/>
        <circle cx="161" cy="120" r="3.5" fill="url(#goldMain)"/>
      `;
    case 'penggerak_kolaborasi':
      // Interlocking harmonic rings / wave
      return `
        <circle cx="106" cy="116" r="21" fill="none" stroke="url(#goldMain)" stroke-width="5.5"/>
        <circle cx="134" cy="116" r="21" fill="none" stroke="url(#goldMain)" stroke-width="5.5"/>
        <path d="M90 144 C104 134 116 154 130 144 C138 138 144 138 150 143" fill="none" stroke="url(#goldMain)" stroke-width="4.5" stroke-linecap="round"/>
      `;
    case 'ksatria_detik_terakhir':
      // Hourglass with final golden grain
      return `
        <path d="M92 84 H148 M92 156 H148" stroke="url(#goldMain)" stroke-width="6" stroke-linecap="round"/>
        <path d="M98 86 C98 110 120 116 120 120 C120 124 98 130 98 154 H142 C142 130 120 124 120 120 C120 116 142 110 142 86 Z" fill="none" stroke="url(#goldMain)" stroke-width="4" stroke-linejoin="round"/>
        <path d="M107 150 L120 132 L133 150 Z" fill="url(#goldMain)"/>
        <circle cx="120" cy="108" r="4" fill="url(#goldMain)"/>
      `;
    case 'penjelajah_bertumbuh':
      // Sprouting compass leaf
      return `
        <circle cx="120" cy="120" r="34" fill="none" stroke="url(#goldMain)" stroke-width="3" stroke-dasharray="6 5"/>
        <path d="M120 152 V108" stroke="url(#goldMain)" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M120 126 C100 126 90 110 92 94 C108 94 120 104 120 126 Z" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="1.5"/>
        <path d="M120 118 C138 118 148 104 148 88 C132 88 120 98 120 118 Z" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="1.5"/>
      `;
    case 'arsitek_kelas':
      // Admin: Crowned Compass & Quill (Architect of Learning)
      return `
        <path d="M88 112 L97 86 L120 100 L143 86 L152 112 L144 126 H96 Z" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="97" cy="83" r="3.5" fill="#FFF2B8"/>
        <circle cx="120" cy="76" r="4.2" fill="#FFF2B8"/>
        <circle cx="143" cy="83" r="3.5" fill="#FFF2B8"/>
        <path d="M98 134 H142 M108 144 H132 M120 126 V154" stroke="url(#goldMain)" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M108 154 L120 144 L132 154" fill="none" stroke="url(#goldMain)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    case 'penilai_berdedikasi':
      // Admin: Scales of Justice & Fairness
      return `
        <line x1="120" y1="82" x2="120" y2="152" stroke="url(#goldMain)" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="100" y1="152" x2="140" y2="152" stroke="url(#goldMain)" stroke-width="5" stroke-linecap="round"/>
        <line x1="86" y1="96" x2="154" y2="96" stroke="url(#goldMain)" stroke-width="4" stroke-linecap="round"/>
        <circle cx="120" cy="81" r="4.5" fill="url(#goldMain)"/>
        <path d="M88 96 L78 124 H104 L94 96" fill="none" stroke="url(#goldMain)" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M77 124 Q91 136 105 124 Z" fill="url(#goldMain)"/>
        <path d="M146 96 L136 124 H162 L152 96" fill="none" stroke="url(#goldMain)" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M135 124 Q149 136 163 124 Z" fill="url(#goldMain)"/>
      `;
    case 'penggerak_semangat':
      // Admin: Ceremonial Torch / Beacon Flame
      return `
        <path d="M120 74 C132 88 139 97 135 109 C132 117 126 120 120 120 C114 120 108 117 105 109 C101 97 108 88 120 74 Z" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M120 92 C125 99 127 104 124 110 C123 113 117 113 116 110 C113 104 115 99 120 92 Z" fill="#FFF7D1"/>
        <path d="M104 122 H136 L128 132 H112 Z" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="1.6"/>
        <path d="M113 132 L117 156 H123 L127 132 Z" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="1.6"/>
        <line x1="94" y1="88" x2="86" y2="83" stroke="#FFF2B8" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="146" y1="88" x2="154" y2="83" stroke="#FFF2B8" stroke-width="2.6" stroke-linecap="round"/>
      `;
    case 'penjaga_ritme':
      // Admin: Grand Classical Pillar / Temple Column
      return `
        <path d="M90 88 H150 V98 H90 Z" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="1.8"/>
        <path d="M96 98 H144 V104 H96 Z" fill="#D4A437" stroke="#5A3F08" stroke-width="1.4"/>
        <rect x="101" y="104" width="38" height="38" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="1.8"/>
        <line x1="112" y1="104" x2="112" y2="142" stroke="#5A3F08" stroke-width="2" opacity="0.65"/>
        <line x1="120" y1="104" x2="120" y2="142" stroke="#5A3F08" stroke-width="2" opacity="0.65"/>
        <line x1="128" y1="104" x2="128" y2="142" stroke="#5A3F08" stroke-width="2" opacity="0.65"/>
        <path d="M94 142 H146 V149 H94 Z" fill="#D4A437" stroke="#5A3F08" stroke-width="1.4"/>
        <path d="M88 149 H152 V157 H88 Z" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="1.8"/>
      `;
    case 'nakhoda_pembelajaran':
      // Admin: Ship's Helm / Navigator's Wheel
      return `
        <circle cx="120" cy="120" r="24" fill="none" stroke="url(#goldMain)" stroke-width="5.5"/>
        <circle cx="120" cy="120" r="9" fill="url(#goldMain)" stroke="#5A3F08" stroke-width="1.8"/>
        <g stroke="url(#goldMain)" stroke-width="4.5" stroke-linecap="round">
          <line x1="120" y1="78" x2="120" y2="162"/>
          <line x1="78" y1="120" x2="162" y2="120"/>
          <line x1="90" y1="90" x2="150" y2="150"/>
          <line x1="150" y1="90" x2="90" y2="150"/>
        </g>
        <circle cx="120" cy="120" r="4" fill="#3B2906"/>
      `;
  }
}

export function buildTitleStampSvgString(
  titleId: AnyWrappedTitleId,
  topText: string,
  bottomText: string,
  uid = 'stamp'
): string {
  const safeTop = escapeXml(topText.toUpperCase());
  const safeBottom = escapeXml(bottomText.toUpperCase());
  const isAdminSeal = ADMIN_TITLE_IDS.has(titleId);

  // Build scalloped seal outer ring path (Admin uses distinct regal 16-point star crest; Student uses 28-tooth scalloped seal)
  const teeth = isAdminSeal ? 16 : 28;
  const cx = 120;
  const cy = 120;
  const rOuter = isAdminSeal ? 114 : 112;
  const rInner = isAdminSeal ? 102 : 104;
  let scalloped = '';
  for (let i = 0; i < teeth; i++) {
    const a1 = (i / teeth) * Math.PI * 2;
    const aMid = ((i + 0.5) / teeth) * Math.PI * 2;
    const x1 = cx + Math.cos(a1) * rOuter;
    const y1 = cy + Math.sin(a1) * rOuter;
    const xm = cx + Math.cos(aMid) * rInner;
    const ym = cy + Math.sin(aMid) * rInner;
    scalloped += i === 0 ? `M ${x1.toFixed(1)} ${y1.toFixed(1)} ` : `L ${x1.toFixed(1)} ${y1.toFixed(1)} `;
    scalloped += `L ${xm.toFixed(1)} ${ym.toFixed(1)} `;
  }
  scalloped += 'Z';

  const topArcId = `${uid}-top-arc`;
  const bottomArcId = `${uid}-bot-arc`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240" role="img" aria-label="${safeTop}">
  <defs>
    <linearGradient id="goldMain" x1="0%" y1="0%" x2="100%" y2="100%">
      ${
        isAdminSeal
          ? `<stop offset="0%" stop-color="#FFF5CC"/>
      <stop offset="32%" stop-color="#F0C766"/>
      <stop offset="68%" stop-color="#C98A28"/>
      <stop offset="100%" stop-color="#FFE394"/>`
          : `<stop offset="0%" stop-color="#FFF2B8"/>
      <stop offset="35%" stop-color="#E5BC52"/>
      <stop offset="70%" stop-color="#C29028"/>
      <stop offset="100%" stop-color="#F1CF6F"/>`
      }
    </linearGradient>
    <radialGradient id="sealFill" cx="38%" cy="32%" r="70%">
      ${
        isAdminSeal
          ? `<stop offset="0%" stop-color="#3C2318"/>
      <stop offset="58%" stop-color="#20130E"/>
      <stop offset="100%" stop-color="#110A08"/>`
          : `<stop offset="0%" stop-color="#2E2613"/>
      <stop offset="60%" stop-color="#19160E"/>
      <stop offset="100%" stop-color="#0F0D09"/>`
      }
    </radialGradient>
    <path id="${topArcId}" d="M 38,120 A 82,82 0 1,1 202,120"/>
    <path id="${bottomArcId}" d="M 202,120 A 82,82 0 0,1 38,120"/>
  </defs>

  <!-- Scalloped Gold Rim -->
  <path d="${scalloped}" fill="url(#goldMain)" opacity="0.96"/>
  <!-- Recessed Wax/Dark Ink Center -->
  <circle cx="120" cy="120" r="97" fill="url(#sealFill)" stroke="${isAdminSeal ? '#8A4E1A' : '#705110'}" stroke-width="2.2"/>
  <!-- Outer Double Filigree -->
  <circle cx="120" cy="120" r="91" fill="none" stroke="url(#goldMain)" stroke-width="${isAdminSeal ? '2' : '1.6'}" opacity="0.92"/>
  <circle cx="120" cy="120" r="68" fill="none" stroke="url(#goldMain)" stroke-width="1.8" opacity="0.88"/>
  <circle cx="120" cy="120" r="62" fill="none" stroke="url(#goldMain)" stroke-width="1" stroke-dasharray="${isAdminSeal ? '2 3' : '3 3'}" opacity="0.72"/>

  <!-- Curved Title Name on Stamp -->
  <text font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="11.2" font-weight="800" fill="#FBE5A0" letter-spacing="1.3">
    <textPath href="#${topArcId}" startOffset="50%" text-anchor="middle">${safeTop}</textPath>
  </text>
  <text font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="9" font-weight="700" fill="#DFBE62" letter-spacing="1.2">
    <textPath href="#${bottomArcId}" startOffset="50%" text-anchor="middle">${safeBottom}</textPath>
  </text>

  <!-- Small Gold Divider Markers -->
  ${
    isAdminSeal
      ? `<polygon points="38,116 42,120 38,124 34,120" fill="url(#goldMain)"/>
  <polygon points="202,116 206,120 202,124 198,120" fill="url(#goldMain)"/>`
      : `<circle cx="38" cy="120" r="2.8" fill="url(#goldMain)"/>
  <circle cx="202" cy="120" r="2.8" fill="url(#goldMain)"/>`
  }

  <!-- Center Unique Emblem -->
  ${buildCenterIconPath(titleId)}
</svg>`;
}

export function buildFamiliarAnimalSvgString(titleId: AnyWrappedTitleId): string {
  const isAdmin = ADMIN_TITLE_IDS.has(titleId);
  const wrap = (label: string, body: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 180" width="220" height="180" role="img" aria-label="Ilustrasi ${escapeXml(label)}">
  <defs>
    <radialGradient id="famHalo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${isAdmin ? '#F0C766' : '#E8C764'}" stop-opacity="${isAdmin ? '0.36' : '0.32'}"/>
      <stop offset="68%" stop-color="${isAdmin ? '#C97B3B' : '#B5D45D'}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="#171A17" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="famGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FBE9A6"/>
      <stop offset="55%" stop-color="#E0B54B"/>
      <stop offset="100%" stop-color="#B98A22"/>
    </linearGradient>
    <linearGradient id="famMint" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#DCECB8"/>
      <stop offset="100%" stop-color="#B5D45D"/>
    </linearGradient>
  </defs>
  <ellipse cx="110" cy="96" rx="86" ry="68" fill="url(#famHalo)"/>
  ${body}
</svg>`;

  switch (titleId) {
    case 'kilat_deadline':
      // Cheetah — sleek leaping silhouette with spots & speed lines
      return wrap(
        'Cheetah',
        `
        <g stroke="#B5D45D" stroke-width="2.5" stroke-linecap="round" opacity="0.65">
          <line x1="22" y1="86" x2="52" y2="86"/>
          <line x1="14" y1="100" x2="44" y2="100"/>
          <line x1="28" y1="114" x2="56" y2="114"/>
        </g>
        <!-- Tail -->
        <path d="M58 106 C38 112 28 96 34 80" fill="none" stroke="url(#famGold)" stroke-width="7" stroke-linecap="round"/>
        <!-- Body -->
        <path d="M56 104 C74 86 112 72 146 78 C154 79 162 72 169 64 C174 58 184 58 190 66 C194 72 190 79 183 82 C176 85 168 88 160 94 C140 110 100 112 72 114 Z" fill="url(#famGold)" stroke="#4A3507" stroke-width="2"/>
        <!-- Front & back leaping legs -->
        <path d="M148 92 L176 118 L186 128" fill="none" stroke="url(#famGold)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M138 96 L158 128 L166 142" fill="none" stroke="#C9992D" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M74 108 L54 134 L42 142" fill="none" stroke="url(#famGold)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M88 110 L76 138 L68 148" fill="none" stroke="#C9992D" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Ear & tear mark & eye -->
        <circle cx="176" cy="60" r="4" fill="#D5A636"/>
        <circle cx="182" cy="68" r="2.2" fill="#171A17"/>
        <path d="M181 71 L179 78" stroke="#171A17" stroke-width="1.8" stroke-linecap="round"/>
        <!-- Characteristic spots -->
        <g fill="#3E2C06" opacity="0.65">
          <circle cx="96" cy="96" r="2.6"/><circle cx="109" cy="89" r="2.3"/>
          <circle cx="122" cy="94" r="2.7"/><circle cx="136" cy="87" r="2.2"/>
          <circle cx="104" cy="103" r="2.1"/><circle cx="132" cy="98" r="2.3"/>
          <circle cx="82" cy="102" r="2.2"/><circle cx="148" cy="85" r="2"/>
        </g>
        `
      );

    case 'arsitek_pengetahuan':
      // Burung Hantu (Owl) perched on branch with geometric plumage
      return wrap(
        'Burung Hantu',
        `
        <!-- Branch -->
        <path d="M40 144 Q110 138 184 148" fill="none" stroke="#B5D45D" stroke-width="5" stroke-linecap="round"/>
        <path d="M164 145 Q176 132 188 134" fill="none" stroke="#B5D45D" stroke-width="3" stroke-linecap="round"/>
        <ellipse cx="188" cy="133" rx="6" ry="3.5" fill="url(#famMint)" transform="rotate(-18 188 133)"/>
        <!-- Owl Body -->
        <path d="M74 136 C68 100 76 58 110 56 C144 58 152 100 146 136 C134 144 86 144 74 136 Z" fill="url(#famGold)" stroke="#4A3507" stroke-width="2"/>
        <!-- Ear tufts -->
        <path d="M84 62 L76 42 L98 58 Z" fill="#D4A437" stroke="#4A3507" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M136 62 L144 42 L122 58 Z" fill="#D4A437" stroke="#4A3507" stroke-width="1.8" stroke-linejoin="round"/>
        <!-- Wings -->
        <path d="M76 88 C62 104 66 128 84 136 C86 116 84 100 76 88 Z" fill="#B98A22" stroke="#4A3507" stroke-width="1.6"/>
        <path d="M144 88 C158 104 154 128 136 136 C134 116 136 100 144 88 Z" fill="#B98A22" stroke="#4A3507" stroke-width="1.6"/>
        <!-- Chest crest -->
        <ellipse cx="110" cy="116" rx="22" ry="22" fill="#FFF3C8" opacity="0.88"/>
        <g fill="none" stroke="#B98A22" stroke-width="1.8" stroke-linecap="round">
          <path d="M98 108 Q104 114 110 108 Q116 114 122 108"/>
          <path d="M96 120 Q103 126 110 120 Q117 126 124 120"/>
        </g>
        <!-- Eyes -->
        <circle cx="96" cy="78" r="12" fill="#FFF8DD" stroke="#4A3507" stroke-width="1.8"/>
        <circle cx="124" cy="78" r="12" fill="#FFF8DD" stroke="#4A3507" stroke-width="1.8"/>
        <circle cx="96" cy="78" r="5.5" fill="#171A17"/>
        <circle cx="124" cy="78" r="5.5" fill="#171A17"/>
        <circle cx="98" cy="76" r="1.8" fill="#FFFFFF"/>
        <circle cx="126" cy="76" r="1.8" fill="#FFFFFF"/>
        <!-- Beak -->
        <path d="M106 85 L114 85 L110 95 Z" fill="#8D5D10" stroke="#4A3507" stroke-width="1.2"/>
        <!-- Talons -->
        <path d="M98 139 L94 146 M102 139 L102 147 M118 139 L118 147 M122 139 L126 146" stroke="#5A3F08" stroke-width="2.6" stroke-linecap="round"/>
        `
      );

    case 'benteng_pantang_runtuh':
      // Badak (Rhinoceros) resolute armored stance
      return wrap(
        'Badak',
        `
        <!-- Ground line -->
        <path d="M36 144 H186" stroke="#B5D45D" stroke-width="4" stroke-linecap="round" opacity="0.7"/>
        <!-- Legs -->
        <rect x="64" y="108" width="18" height="36" rx="7" fill="#C9992D" stroke="#4A3507" stroke-width="1.8"/>
        <rect x="86" y="112" width="16" height="32" rx="6" fill="#A97D1E" stroke="#4A3507" stroke-width="1.6"/>
        <rect x="122" y="108" width="18" height="36" rx="7" fill="#C9992D" stroke="#4A3507" stroke-width="1.8"/>
        <rect x="142" y="112" width="16" height="32" rx="6" fill="#A97D1E" stroke="#4A3507" stroke-width="1.6"/>
        <!-- Body -->
        <path d="M52 106 C50 76 74 62 114 64 C132 65 148 70 160 80 L178 90 C184 94 186 104 176 112 C164 120 142 122 120 120 C88 122 60 118 52 106 Z" fill="url(#famGold)" stroke="#4A3507" stroke-width="2"/>
        <!-- Armor folds -->
        <path d="M126 68 C122 86 124 102 128 116" fill="none" stroke="#6E4E0D" stroke-width="2.4" stroke-linecap="round" opacity="0.65"/>
        <path d="M84 70 C80 86 82 102 86 114" fill="none" stroke="#6E4E0D" stroke-width="2.2" stroke-linecap="round" opacity="0.6"/>
        <!-- Ears -->
        <ellipse cx="152" cy="70" rx="5" ry="9" fill="#D4A437" stroke="#4A3507" stroke-width="1.6" transform="rotate(-18 152 70)"/>
        <!-- Iconic Horn -->
        <path d="M174 90 C180 78 184 68 186 58 C189 72 188 86 182 96 Z" fill="#FFF3C8" stroke="#4A3507" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M167 84 C170 77 173 72 174 68 C176 76 176 83 172 88 Z" fill="#FBE9A6" stroke="#4A3507" stroke-width="1.5" stroke-linejoin="round"/>
        <!-- Eye -->
        <circle cx="163" cy="87" r="2.6" fill="#171A17"/>
        <!-- Tail -->
        <path d="M53 96 Q44 104 46 116" fill="none" stroke="#8C6214" stroke-width="3" stroke-linecap="round"/>
        `
      );

    case 'penjaga_konsistensi':
      // Semut (Ant) steadily carrying a luminous golden leaf
      return wrap(
        'Semut',
        `
        <!-- Ground path -->
        <path d="M26 146 Q110 138 194 146" fill="none" stroke="#B5D45D" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="8 6"/>
        <!-- Carried luminous leaf -->
        <path d="M126 78 C142 42 182 36 188 60 C172 82 146 86 126 78 Z" fill="url(#famMint)" stroke="#2D6818" stroke-width="2"/>
        <path d="M128 76 Q158 58 184 60" fill="none" stroke="#3E7B27" stroke-width="1.8" stroke-linecap="round"/>
        <!-- Legs -->
        <g fill="none" stroke="#5A3F08" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M98 112 L88 128 L80 140"/>
          <path d="M108 114 L106 130 L102 142"/>
          <path d="M118 112 L128 128 L138 140"/>
          <path d="M92 108 L76 122 L66 138"/>
          <path d="M122 106 L142 122 L152 136"/>
        </g>
        <!-- Abdomen -->
        <ellipse cx="68" cy="108" rx="22" ry="16" fill="url(#famGold)" stroke="#4A3507" stroke-width="2" transform="rotate(-14 68 108)"/>
        <!-- Thorax -->
        <ellipse cx="106" cy="106" rx="16" ry="11" fill="#D6A536" stroke="#4A3507" stroke-width="2"/>
        <!-- Head -->
        <circle cx="136" cy="96" r="15" fill="url(#famGold)" stroke="#4A3507" stroke-width="2"/>
        <!-- Antennae -->
        <path d="M144 83 Q152 70 162 72" fill="none" stroke="#5A3F08" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M138 82 Q140 68 149 66" fill="none" stroke="#5A3F08" stroke-width="2.4" stroke-linecap="round"/>
        <!-- Eye & smile -->
        <circle cx="141" cy="93" r="2.6" fill="#171A17"/>
        <circle cx="142" cy="92" r="0.8" fill="#FFFFFF"/>
        <path d="M142 101 Q146 104 149 100" fill="none" stroke="#4A3507" stroke-width="1.8" stroke-linecap="round"/>
        `
      );

    case 'penggerak_kolaborasi':
      // Lumba-lumba (Dolphin) gracefully leaping over waves
      return wrap(
        'Lumba-lumba',
        `
        <!-- Ocean Waves -->
        <path d="M24 134 Q46 122 68 134 T112 134 T156 134 T198 134" fill="none" stroke="url(#famMint)" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M40 148 Q64 138 88 148 T136 148 T184 148" fill="none" stroke="#B5D45D" stroke-width="3" stroke-linecap="round" opacity="0.55"/>
        <!-- Leaping Dolphin -->
        <path d="M58 118 C66 78 104 52 146 62 C164 66 176 78 188 86 C192 89 190 94 183 94 C172 94 162 96 150 94 C122 86 92 96 78 124 Z" fill="url(#famGold)" stroke="#4A3507" stroke-width="2" stroke-linejoin="round"/>
        <!-- Lighter belly curve -->
        <path d="M84 114 C98 92 126 84 152 90 C158 92 166 93 172 93 C158 98 124 98 84 114 Z" fill="#FFF3C8" opacity="0.72"/>
        <!-- Dorsal fin -->
        <path d="M116 61 C116 46 128 42 134 59 Z" fill="#D4A437" stroke="#4A3507" stroke-width="1.8" stroke-linejoin="round"/>
        <!-- Side flipper -->
        <path d="M138 88 C134 104 126 112 120 108 C120 98 126 90 138 88 Z" fill="#C9992D" stroke="#4A3507" stroke-width="1.6"/>
        <!-- Tail fluke -->
        <path d="M62 116 C48 112 40 104 38 98 C48 104 58 106 66 110 C60 118 54 126 44 128 C52 122 58 118 62 116 Z" fill="#D4A437" stroke="#4A3507" stroke-width="1.6"/>
        <!-- Eye & joyful arc -->
        <circle cx="164" cy="79" r="2.6" fill="#171A17"/>
        <circle cx="165" cy="78" r="0.9" fill="#FFFFFF"/>
        <circle cx="148" cy="48" r="3" fill="#DCECB8" opacity="0.8"/>
        <circle cx="164" cy="40" r="2" fill="#B5D45D" opacity="0.8"/>
        `
      );

    case 'ksatria_detik_terakhir':
      // Kukang (Sloth) hanging calmly from branch with warm smile
      return wrap(
        'Kukang',
        `
        <!-- Branch -->
        <path d="M22 64 Q110 54 198 66" fill="none" stroke="#B5D45D" stroke-width="8" stroke-linecap="round"/>
        <ellipse cx="44" cy="54" rx="10" ry="5" fill="url(#famMint)" transform="rotate(-28 44 54)"/>
        <ellipse cx="180" cy="56" rx="11" ry="5.5" fill="url(#famMint)" transform="rotate(22 180 56)"/>
        <!-- Hanging arms -->
        <path d="M84 102 C74 86 74 72 80 62" fill="none" stroke="url(#famGold)" stroke-width="13" stroke-linecap="round"/>
        <path d="M138 102 C146 86 146 72 138 62" fill="none" stroke="url(#famGold)" stroke-width="13" stroke-linecap="round"/>
        <!-- Claws gripping branch -->
        <path d="M76 58 L78 66 M82 58 L84 66 M134 58 L136 66 M140 58 L142 66" stroke="#4A3507" stroke-width="2.2" stroke-linecap="round"/>
        <!-- Rounded body -->
        <ellipse cx="110" cy="122" rx="34" ry="26" fill="url(#famGold)" stroke="#4A3507" stroke-width="2"/>
        <!-- Head -->
        <circle cx="110" cy="96" r="25" fill="#DFB54E" stroke="#4A3507" stroke-width="2"/>
        <!-- Cream face mask -->
        <ellipse cx="110" cy="99" rx="19" ry="15" fill="#FFF4D2"/>
        <!-- Cozy eye patches -->
        <ellipse cx="101" cy="96" rx="7" ry="5.5" fill="#8C6214" transform="rotate(-12 101 96)"/>
        <ellipse cx="119" cy="96" rx="7" ry="5.5" fill="#8C6214" transform="rotate(12 119 96)"/>
        <!-- Calm eyes -->
        <circle cx="102" cy="96" r="2.2" fill="#171A17"/>
        <circle cx="118" cy="96" r="2.2" fill="#171A17"/>
        <!-- Nose & gentle smile -->
        <ellipse cx="110" cy="102" rx="3.2" ry="2.2" fill="#3B2906"/>
        <path d="M104 107 Q110 112 116 107" fill="none" stroke="#3B2906" stroke-width="1.8" stroke-linecap="round"/>
        <!-- Feet tucked comfortably -->
        <ellipse cx="90" cy="134" rx="10" ry="7" fill="#C9992D" stroke="#4A3507" stroke-width="1.6"/>
        <ellipse cx="130" cy="134" rx="10" ry="7" fill="#C9992D" stroke="#4A3507" stroke-width="1.6"/>
        `
      );

    case 'penjelajah_bertumbuh':
      // Penyu (Sea Turtle) swimming steadily forward
      return wrap(
        'Penyu',
        `
        <!-- Subtle water currents -->
        <path d="M32 132 Q62 122 92 132" fill="none" stroke="#B5D45D" stroke-width="3" stroke-linecap="round" opacity="0.55"/>
        <path d="M132 54 Q158 46 184 54" fill="none" stroke="#DCECB8" stroke-width="2.5" stroke-linecap="round" opacity="0.55"/>
        <!-- Flippers -->
        <path d="M126 78 C142 54 164 46 172 58 C164 72 148 84 134 90 Z" fill="url(#famMint)" stroke="#2D6818" stroke-width="1.8"/>
        <path d="M120 114 C136 138 156 146 164 136 C158 122 142 110 128 106 Z" fill="url(#famMint)" stroke="#2D6818" stroke-width="1.8"/>
        <path d="M74 86 C60 72 48 70 46 80 C56 88 66 94 74 96 Z" fill="#B5D45D" stroke="#2D6818" stroke-width="1.6"/>
        <path d="M74 110 C60 124 48 126 46 116 C56 108 66 102 74 100 Z" fill="#B5D45D" stroke="#2D6818" stroke-width="1.6"/>
        <!-- Head -->
        <ellipse cx="164" cy="96" rx="18" ry="12" fill="url(#famMint)" stroke="#2D6818" stroke-width="2"/>
        <circle cx="170" cy="92" r="2.5" fill="#171A17"/>
        <circle cx="171" cy="91" r="0.8" fill="#FFFFFF"/>
        <path d="M174 100 Q178 102 181 98" fill="none" stroke="#2D6818" stroke-width="1.6" stroke-linecap="round"/>
        <!-- Shell -->
        <ellipse cx="106" cy="98" rx="44" ry="32" fill="url(#famGold)" stroke="#4A3507" stroke-width="2.2"/>
        <!-- Hexagonal shell pattern -->
        <polygon points="94,84 114,84 124,98 114,112 94,112 84,98" fill="#C9992D" stroke="#5A3F08" stroke-width="1.8"/>
        <path d="M94 84 L82 72 M114 84 L126 72 M124 98 L148 98 M114 112 L126 124 M94 112 L82 124 M84 98 L64 98" stroke="#5A3F08" stroke-width="1.6" stroke-linecap="round"/>
        `
      );

    case 'arsitek_kelas':
      // Rajawali (Eagle) soaring with wide golden wings
      return wrap(
        'Rajawali',
        `
        <!-- Subtle wind arcs -->
        <path d="M24 128 Q58 118 86 130" fill="none" stroke="#E5C15E" stroke-width="2.2" stroke-linecap="round" opacity="0.45"/>
        <path d="M136 130 Q168 118 198 128" fill="none" stroke="#E5C15E" stroke-width="2.2" stroke-linecap="round" opacity="0.45"/>
        <!-- Wide majestic left wing -->
        <path d="M104 94 C78 60 44 48 16 56 C28 68 38 72 48 74 C32 76 26 84 22 92 C40 90 56 88 66 94 C54 98 48 106 46 114 C66 106 86 102 104 106 Z" fill="url(#famGold)" stroke="#4A2E07" stroke-width="2" stroke-linejoin="round"/>
        <!-- Wide majestic right wing -->
        <path d="M116 94 C142 60 176 48 204 56 C192 68 182 72 172 74 C188 76 194 84 198 92 C180 90 164 88 154 94 C166 98 172 106 174 114 C154 106 134 102 116 106 Z" fill="url(#famGold)" stroke="#4A2E07" stroke-width="2" stroke-linejoin="round"/>
        <!-- Inner wing feather accents -->
        <path d="M40 66 Q66 70 92 92 M180 66 Q154 70 128 92" fill="none" stroke="#FFF4C8" stroke-width="2" stroke-linecap="round" opacity="0.65"/>
        <!-- Fan tail -->
        <path d="M100 116 L90 148 L110 142 L130 148 L120 116 Z" fill="#C98A28" stroke="#4A2E07" stroke-width="1.8" stroke-linejoin="round"/>
        <!-- Central chest body -->
        <ellipse cx="110" cy="100" rx="17" ry="24" fill="#B87A1F" stroke="#4A2E07" stroke-width="2"/>
        <!-- Crowned white-gold head -->
        <path d="M98 78 C96 58 106 50 118 54 C126 56 128 66 122 78 Z" fill="#FFF4D2" stroke="#4A2E07" stroke-width="1.8"/>
        <!-- Sharp golden beak -->
        <path d="M122 62 L136 66 L124 72 Z" fill="#E5B23E" stroke="#4A2E07" stroke-width="1.6" stroke-linejoin="round"/>
        <!-- Focused eye -->
        <circle cx="114" cy="63" r="2.6" fill="#171A17"/>
        <circle cx="115" cy="62" r="0.9" fill="#FFFFFF"/>
        <!-- Subtle crest feather -->
        <path d="M104 54 L96 45 L108 51" fill="#F0C766" stroke="#4A2E07" stroke-width="1.4" stroke-linejoin="round"/>
        `
      );

    case 'penilai_berdedikasi':
      // Singa (Lion) noble profile with radiant golden mane
      return wrap(
        'Singa',
        `
        <!-- Ground line -->
        <path d="M44 148 H176" stroke="#E5C15E" stroke-width="3.5" stroke-linecap="round" opacity="0.55"/>
        <!-- Noble sunburst mane -->
        <path d="M110 34 C128 34 140 42 150 54 C162 66 164 84 158 102 C152 120 138 134 124 140 C114 144 106 144 96 140 C82 134 68 120 62 102 C56 84 58 66 70 54 C80 42 92 34 110 34 Z" fill="#B8731E" stroke="#422508" stroke-width="2"/>
        <!-- Inner layered mane -->
        <path d="M110 46 C126 46 138 56 144 70 C150 86 146 106 136 120 C126 130 118 132 110 132 C102 132 94 130 84 120 C74 106 70 86 76 70 C82 56 94 46 110 46 Z" fill="url(#famGold)" stroke="#5A3709" stroke-width="1.8"/>
        <!-- Ears -->
        <circle cx="84" cy="60" r="9" fill="#E0A93E" stroke="#422508" stroke-width="1.8"/>
        <circle cx="136" cy="60" r="9" fill="#E0A93E" stroke="#422508" stroke-width="1.8"/>
        <circle cx="84" cy="60" r="4.5" fill="#703E12"/>
        <circle cx="136" cy="60" r="4.5" fill="#703E12"/>
        <!-- Regal face -->
        <path d="M84 84 C84 64 96 56 110 56 C124 56 136 64 136 84 C136 104 124 118 110 120 C96 118 84 104 84 84 Z" fill="#FFF1C2" stroke="#4A2E07" stroke-width="2"/>
        <!-- Brow lines -->
        <path d="M93 78 L103 82 M127 78 L117 82" stroke="#5A3709" stroke-width="2.2" stroke-linecap="round"/>
        <!-- Calm, fair eyes -->
        <circle cx="97" cy="86" r="3.4" fill="#171A17"/>
        <circle cx="123" cy="86" r="3.4" fill="#171A17"/>
        <circle cx="98" cy="84.8" r="1.2" fill="#FFFFFF"/>
        <circle cx="124" cy="84.8" r="1.2" fill="#FFFFFF"/>
        <!-- Nose & regal muzzle -->
        <path d="M103 96 H117 L110 105 Z" fill="#4A260C"/>
        <path d="M110 105 V111 M102 110 Q110 116 118 110" fill="none" stroke="#4A260C" stroke-width="2" stroke-linecap="round"/>
        <!-- Crown highlight on forehead -->
        <polygon points="110,62 114,68 110,74 106,68" fill="#E0A93E" opacity="0.8"/>
        `
      );

    case 'penggerak_semangat':
      // Kuda (Stallion) dynamic rearing silhouette with flowing golden mane
      return wrap(
        'Kuda',
        `
        <!-- Ground momentum trail -->
        <path d="M28 148 H188" stroke="#E5C15E" stroke-width="3.5" stroke-linecap="round" opacity="0.6"/>
        <path d="M24 134 H60" stroke="#F0C766" stroke-width="2.4" stroke-linecap="round" opacity="0.5"/>
        <!-- Flowing tail -->
        <path d="M68 102 C48 98 34 114 30 132 C42 126 52 122 66 118 Z" fill="#C98A28" stroke="#4A2E07" stroke-width="1.8" stroke-linejoin="round"/>
        <!-- Rear planted legs -->
        <path d="M74 108 L64 146 M88 110 L86 146" stroke="#C98A28" stroke-width="9" stroke-linecap="round"/>
        <!-- Body rearing diagonally upward -->
        <path d="M66 106 C80 86 114 78 136 86 C144 68 150 56 158 48 C166 50 176 58 184 68 C186 72 182 78 175 78 C168 78 162 76 156 80 C150 96 142 108 124 116 C100 124 78 122 66 106 Z" fill="url(#famGold)" stroke="#4A2E07" stroke-width="2" stroke-linejoin="round"/>
        <!-- Raised front legs -->
        <path d="M138 100 L166 116 L180 134" fill="none" stroke="url(#famGold)" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M128 104 L148 126 L146 144" fill="none" stroke="#C98A28" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Flowing heroic mane -->
        <path d="M156 48 C142 46 126 54 118 68 C128 66 134 68 136 74 C128 76 122 82 118 90 C132 86 144 76 150 62 Z" fill="#FFF3C8" stroke="#4A2E07" stroke-width="1.6" stroke-linejoin="round"/>
        <!-- Pointed ears -->
        <path d="M158 48 L156 36 L166 47 Z" fill="#E0A93E" stroke="#4A2E07" stroke-width="1.6"/>
        <path d="M164 49 L166 39 L172 52 Z" fill="#D4982A" stroke="#4A2E07" stroke-width="1.5"/>
        <!-- Eye & bright star -->
        <circle cx="164" cy="60" r="2.4" fill="#171A17"/>
        <circle cx="165" cy="59" r="0.8" fill="#FFFFFF"/>
        <circle cx="186" cy="48" r="2.8" fill="#FFF2B8" opacity="0.85"/>
        <circle cx="194" cy="60" r="2" fill="#E5C15E" opacity="0.75"/>
        `
      );

    case 'penjaga_ritme':
      // Gajah (Elephant) steady noble stance with raised lucky trunk
      return wrap(
        'Gajah',
        `
        <!-- Ground line -->
        <path d="M30 148 H192" stroke="#E5C15E" stroke-width="4" stroke-linecap="round" opacity="0.65"/>
        <!-- Strong pillar legs -->
        <rect x="64" y="106" width="20" height="42" rx="8" fill="#C98A28" stroke="#4A2E07" stroke-width="1.8"/>
        <rect x="88" y="112" width="17" height="36" rx="7" fill="#A9701B" stroke="#4A2E07" stroke-width="1.6"/>
        <rect x="122" y="106" width="20" height="42" rx="8" fill="#C98A28" stroke="#4A2E07" stroke-width="1.8"/>
        <rect x="142" y="112" width="17" height="36" rx="7" fill="#A9701B" stroke="#4A2E07" stroke-width="1.6"/>
        <!-- Tail -->
        <path d="M56 96 Q44 110 46 124" fill="none" stroke="#8C5914" stroke-width="3.2" stroke-linecap="round"/>
        <!-- Rounded majestic body -->
        <path d="M56 104 C54 70 84 54 126 58 C148 60 162 72 164 92 C164 112 146 122 118 120 C84 122 60 118 56 104 Z" fill="url(#famGold)" stroke="#4A2E07" stroke-width="2"/>
        <!-- Ceremonial gold saddle cloth -->
        <path d="M90 60 C108 56 124 58 134 62 L130 98 H94 Z" fill="#6F3E16" stroke="#F5D782" stroke-width="2"/>
        <circle cx="112" cy="79" r="5" fill="#F5D782"/>
        <!-- Big wise ear -->
        <ellipse cx="140" cy="82" rx="18" ry="22" fill="#D4982A" stroke="#4A2E07" stroke-width="2" transform="rotate(-10 140 82)"/>
        <!-- Raised trunk (symbol of wisdom & fortune) -->
        <path d="M162 84 C178 86 186 76 188 60 C188 52 180 48 176 54" fill="none" stroke="url(#famGold)" stroke-width="13" stroke-linecap="round"/>
        <path d="M162 84 C178 86 186 76 188 60 C188 52 180 48 176 54" fill="none" stroke="#4A2E07" stroke-width="1.8" stroke-linecap="round" opacity="0.45"/>
        <!-- Ivory tusk -->
        <path d="M158 96 Q172 104 180 94" fill="none" stroke="#FFF8DC" stroke-width="5" stroke-linecap="round"/>
        <!-- Wise gentle eye -->
        <circle cx="158" cy="76" r="2.6" fill="#171A17"/>
        <circle cx="159" cy="75" r="0.9" fill="#FFFFFF"/>
        `
      );

    case 'nakhoda_pembelajaran':
      // Paus (Whale) serene navigator gliding through golden waves with subtle spout
      return wrap(
        'Paus',
        `
        <!-- Ocean waves -->
        <path d="M22 132 Q46 120 70 132 T118 132 T166 132 T200 132" fill="none" stroke="#F0C766" stroke-width="4" stroke-linecap="round" opacity="0.72"/>
        <path d="M36 146 Q62 136 88 146 T140 146 T186 146" fill="none" stroke="#E5C15E" stroke-width="2.6" stroke-linecap="round" opacity="0.42"/>
        <!-- Gentle water spout -->
        <path d="M138 66 Q134 46 122 42 M142 66 Q148 44 160 42" fill="none" stroke="#FFF4C8" stroke-width="3" stroke-linecap="round" opacity="0.8"/>
        <circle cx="122" cy="40" r="2.5" fill="#FFF4C8" opacity="0.75"/>
        <circle cx="160" cy="40" r="2.5" fill="#FFF4C8" opacity="0.75"/>
        <!-- Tail fluke -->
        <path d="M62 104 C44 96 34 80 34 72 C46 82 56 90 66 96 C62 84 62 72 68 64 C72 78 72 90 68 100 Z" fill="#C98A28" stroke="#4A2E07" stroke-width="1.8" stroke-linejoin="round"/>
        <!-- Serene whale body -->
        <path d="M60 100 C74 72 118 60 160 72 C178 78 190 92 190 108 C186 122 162 128 132 126 C96 124 72 118 60 100 Z" fill="url(#famGold)" stroke="#4A2E07" stroke-width="2" stroke-linejoin="round"/>
        <!-- Light cream ribbed belly -->
        <path d="M86 112 C110 108 148 108 186 108 C182 120 158 126 130 124 C106 123 92 118 86 112 Z" fill="#FFF3C8" opacity="0.85"/>
        <!-- Belly grooves -->
        <path d="M108 118 Q138 118 168 116" fill="none" stroke="#C98A28" stroke-width="1.6" stroke-linecap="round"/>
        <!-- Side pectoral fin -->
        <path d="M128 106 C122 122 110 132 98 130 C104 118 112 108 128 106 Z" fill="#B87A1F" stroke="#4A2E07" stroke-width="1.8" stroke-linejoin="round"/>
        <!-- Gentle eye & warm smile -->
        <circle cx="164" cy="94" r="2.8" fill="#171A17"/>
        <circle cx="165" cy="93" r="0.9" fill="#FFFFFF"/>
        <path d="M158 106 Q172 109 186 104" fill="none" stroke="#4A2E07" stroke-width="1.8" stroke-linecap="round"/>
        `
      );
  }
}

export async function loadSvgAsImage(svgString: string): Promise<HTMLImageElement> {
  const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat ilustrasi SVG untuk ekspor.'));
    img.src = encoded;
  });
}
