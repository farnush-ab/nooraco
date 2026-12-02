"use client";

export function Toggle({
  checked,
  onChange,
  label,
  id,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className={`adm-toggle${checked ? " on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="adm-toggle-track" aria-hidden>
        <span className="adm-toggle-thumb" />
      </span>
      <span className="adm-toggle-label">{label}</span>
    </button>
  );
}
