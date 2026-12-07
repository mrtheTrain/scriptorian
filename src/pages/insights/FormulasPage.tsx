import { loadFormulas } from "../../lib/insights";
import { BookHeatmap } from "./DeityPage";

/** Set phrases and formulas, book by book. */
export default function FormulasPage() {
  return (
    <BookHeatmap
      load={loadFormulas}
      title="Signature phrases"
      columnLabel="phrase"
      intro={
        <p>
          The set phrases that give each book its voice: “And it came to pass”, “Thus saith the Lord”, “Verily, verily”, “Woe unto”… per 10,000 words. Stronger color means more.
        </p>
      }
    />
  );
}
