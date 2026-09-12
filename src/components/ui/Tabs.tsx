"use client";

interface TabsProps<T extends string> {
  tabs: Array<{ id: T; label: string }>;
  active: T;
  onChange: (tab: T) => void;
  className?: string;
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  className = "",
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center gap-1 rounded-xl bg-white/5 p-1 border border-white/5 ${className}`}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
            active === tab.id
              ? "bg-[rgba(212,175,55,0.16)] text-gold-strong border border-gold/40"
              : "text-muted hover:text-foreground border border-transparent"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}