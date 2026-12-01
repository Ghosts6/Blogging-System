import { Link } from "react-router";
import { useDocumentTitle } from "../lib/hooks";

export default function NotFound() {
  useDocumentTitle("Page not found");
  return (
    <div className="page page--narrow notfound">
      <p className="notfound__code">404</p>
      <h1 className="page-title">Page not found</h1>
      <p className="page-desc">The link may be broken, or the story may have been removed.</p>
      <Link to="/" className="btn btn--primary">
        Go home
      </Link>
    </div>
  );
}
