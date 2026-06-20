import { Search } from "lucide-react";

type Props = {
  value: string;
  onChange: (value: string) => void;
};

export default function SearchBar({ value, onChange }: Props) {
  return (
    <label className="relative block w-full max-w-3xl min-w-[240px] flex-1">
      <Search className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-vault-muted" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="חיפוש לפי שם סרט או קבוצה"
        className="field h-14 rounded-full pr-12 text-right"
      />
    </label>
  );
}
