export default function SkeletonGrid() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
      {Array.from({ length: 10 }, (_, index) => (
        <div key={index} className="overflow-hidden rounded-[18px] border border-vault-border bg-vault-panel">
          <div className="skeleton aspect-video" />
          <div className="space-y-2 p-3">
            <div className="skeleton h-4 w-4/5 rounded" />
            <div className="skeleton h-3.5 w-2/3 rounded" />
            <div className="skeleton h-3.5 w-1/2 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}
