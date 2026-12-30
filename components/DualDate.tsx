import { formatDate, formatHijri } from "@/lib/dates";

// A Gregorian date, in both languages (CSS shows the page's language). The Hijri date follows it only
// for people who turned it on in Settings (lib/hijri.ts), or always with `hijri`.
export function DualDate({ iso, hijri }: { iso: string; hijri?: boolean }) {
  const extra = hijri ? undefined : "hj";
  return (
    <>
      <span lang="ar">{formatDate(iso, "ar")}<span className={extra}> · {formatHijri(iso, "ar")}</span></span>
      <span lang="en">{formatDate(iso, "en")}<span className={extra}> · {formatHijri(iso, "en")}</span></span>
    </>
  );
}
