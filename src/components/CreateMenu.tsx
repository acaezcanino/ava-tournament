"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

/** The Create button in the header, with one entry per tournament system. */
export function CreateMenu() {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div className="createMenu" ref={container}>
      <button
        type="button"
        className="navCreate"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((value) => !value)}
      >
        Create <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="createMenuList">
          <Link href="/create/swiss" onClick={() => setOpen(false)}>
            Swiss system
          </Link>
          <Link href="/create/round-robin" onClick={() => setOpen(false)}>
            Round robin
          </Link>
        </div>
      )}
    </div>
  );
}
