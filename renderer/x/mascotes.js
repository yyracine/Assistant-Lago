// Assistant Lago 1.14 — bonequinhos, robôs e IAs para o ícone (SVG próprio, 256x256, tudo dentro do círculo central para não cortar).
(function () {
  'use strict';
  const eye = (x, y, r = 13, c = '#0b1020') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x + r * 0.35}" cy="${y - r * 0.4}" r="${r * 0.35}" fill="#fff"/>`;
  const blush = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="6" fill="#ff7aa8" opacity=".55"/>`;
  const M = {
    robofofo: ['🤖 Robozinho', (c) => `<rect x="120" y="40" width="16" height="30" rx="6" fill="#dfe9f5"/><circle cx="128" cy="38" r="13" fill="${c}"/><circle cx="128" cy="38" r="6" fill="#fff"/>
      <rect x="44" y="104" width="20" height="44" rx="10" fill="#b9c8da"/><rect x="192" y="104" width="20" height="44" rx="10" fill="#b9c8da"/>
      <rect x="58" y="66" width="140" height="124" rx="40" fill="#eef4fb"/><rect x="74" y="86" width="108" height="72" rx="28" fill="#0d1a2e"/>
      <ellipse cx="104" cy="120" rx="12" ry="15" fill="${c}"/><ellipse cx="152" cy="120" rx="12" ry="15" fill="${c}"/><path d="M110 142q18 12 36 0" stroke="${c}" stroke-width="6" fill="none" stroke-linecap="round"/>
      <rect x="92" y="194" width="72" height="22" rx="11" fill="#cfdbe9"/>`],
    robotela: ['🖥️ Robô tela', (c) => `<rect x="54" y="58" width="148" height="118" rx="22" fill="#2a3346"/><rect x="66" y="70" width="124" height="94" rx="14" fill="#081321"/>
      <rect x="88" y="98" width="26" height="12" rx="6" fill="${c}"/><rect x="142" y="98" width="26" height="12" rx="6" fill="${c}"/><path d="M104 136h48" stroke="${c}" stroke-width="7" stroke-linecap="round"/>
      <rect x="112" y="176" width="32" height="18" fill="#2a3346"/><rect x="82" y="192" width="92" height="16" rx="8" fill="#3a4660"/><circle cx="196" cy="70" r="8" fill="#39ff88"/>`],
    robodourado: ['🦾 Robô forte', (c) => `<path d="M78 70h100l18 40v54l-22 34H82l-22-34v-54z" fill="#f3c54a"/><path d="M90 84h76l12 28v40l-14 22H92l-14-22v-40z" fill="#c58e12"/>
      <rect x="92" y="112" width="72" height="22" rx="11" fill="#14100a"/><rect x="100" y="117" width="22" height="12" rx="6" fill="${c}"/><rect x="134" y="117" width="22" height="12" rx="6" fill="${c}"/>
      <rect x="110" y="152" width="36" height="8" rx="4" fill="#14100a"/><path d="M128 40v30" stroke="#f3c54a" stroke-width="8"/><circle cx="128" cy="38" r="10" fill="${c}"/>`],
    astronauta: ['👩‍🚀 Astronauta', (c) => `<rect x="70" y="170" width="116" height="48" rx="22" fill="#e9eef5"/><rect x="108" y="178" width="40" height="24" rx="6" fill="${c}"/>
      <circle cx="128" cy="112" r="72" fill="#f4f7fb"/><circle cx="128" cy="112" r="72" fill="none" stroke="#c8d3e2" stroke-width="6"/>
      <rect x="74" y="76" width="108" height="78" rx="38" fill="#0b1a33"/><path d="M92 96q16-12 34-10" stroke="${c}" stroke-width="8" fill="none" stroke-linecap="round" opacity=".9"/>
      <circle cx="156" cy="128" r="6" fill="#fff" opacity=".8"/><circle cx="104" cy="134" r="3" fill="#fff" opacity=".6"/>`],
    alien: ['👽 Alien', () => `<path d="M128 40c52 0 80 34 80 74 0 46-42 98-80 98s-80-52-80-98c0-40 28-74 80-74z" fill="#7dff8a"/>
      <path d="M76 120c10-16 30-18 44-6-2 22-26 34-44 22-4-6-4-12 0-16z" fill="#0b1410"/><path d="M180 120c-10-16-30-18-44-6 2 22 26 34 44 22 4-6 4-12 0-16z" fill="#0b1410"/>
      <circle cx="94" cy="124" r="5" fill="#fff"/><circle cx="162" cy="124" r="5" fill="#fff"/><path d="M116 176q12 6 24 0" stroke="#0b1410" stroke-width="5" fill="none" stroke-linecap="round"/>`],
    fantasma: ['👻 Fantasminha', () => `<path d="M64 120a64 64 0 0 1 128 0v88l-21-16-22 16-21-16-21 16-22-16-21 16z" fill="#f7f8ff"/>
      ${eye(104, 120, 12)}${eye(152, 120, 12)}${blush(88, 146)}${blush(168, 146)}<ellipse cx="128" cy="150" rx="9" ry="11" fill="#0b1020"/>`],
    gato: ['🐱 Gatinho', () => `<path d="M58 70l40 24h60l40-24-8 66H66z" fill="#ffb054"/><path d="M68 84l24 16-20 14zM188 84l-24 16 20 14z" fill="#ffd9a8"/>
      <ellipse cx="128" cy="144" rx="80" ry="66" fill="#ffb054"/><path d="M96 92l10 26M128 88v28M160 92l-10 26" stroke="#e08a2c" stroke-width="7" stroke-linecap="round"/>
      ${eye(100, 140, 12)}${eye(156, 140, 12)}<path d="M120 164h16l-8 9z" fill="#ff7aa8"/><path d="M128 173q-8 10-18 4M128 173q8 10 18 4" stroke="#7a3f10" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M48 160l34 4M48 176l34-2M208 160l-34 4M208 176l-34-2" stroke="#7a3f10" stroke-width="3" stroke-linecap="round"/>`],
    cachorro: ['🐶 Cachorrinho', () => `<ellipse cx="128" cy="134" rx="70" ry="68" fill="#e8c08e"/><path d="M62 84c-22 10-24 62-6 86 18-8 24-44 20-76z" fill="#8a5a2b"/><path d="M194 84c22 10 24 62 6 86-18-8-24-44-20-76z" fill="#8a5a2b"/>
      <ellipse cx="128" cy="168" rx="38" ry="28" fill="#f7e3c8"/>${eye(104, 128, 11)}${eye(152, 128, 11)}<ellipse cx="128" cy="156" rx="14" ry="10" fill="#1b1410"/>
      <path d="M128 166v10M128 176q-12 10-22 0M128 176q12 10 22 0" stroke="#1b1410" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M120 184q8 18 16 0z" fill="#ff6b8a"/>`],
    coruja: ['🦉 Coruja', (c) => `<path d="M64 70l24 20h80l24-20v120c0 18-30 30-64 30s-64-12-64-30z" fill="#8b5cf6"/><ellipse cx="128" cy="170" rx="40" ry="38" fill="#c4b5fd"/>
      <circle cx="100" cy="116" r="28" fill="#fff"/><circle cx="156" cy="116" r="28" fill="#fff"/>${eye(100, 116, 14)}${eye(156, 116, 14)}<path d="M118 140h20l-10 16z" fill="#ffb020"/>
      <path d="M110 176q6 6 12 0M134 176q6 6 12 0M122 192q6 6 12 0" stroke="#8b5cf6" stroke-width="4" fill="none"/>`],
    panda: ['🐼 Panda', () => `<circle cx="74" cy="72" r="26" fill="#1b1b22"/><circle cx="182" cy="72" r="26" fill="#1b1b22"/><ellipse cx="128" cy="134" rx="82" ry="76" fill="#fbfbff"/>
      <ellipse cx="96" cy="128" rx="22" ry="28" fill="#1b1b22" transform="rotate(-24 96 128)"/><ellipse cx="160" cy="128" rx="22" ry="28" fill="#1b1b22" transform="rotate(24 160 128)"/>
      <circle cx="98" cy="128" r="8" fill="#fff"/><circle cx="158" cy="128" r="8" fill="#fff"/><ellipse cx="128" cy="160" rx="12" ry="8" fill="#1b1b22"/><path d="M116 176q12 10 24 0" stroke="#1b1b22" stroke-width="4" fill="none" stroke-linecap="round"/>`],
    raposa: ['🦊 Raposa', () => `<path d="M52 58l52 40h48l52-40-6 70-72 88-72-88z" fill="#ff7a2f"/><path d="M62 74l30 26-24 14zM194 74l-30 26 24 14z" fill="#ffd2b0"/>
      <path d="M58 128l70 88 70-88c-24 10-46 10-70 10s-46 0-70-10z" fill="#fff4ea"/>${eye(102, 124, 10)}${eye(154, 124, 10)}<ellipse cx="128" cy="190" rx="11" ry="8" fill="#1b1410"/>`],
    pinguim: ['🐧 Pinguim', () => `<ellipse cx="128" cy="134" rx="74" ry="86" fill="#1d2433"/><ellipse cx="128" cy="150" rx="52" ry="66" fill="#fbfbff"/>
      <circle cx="104" cy="112" r="18" fill="#fff"/><circle cx="152" cy="112" r="18" fill="#fff"/>${eye(106, 114, 9)}${eye(150, 114, 9)}<path d="M114 132h28l-14 14z" fill="#ffb020"/>
      ${blush(92, 140)}${blush(164, 140)}<ellipse cx="104" cy="214" rx="18" ry="8" fill="#ffb020"/><ellipse cx="152" cy="214" rx="18" ry="8" fill="#ffb020"/>`],
    dino: ['🦖 Dino', () => `<path d="M60 120c0-44 30-74 76-74 40 0 64 26 64 58v34c0 40-30 74-70 74H90c-18 0-30-14-30-30z" fill="#4ade80"/>
      <path d="M96 52l10-16 10 14 12-16 10 16 12-12 6 16" fill="#22c55e"/>${eye(150, 104, 12)}<path d="M120 156q34 14 72-6" stroke="#14532d" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M132 160l6 12 6-10 6 10 6-12" fill="#fff"/><circle cx="182" cy="128" r="4" fill="#14532d"/>`],
    mago: ['🧙 Mago', (c) => `<path d="M128 26l58 104H70z" fill="#5b3fd6"/><path d="M60 128h136c0 10-8 16-18 16H78c-10 0-18-6-18-16z" fill="#7c5cff"/>
      <path d="M118 58l6 10 12 2-9 8 2 12-11-6-11 6 2-12-9-8 12-2z" fill="#ffd23f"/><ellipse cx="128" cy="160" rx="46" ry="30" fill="#ffd6b5"/>
      ${eye(110, 156, 7)}${eye(146, 156, 7)}<path d="M82 170c8 38 30 50 46 50s38-12 46-50c-14 10-30 12-46 12s-32-2-46-12z" fill="#f1f5f9"/><path d="M116 180q12 8 24 0" stroke="#8a5a2b" stroke-width="4" fill="none" stroke-linecap="round"/>`],
    ninja: ['🥷 Ninja', (c) => `<circle cx="128" cy="128" r="84" fill="#1f2433"/><path d="M48 112h160v40H48z" fill="#f2d2b6"/><path d="M48 104h160v12H48z" fill="${c}"/>
      <path d="M200 106l28-14-6 22 18 8-30 6z" fill="${c}"/><path d="M84 130q16-10 30 0M142 130q16-10 30 0" stroke="#0b1020" stroke-width="9" stroke-linecap="round" fill="none"/>`],
    abelha: ['🐝 Abelha', () => `<ellipse cx="84" cy="88" rx="30" ry="22" fill="#e0f2fe" opacity=".9" transform="rotate(-30 84 88)"/><ellipse cx="172" cy="88" rx="30" ry="22" fill="#e0f2fe" opacity=".9" transform="rotate(30 172 88)"/>
      <ellipse cx="128" cy="140" rx="72" ry="66" fill="#ffd23f"/><path d="M68 150h120M72 176h112" stroke="#1b1410" stroke-width="16"/>${eye(104, 120, 11)}${eye(152, 120, 11)}
      <path d="M116 138q12 8 24 0" stroke="#1b1410" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M108 76q-8-24-22-30M148 76q8-24 22-30" stroke="#1b1410" stroke-width="5" fill="none" stroke-linecap="round"/>`],
    brilhoia: ['✨ IA brilho', (c) => `<path d="M118 40q10 66 70 76-60 10-70 76-10-66-70-76 60-10 70-76z" fill="#fff"/><path d="M184 50q5 30 30 34-25 4-30 34-5-30-30-34 25-4 30-34z" fill="#fff" opacity=".85"/>
      <path d="M176 152q4 22 22 26-18 4-22 26-4-22-22-26 18-4 22-26z" fill="${c}" stroke="#fff" stroke-width="5"/>`],
    cerebroia: ['🧠 Cérebro IA', (c) => `<path d="M98 54c-22 0-36 18-34 36-18 8-24 34-10 50-8 22 8 46 32 46 6 14 22 20 36 14V60c-6-4-14-6-24-6z" fill="#ff9ec4"/><path d="M158 54c22 0 36 18 34 36 18 8 24 34 10 50 8 22-8 46-32 46-6 14-22 20-36 14V60c6-4 14-6 24-6z" fill="#ffb8d4"/>
      <path d="M128 60v140" stroke="#c2185b" stroke-width="5"/><path d="M88 96q16 4 20 20M80 140q20-4 28 12M168 96q-16 4-20 20M176 140q-20-4-28 12" stroke="#c2185b" stroke-width="5" fill="none" stroke-linecap="round"/>
      <circle cx="128" cy="128" r="18" fill="${c}" stroke="#fff" stroke-width="5"/>`],
    chatia: ['💬 Chat IA', (c) => `<path d="M60 64h136a22 22 0 0 1 22 22v72a22 22 0 0 1-22 22h-70l-38 30v-30H60a22 22 0 0 1-22-22V86a22 22 0 0 1 22-22z" fill="#fff"/>
      <circle cx="94" cy="122" r="12" fill="${c}"/><circle cx="128" cy="122" r="12" fill="${c}"/><circle cx="162" cy="122" r="12" fill="${c}"/>`],
    orbeia: ['🔮 Orbe IA', (c) => `<circle cx="128" cy="120" r="74" fill="#ffffff22" stroke="#fff" stroke-width="6"/><circle cx="128" cy="120" r="50" fill="#fff" opacity=".25"/>
      <path d="M128 76q6 38 40 44-34 6-40 44-6-38-40-44 34-6 40-44z" fill="#fff"/><path d="M86 204h84" stroke="#fff" stroke-width="12" stroke-linecap="round"/><circle cx="100" cy="90" r="8" fill="#fff" opacity=".7"/>`],
    capacete: ['🎧 Assistente', (c) => `<circle cx="128" cy="124" r="66" fill="#ffd6b5"/><path d="M62 112a66 66 0 0 1 132 0" stroke="#1f2433" stroke-width="16" fill="none"/>
      <rect x="48" y="104" width="26" height="46" rx="12" fill="#1f2433"/><rect x="182" y="104" width="26" height="46" rx="12" fill="#1f2433"/><path d="M196 150q0 40-44 44" stroke="#1f2433" stroke-width="7" fill="none"/><circle cx="148" cy="194" r="9" fill="${c}"/>
      ${eye(108, 124, 9)}${eye(148, 124, 9)}<path d="M112 152q16 12 32 0" stroke="#8a3f20" stroke-width="5" fill="none" stroke-linecap="round"/>${blush(96, 146)}${blush(160, 146)}`],
  };
  window.__zMascots = M;
})();
