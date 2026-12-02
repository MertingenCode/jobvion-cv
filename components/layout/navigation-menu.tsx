"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowUpRight, ChevronDown, FilePlus2, FileScan, BriefcaseBusiness, Mail, BookOpen, Newspaper } from "lucide-react";

type Item = { href: string; label: string; description?: string; icon?: "new" | "import" | "tailor" | "letter" | "guide" | "blog" };
const icons = { new: FilePlus2, import: FileScan, tailor: BriefcaseBusiness, letter: Mail, guide: BookOpen, blog: Newspaper };

export function NavigationMenu({ label, items, footer }: { label: string; items: Item[]; footer?: Item }) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  return <details className="navigation-menu" ref={disclosure} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) event.currentTarget.open = false;
  }} onKeyDown={(event) => {
    if (event.key === "Escape") { event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus(); }
  }}>
    <summary>{label}<ChevronDown size={14} aria-hidden="true" /></summary>
    <div className="navigation-menu-panel">
      {items.map(({ href, label, description, icon }) => {
        const Icon = icon ? icons[icon] : ArrowUpRight;
        return <Link href={href} key={href} onClick={() => { if (disclosure.current) disclosure.current.open = false; }}>
          <span className="navigation-item-icon"><Icon size={20} strokeWidth={1.65} aria-hidden="true" /></span>
          <span><strong>{label}</strong>{description && <small>{description}</small>}</span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>;
      })}
      {footer && <Link className="navigation-menu-footer" href={footer.href} onClick={() => { if (disclosure.current) disclosure.current.open = false; }}>
        {footer.label}<ArrowUpRight size={16} aria-hidden="true" />
      </Link>}
    </div>
  </details>;
}
