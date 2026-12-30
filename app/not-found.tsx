import Link from "next/link";

export default function NotFound() {
  return (
    <section className="panel narrow">
      <h1>Page not found</h1>
      <p>The page you are looking for does not exist or is not published.</p>
      <p>
        <Link href="/" className="btn primary">
          Back to pages
        </Link>
      </p>
    </section>
  );
}
