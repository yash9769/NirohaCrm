/** Decorative sun with rays (hero and sign-in panel). Purely visual, hidden from assistive tech. */
export function SunArt({ className, id }: { className?: string; id: string }) {
  const rays = Array.from({ length: 16 }, (_, i) => {
    const a = (i * 22.5 * Math.PI) / 180;
    const long = i % 2 === 0;
    const r1 = 80, r2 = long ? 112 : 100;
    return <line key={i} x1={120 + Math.cos(a) * r1} y1={120 + Math.sin(a) * r1} x2={120 + Math.cos(a) * r2} y2={120 + Math.sin(a) * r2} />;
  });
  return (
    <svg className={className} viewBox="0 0 240 240" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe08a" /><stop offset="1" stopColor="#ff8a1f" /></linearGradient>
      </defs>
      <g className="rays" stroke="#ffd36b" strokeWidth="5" strokeLinecap="round" opacity=".7">{rays}</g>
      <circle cx="120" cy="120" r="62" fill={`url(#${id})`} />
    </svg>
  );
}
