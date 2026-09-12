export function EmptyState({
  title,
  message,
}: {
  title: string;
  message?: string;
}) {
  return (
    <div className="py-6 text-center">
      <p className="text-sm font-bold uppercase tracking-widest muted-text">
        {title}
      </p>
      {message && (
        <p className="text-xs muted-text mt-2 px-6 leading-relaxed max-w-sm mx-auto">
          {message}
        </p>
      )}
    </div>
  );
}