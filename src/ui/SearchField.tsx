import { Icon } from "./Icon.tsx";

interface SearchFieldProps {
  label: string;
  value: string;
  onChange: (text: string) => void;
}

export function SearchField({ label, value, onChange }: SearchFieldProps) {
  return (
    <label className="flex min-w-0 flex-1 items-center gap-3 rounded-field bg-card px-[18px] py-3.5 text-muted outline-offset-2 outline-accent has-focus-visible:outline-2">
      <Icon name="find" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        autoCapitalize="none"
        enterKeyHint="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 flex-1 text-ink outline-none"
      />
    </label>
  );
}
