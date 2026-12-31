"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";

function SearchForm({ value, resetKey }: { value: string; resetKey: string }) {
  return (
    <form className="search-form" action="/search" method="get" role="search">
      <input
        key={resetKey}
        type="search"
        name="q"
        defaultValue={value}
        placeholder="Search pages…"
        aria-label="Search pages"
        maxLength={200}
      />
      <button type="submit" className="search-submit">
        Search
      </button>
    </form>
  );
}

function SearchBarInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const value = pathname === "/search" ? searchParams.get("q") ?? "" : "";
  return <SearchForm value={value} resetKey={`${pathname}:${value}`} />;
}

export default function SearchBar() {
  return (
    <Suspense fallback={<SearchForm value="" resetKey="fallback" />}>
      <SearchBarInner />
    </Suspense>
  );
}
