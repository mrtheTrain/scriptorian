import type { NameKind } from "../lib/insights";

/** The shape-and-color mark for a person (circle), place (square) or people (diamond). */
export default function NameSwatch({ kind }: { kind: NameKind }) {
  const color = `var(--kind-${kind})`;
  return (
    <svg width="12" height="12" aria-hidden className="shrink-0">
      {kind === "person" ? <circle cx="6" cy="6" r="5" fill={color} /> : kind === "place" ? <rect x="1.5" y="1.5" width="9" height="9" rx="1.5" fill={color} /> : <rect x="2.5" y="2.5" width="7" height="7" rx="1" fill={color} transform="rotate(45 6 6)" />}
    </svg>
  );
}
