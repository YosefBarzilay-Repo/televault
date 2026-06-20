import { Loader2, RefreshCw, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { clearVideos, getGroups, startScan, updateGroupSelection } from "../api/client";
import type { Group, ScanStatus } from "../types";

type Props = {
  open: boolean;
  onClose: () => void;
  onVideosChanged: () => void;
  status: ScanStatus;
  onStatusChange: (status: ScanStatus) => void;
  onLogout: () => Promise<void> | void;
  onSelectionChange: (groupIds: number[]) => void;
};

export default function GroupManager({ open, onClose, onVideosChanged, status, onStatusChange, onLogout, onSelectionChange }: Props) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    getGroups()
      .then((items) => {
        setGroups(items);
        setSelected(new Set(items.filter((group) => group.selected).map((group) => group.id)));
      })
      .catch((err) => setError(err.response?.data?.detail ?? "לא הצלחנו לטעון את הקבוצות"))
      .finally(() => setLoading(false));
  }, [open]);

  const selectedCount = selected.size;
  const sortedGroups = useMemo(() => [...groups].sort((a, b) => a.title.localeCompare(b.title)), [groups]);

  function kindLabel(kind: string) {
    if (kind === "channel") return "ערוץ";
    if (kind === "group") return "קבוצה";
    return kind;
  }

  function toggle(id: number) {
    const nextSelected = new Set(selected);
    if (nextSelected.has(id)) nextSelected.delete(id);
    else nextSelected.add(id);

    setSelected(nextSelected);
    void updateGroupSelection(Array.from(nextSelected)).then((items) => {
      setGroups(items);
      onSelectionChange(items.filter((group) => group.selected).map((group) => group.id));
    });
  }

  async function scanSelected() {
    setError(null);
    try {
      await updateGroupSelection(Array.from(selected));
      const next = await startScan(Array.from(selected));
      onStatusChange(next);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.detail ?? "הסריקה נכשלה");
    }
  }

  async function clearIndex() {
    await clearVideos();
    onVideosChanged();
  }

  return (
    <div className={`fixed inset-0 z-50 ${open ? "pointer-events-auto" : "pointer-events-none"}`}>
      <button aria-label="סגור הגדרות" onClick={onClose} className={`absolute inset-0 bg-black/55 transition ${open ? "opacity-100" : "opacity-0"}`} />
      <div className="relative grid h-full place-items-center p-3 sm:p-5">
        <aside
          className={`relative z-10 flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-[32px] border border-vault-border bg-vault-panel shadow-[0_28px_80px_rgba(30,20,10,0.22)] transition duration-300 ${
            open ? "scale-100 opacity-100" : "scale-95 opacity-0"
          }`}
        >
          <header className="flex items-center justify-between gap-4 border-b border-vault-border bg-white/70 px-5 py-4 sm:px-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-vault-coral">אזור הורים</p>
              <h2 className="text-2xl font-black text-vault-text">ניהול קבוצות</h2>
            </div>
            <button title="סגירה" onClick={onClose} className="icon-button">
              <X className="h-5 w-5" />
            </button>
          </header>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-vault-border bg-vault-cream/80 px-5 py-4 text-sm text-vault-muted sm:px-6">
            <span>{selectedCount} קבוצות נבחרו</span>
            {status.running ? (
              <span className="inline-flex items-center gap-2 font-semibold text-vault-coral">
                <Loader2 className="h-4 w-4 animate-spin" />
                {status.current_group ? `סורקים את ${status.current_group}` : "סורקים"}
                {status.scanned_messages ? ` - ${status.scanned_messages} הודעות` : ""}
              </span>
            ) : (
              <span>{groups.length} קבוצות שמורות</span>
            )}
          </div>

          {error && <div className="mx-5 mt-4 rounded-2xl border border-red-300 bg-red-50 p-3 text-sm text-red-700 sm:mx-6">{error}</div>}

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 8 }, (_, index) => (
                  <div key={index} className="skeleton h-14 rounded-2xl" />
                ))}
              </div>
            ) : sortedGroups.length ? (
              <div className="space-y-3">
                {sortedGroups.map((group) => (
                  <label
                    key={group.id}
                    className="flex cursor-pointer items-center gap-3 rounded-[24px] border border-vault-border bg-white/75 p-4 text-base text-vault-text transition hover:-translate-y-0.5 hover:border-vault-coral/50 hover:shadow-sm"
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(group.id)}
                      onChange={() => toggle(group.id)}
                      className="h-5 w-5 accent-vault-coral"
                    />
                    <span className="min-w-0 flex-1 truncate font-semibold">{group.title}</span>
                    <span className="rounded-full bg-vault-amber/35 px-3 py-1 text-xs font-bold text-vault-text">{kindLabel(group.kind)}</span>
                  </label>
                ))}
              </div>
            ) : (
              <div className="rounded-[24px] border border-vault-border bg-white/75 p-5 text-sm leading-6 text-vault-muted">
                עדיין אין קבוצות שמורות. שמרו את פרטי ההורה במסך הכניסה ואז חזרו לכאן.
              </div>
            )}
          </div>

          <footer className="space-y-3 border-t border-vault-border bg-white/70 p-5 sm:p-6">
            {status.running && (
              <div className="rounded-[24px] bg-vault-teal/12 px-4 py-3 text-sm text-vault-text">
                נוספו עד עכשיו {status.videos_found} סרטים
              </div>
            )}
            <button onClick={onLogout} className="secondary-button w-full">
              <X className="h-4 w-4" />
              התנתקות
            </button>
            <button onClick={scanSelected} disabled={!selectedCount || status.running} className="primary-button w-full">
              {status.running ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              סריקת קבוצות נבחרות
            </button>
            <button onClick={clearIndex} className="secondary-button w-full">
              <Trash2 className="h-4 w-4" />
              ניקוי ספריית הסרטים
            </button>
          </footer>
        </aside>
      </div>
    </div>
  );
}
