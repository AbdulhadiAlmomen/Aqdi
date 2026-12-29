"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { DualDate } from "@/components/DualDate";
import { isValidIsoDate } from "@/lib/dates";
import { messages, T, type MessageKey } from "@/lib/i18n";
import type { Option } from "@/lib/office/labels";
import { useLang } from "@/lib/use-lang";

export type ActionState = { ok?: MessageKey; error?: MessageKey; token?: string };
type Action = (prev: ActionState, form: FormData) => Promise<ActionState>;

// Phone photos are often over the 4 MB upload limit. Shrinking them here also drops the location
// a phone writes into a photo. Anything the browser can't draw is sent as it is.
async function shrink(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.82));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

type Props = {
  action: Action;
  submit: MessageKey;
  children?: ReactNode;
  hidden?: Record<string, string>;
  // Empties the form after it worked (for "add" forms; edit forms keep what's in them).
  reset?: boolean;
  confirm?: boolean;
  quiet?: boolean;
  small?: boolean;
  className?: string;
  // Shows the success message; off when the page itself visibly changes.
  showOk?: boolean;
};

// One form, one server action, with its error or success message. Submitted by hand rather than
// through the action prop: React empties a form after an action, which loses typed text on an error.
export function ActionForm({ action, submit, children, hidden, reset, confirm, quiet, small, className, showOk = true }: Props) {
  const [state, dispatch, pending] = useActionState(action, {});
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const lang = useLang();

  useEffect(() => {
    if (state.ok && reset) form.current?.reset();
  }, [state, reset]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || busy) return;
    if (confirm && !window.confirm(messages[lang]["common.sure"])) return;
    const data = new FormData(e.currentTarget);
    setBusy(true);
    for (const [name, value] of [...data.entries()]) if (value instanceof File && value.size) data.set(name, await shrink(value));
    setBusy(false);
    startTransition(() => dispatch(data));
  }

  const waiting = pending || busy;
  return (
    <form ref={form} onSubmit={onSubmit} noValidate className={className ?? (children ? "op-form" : "op-inline")}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className="op-submit">
        <button type="submit" className={`btn ${quiet ? (confirm ? "btn-remove" : "btn-quiet") : "btn-primary"}${small ? " btn-sm" : ""}`} disabled={waiting}>
          <T k={waiting ? "common.wait" : submit} />
        </button>
        {state.error && !waiting && (
          <span className="op-error" role="alert">
            <T k={state.error} />
          </span>
        )}
        {state.ok && showOk && !waiting && (
          <span className="op-ok" role="status">
            <T k={state.ok} />
          </span>
        )}
      </div>
    </form>
  );
}

export function Select({ name, options, defaultValue, empty }: { name: string; options: Option[]; defaultValue?: string | null; empty?: Omit<Option, "value"> }) {
  const lang = useLang();
  return (
    <select name={name} defaultValue={defaultValue ?? ""}>
      {empty && <option value="">{empty[lang]}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o[lang]}
        </option>
      ))}
    </select>
  );
}

// A date picker with the chosen day in both calendars under it.
export function DateInput({ name, defaultValue = "" }: { name: string; defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue);
  return (
    <>
      <input type="date" name={name} defaultValue={defaultValue} onChange={(e) => setValue(e.target.value)} />
      {isValidIsoDate(value) && (
        <small className="rv-dual">
          <DualDate iso={value} />
        </small>
      )}
    </>
  );
}

// Copy a private link, or open WhatsApp with a ready message. Nothing is sent by Aqdi itself.
export function LinkBox({ path, mobile, text }: { path: string; mobile?: string | null; text?: Omit<Option, "value"> }) {
  const [copied, setCopied] = useState(false);
  const lang = useLang();
  const url = () => window.location.origin + path;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
    } catch {
      window.prompt("", url());
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  function whatsapp() {
    const to = mobile ? mobile.replace(/^0/, "966") : "";
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(text![lang].replace("{link}", url()))}`, "_blank", "noopener");
  }
  return (
    <div className="link-box">
      <button type="button" className="btn btn-primary btn-sm" onClick={copy}>
        <T k={copied ? "common.copied" : "common.copy"} />
      </button>
      {text && (
        <button type="button" className="btn btn-quiet btn-sm" onClick={whatsapp}>
          <T k="common.whatsapp" />
        </button>
      )}
    </div>
  );
}

// "Create an invite link": the link comes back once, in the answer.
export function InviteForm({ action, text, children }: { action: Action; text: Omit<Option, "value">; children: ReactNode }) {
  const [state, dispatch, pending] = useActionState(action, {});
  return (
    <>
      <form
        className="op-form"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          startTransition(() => dispatch(data));
        }}
      >
        {children}
        <div className="op-submit">
          <button type="submit" className="btn btn-primary" disabled={pending}>
            <T k={pending ? "common.wait" : "team.makeLink"} />
          </button>
          {state.error && <span className="op-error" role="alert"><T k={state.error} /></span>}
        </div>
      </form>
      {state.token && (
        <div className="notice notice-ok invite-made">
          <p><T k="team.linkOnce" /></p>
          <LinkBox path={`/join/${state.token}`} text={text} />
        </div>
      )}
    </>
  );
}

// Marks a conversation read once it's on screen, and keeps the newest message in view.
export function ChatEnd({ read }: { read?: () => Promise<void> }) {
  const ref = useRef<HTMLSpanElement>(null);
  const done = useRef(false);
  useEffect(() => {
    const box = ref.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
    if (read && !done.current) {
      done.current = true;
      void read();
    }
  });
  return <span ref={ref} />;
}
