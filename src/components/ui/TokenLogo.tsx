export function TokenLogo({
  size = 40,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-center rounded-full border border-gold/45 shrink-0 bg-[radial-gradient(circle_at_32%_28%,rgba(212,175,55,0.4),rgba(6,6,7,0.92))] shadow-[0_0_20px_rgba(212,175,55,0.28)] ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label="MuloCoin logo"
    >
      <span
        className="gold-gradient-text font-black select-none"
        style={{ fontSize: size * 0.52, lineHeight: 1 }}
      >
        M
      </span>
    </div>
  );
}