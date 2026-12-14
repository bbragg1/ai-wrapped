/* Simplified white glyphs for the share tiles; each tile's circle carries the brand color. */

const svg = { width: 22, height: 22, viewBox: "0 0 24 24", "aria-hidden": true } as const;
const stroke = { fill: "none", stroke: "#fff", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const InstagramIcon = () => (
  <svg {...svg}>
    <rect x="4" y="4" width="16" height="16" rx="5" {...stroke} />
    <circle cx="12" cy="12" r="3.8" {...stroke} />
    <circle cx="16.9" cy="7.1" r="1.1" fill="#fff" />
  </svg>
);

export const XIcon = () => (
  <svg {...svg} viewBox="-4 -4 32 32">
    <path fill="#fff" d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
  </svg>
);

export const WhatsAppIcon = () => (
  <svg {...svg}>
    <path {...stroke} strokeWidth={1.8} d="M12 3.5a8.5 8.5 0 0 0-7.3 12.85L3.5 20.5l4.27-1.13A8.5 8.5 0 1 0 12 3.5Z" />
    <path fill="#fff" d="M9.1 7.9c.2-.4.5-.4.8-.4h.5c.2 0 .4 0 .6.4l.7 1.6c.1.2.1.5-.1.7l-.5.6c-.1.2-.1.4 0 .6.4.7 1 1.4 1.7 1.9.4.3.8.5 1.2.7.2.1.4 0 .6-.1l.6-.7c.2-.2.4-.2.6-.1l1.6.8c.2.1.4.2.4.4 0 .6-.2 1.2-.6 1.6-.5.5-1.2.7-1.9.6-1.2-.2-2.3-.8-3.3-1.6-1-.9-1.8-1.9-2.4-3.1-.3-.7-.4-1.4-.1-2.1Z" />
  </svg>
);

export const MessagesIcon = () => (
  <svg {...svg}>
    <path fill="#fff" d="M12 4.5c-4.7 0-8.5 3.1-8.5 7 0 2.2 1.2 4.2 3.1 5.5-.1 1.1-.6 2.2-1.5 3 1.7 0 3.2-.6 4.3-1.6.8.2 1.7.3 2.6.3 4.7 0 8.5-3.1 8.5-7s-3.8-7.2-8.5-7.2Z" />
  </svg>
);

export const RedditIcon = () => (
  <svg {...svg}>
    <line x1="12" y1="9" x2="13.2" y2="4.8" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" />
    <line x1="13.2" y1="4.8" x2="16" y2="5.4" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" />
    <circle cx="16.4" cy="5.5" r="1.4" fill="#fff" />
    <circle cx="5.6" cy="11.4" r="1.7" fill="#fff" />
    <circle cx="18.4" cy="11.4" r="1.7" fill="#fff" />
    <ellipse cx="12" cy="14.2" rx="7" ry="5" fill="#fff" />
    <circle cx="9.3" cy="13.5" r="1.15" fill="#FF4500" />
    <circle cx="14.7" cy="13.5" r="1.15" fill="#FF4500" />
    <path d="M9.4 16.2c1.6 1.1 3.6 1.1 5.2 0" fill="none" stroke="#FF4500" strokeWidth="1.1" strokeLinecap="round" />
  </svg>
);

export const FacebookIcon = () => (
  <svg {...svg}>
    <path fill="#fff" d="M13.4 21v-7.3h2.4l.4-2.9h-2.8V9c0-.8.3-1.4 1.5-1.4h1.4V5c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.1H8v2.9h2.4V21h3Z" />
  </svg>
);

export const LinkIcon = () => (
  <svg {...svg}>
    <path {...stroke} d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path {...stroke} d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
);

export const ShareIcon = ({ size = 22 }: { size?: number }) => (
  <svg {...svg} width={size} height={size}>
    <path {...stroke} d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
    <path {...stroke} d="M16 6l-4-4-4 4M12 2v13" />
  </svg>
);
