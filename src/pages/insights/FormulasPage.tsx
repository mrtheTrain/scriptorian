import { loadFormulas } from "../../lib/insights";
import { BookHeatmap } from "./DeityPage";

/** Set phrases and formulas, book by book. */
export default function FormulasPage() {
  return (
    <BookHeatmap
      load={loadFormulas}
      title="Signature phrases"
      columnLabel="phrase"
      cellLink={(book) => `/insights/phrases?book=${book.v}/${book.b}`}
      cellLinkLabel={(book) => `Favorite phrases of ${book.t}`}
      links={[
        { to: "/insights/deity", label: "Names for Deity" },
        { to: "/insights/fingerprints", label: "Book fingerprints" },
      ]}
      intro={
        <p>
          The set phrases that give each book its voice: “And it came to pass”, “Thus saith the Lord”, “Verily, verily”, “Woe unto”… per 10,000 words. Stronger color means more.
        </p>
      }
    />
  );
}
