import { useEffect, useMemo, useState } from "react";

export interface Route {
  view: string;
  id: string | null;
  query: URLSearchParams;
}

function read(): string {
  return window.location.hash.replace(/^#\/?/, "");
}

export function useRoute(): Route {
  const [hash, setHash] = useState(read);
  useEffect(() => {
    const onChange = () => setHash(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return useMemo(() => {
    const [path, search] = hash.split("?");
    const [view, id] = path.split("/");
    return { view: view || "overview", id: id ?? null, query: new URLSearchParams(search) };
  }, [hash]);
}

export function href(path: string, query?: Record<string, string>): string {
  const search = query ? `?${new URLSearchParams(query)}` : "";
  return `#/${path}${search}`;
}
