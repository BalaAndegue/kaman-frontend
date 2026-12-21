// Logo Kaman : un cadenas dans un carreau d'étoffe ndop (indigo et blanc, une touche d'or).
export function Logo({ taille = 40 }: { taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 48 48" role="img" aria-label="Kaman">
      <rect width="48" height="48" rx="12" fill="#1c2a78" />
      <path d="M0 12 12 0h8L0 20zM48 36 36 48h-8l20-20z" fill="#3345a8" />
      <path d="M17 21v-4.5a7 7 0 0 1 14 0V21" fill="none" stroke="#f4f5fb" strokeWidth="3.4" strokeLinecap="round" />
      <rect x="12.5" y="20.5" width="23" height="17" rx="4" fill="#f4f5fb" />
      <path d="M24 25.2 27.6 29 24 32.8 20.4 29z" fill="#1c2a78" />
      <circle cx="24" cy="29" r="1.2" fill="#f2b233" />
    </svg>
  );
}

export function Marque({ taille = 40 }: { taille?: number }) {
  return (
    <span className="flex items-center gap-2.5 select-none">
      <Logo taille={taille} />
      <span className="font-sans text-[22px] leading-none tracking-tight text-encre-2">Kaman</span>
    </span>
  );
}
