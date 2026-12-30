"use client";

import { useSyncExternalStore } from "react";
import { setHijri } from "@/lib/hijri";
import { T } from "@/lib/i18n";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-hijri"] });
  return () => observer.disconnect();
}

// Takes effect at once on every date, no save button.
export function HijriSwitch() {
  const on = useSyncExternalStore(subscribe, () => document.documentElement.hasAttribute("data-hijri"), () => false);
  return (
    <label className="check">
      <input type="checkbox" checked={on} onChange={(e) => setHijri(e.target.checked)} />
      <T k="set.hijri" />
    </label>
  );
}
