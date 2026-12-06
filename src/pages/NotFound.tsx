import { Link } from "react-router";

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <p className="mb-4 text-stone-600 dark:text-stone-400">That page doesn't exist.</p>
      <Link to="/" className="font-medium text-amber-700 hover:underline dark:text-amber-400">
        Back to the library
      </Link>
    </div>
  );
}
