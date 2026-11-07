"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Tournament" },
  { href: "/admin", label: "Organize" },
  { href: "/practice", label: "Practice" },
  { href: "/start", label: "Get started" },
];
/** Keep the destination visible as the product gains more event views. */
export function SiteNavigation() {
  const pathname = usePathname();
  return (
    <>
      {links.map((link) => {
        const active =
          link.href === "/"
            ? pathname === "/" || pathname?.startsWith("/t/")
            : pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={active ? "navActive" : undefined}
          >
            {link.label}
          </Link>
        );
      })}
    </>
  );
}
