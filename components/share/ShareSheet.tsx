"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { shareText, type ShareMessage } from "@/lib/site";
import { FacebookIcon, InstagramIcon, LinkIcon, MessagesIcon, RedditIcon, ShareIcon, WhatsAppIcon, XIcon } from "./icons";
import { downloadBlob, type ShareImage } from "./useShareImage";

/*
 * Sharing from a web page: apps with a "compose" link (X, WhatsApp, Messages, Reddit,
 * Facebook) open with the message and link filled in, but no web link can attach an image,
 * so the image goes to the clipboard to paste (or is saved, where copying isn't allowed).
 * Instagram Stories has no web link at all: on phones the system share menu hands it the
 * image, on computers the image is saved for posting from the phone.
 */

const enc = encodeURIComponent;

interface Target {
  id: string;
  name: string;
  icon: ReactNode;
  bg: string;
  /** What the image is pasted into, for the hint. */
  post: string;
  href: (m: ShareMessage) => string;
}

const TARGETS: Target[] = [
  { id: "x", name: "X", icon: <XIcon />, bg: "#000", post: "post", href: (m) => `https://x.com/intent/tweet?text=${enc(shareText(m))}` },
  { id: "whatsapp", name: "WhatsApp", icon: <WhatsAppIcon />, bg: "#25D366", post: "message", href: (m) => `https://wa.me/?text=${enc(shareText(m))}` },
  { id: "sms", name: "Messages", icon: <MessagesIcon />, bg: "#34C759", post: "message", href: (m) => `sms:?&body=${enc(shareText(m))}` },
  { id: "reddit", name: "Reddit", icon: <RedditIcon />, bg: "#FF4500", post: "post", href: (m) => `https://www.reddit.com/submit?url=${enc(m.url)}&title=${enc(m.text)}` },
  { id: "facebook", name: "Facebook", icon: <FacebookIcon />, bg: "#1877F2", post: "post", href: (m) => `https://www.facebook.com/sharer/sharer.php?u=${enc(m.url)}` },
];

const INSTAGRAM_BG = "radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285aeb 90%)";

function canShareFiles() {
  try {
    return typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([""], "x.png", { type: "image/png" })] });
  } catch {
    return false;
  }
}

const isTouch = () => window.matchMedia("(pointer: coarse)").matches;

async function copyImage(blob: Blob) {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) return false;
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return true;
  } catch {
    return false;
  }
}

type Status = { text: string; link?: { href: string; label: string } } | null;

export function ShareSheet({ image, message, onClose }: { image: ShareImage; message: ShareMessage; onClose: () => void }) {
  const { getBlob, fileName } = image;
  const [blob, setBlob] = useState<Blob | null>(null);
  const [thumb, setThumb] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [nativeFiles] = useState(canShareFiles);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Render the image as soon as the panel opens, so the share buttons have it ready:
  // phones only open their share menu shortly after a tap.
  useEffect(() => {
    closeRef.current?.focus();
    let live = true;
    let url: string | null = null;
    getBlob().then(
      (b) => {
        if (!live) return;
        url = URL.createObjectURL(b);
        setBlob(b);
        setThumb(url);
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [getBlob]);

  const imageNow = async () => blob ?? (await getBlob());
  const text = shareText(message);

  const nativeShare = async (withText: boolean, hint: string) => {
    try {
      const file = new File([await imageNow()], fileName, { type: "image/png" });
      setStatus(hint ? { text: hint } : null);
      await navigator.share(withText ? { files: [file], text } : { files: [file] });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "AbortError") setStatus(null);
      else if (name === "NotAllowedError") setStatus({ text: "Tap again to open the share menu." });
      else {
        downloadBlob(await imageNow(), fileName);
        setStatus({ text: "Couldn't open the share menu, so the image was saved instead." });
      }
    }
  };

  const instagram = async () => {
    if (nativeFiles && isTouch()) return nativeShare(false, "Pick Instagram, then Stories.");
    downloadBlob(await imageNow(), fileName);
    setStatus({ text: "Image saved. Instagram only posts Stories from its app: send the image to your phone, then add it to your Story." });
  };

  const openTarget = async (t: Target) => {
    const href = t.href(message);
    const b = await imageNow().catch(() => null);
    // Copy before opening: the clipboard only accepts writes while this page has focus.
    const copied = b ? await copyImage(b) : false;
    if (b && !copied) downloadBlob(b, fileName);
    const note = !b ? "" : copied ? `Image copied: paste it into your ${t.post}.` : `Image saved: attach it to your ${t.post}.`;
    if (href.startsWith("sms:")) {
      window.location.assign(href);
      setStatus(note ? { text: note } : null);
      return;
    }
    const w = window.open(href, "_blank");
    if (w) {
      w.opener = null;
      setStatus(note ? { text: note } : null);
    } else {
      setStatus({ text: note, link: { href, label: `Open ${t.name} ↗` } });
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus({ text: "Message and link copied." });
    } catch {
      setStatus({ text: "Couldn't copy. Select the message above to copy it." });
    }
  };

  const waiting = !blob && !error;

  return createPortal(
    <div
      data-no-nav
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm md:items-center md:p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      // Keep keys (Escape, arrows, space) from reaching the story behind the panel.
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") onClose(); }}
    >
      <div role="dialog" aria-modal aria-labelledby="share-title"
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-white/15 bg-[#14111f] p-5 text-white shadow-2xl md:rounded-3xl">
        <div className="flex items-start justify-between gap-4">
          <h2 id="share-title" className="text-xl font-black">Share your Wrapped</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="rounded-full px-2 text-white/60 hover:text-white">✕</button>
        </div>

        <div className="mt-4 flex gap-4">
          <div className="aspect-[9/16] w-20 shrink-0 overflow-hidden rounded-lg bg-white/10">
            {thumb ? (
              // A blob: URL of the rendered image, so next/image can't serve it.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={thumb} alt="Your share image" className="h-full w-full object-cover" />
            ) : (
              <p className="p-2 text-[10px] text-white/60">{error ?? "Preparing image…"}</p>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/50">Message</p>
            <p className="mt-1 select-text break-words text-sm text-white/90">{text}</p>
            <p className="mt-2 text-xs text-white/50">
              The image goes along too: through your phone’s share menu where possible, otherwise copied for you to paste.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-4 gap-y-4">
          <Tile name="Instagram" bg={INSTAGRAM_BG} icon={<InstagramIcon />} onClick={instagram} disabled={waiting} />
          {TARGETS.map((t) => (
            <Tile key={t.id} name={t.name} bg={t.bg} icon={t.icon} onClick={() => openTarget(t)} disabled={waiting} />
          ))}
          <Tile name="Copy link" bg="rgba(255,255,255,0.14)" icon={<LinkIcon />} onClick={copyLink} />
          {nativeFiles && <Tile name="More" bg="rgba(255,255,255,0.14)" icon={<ShareIcon />} onClick={() => nativeShare(true, "")} disabled={waiting} />}
        </div>

        <p aria-live="polite" className="mt-4 min-h-5 text-center text-sm text-white/80">
          {status?.text}{" "}
          {status?.link && (
            <a href={status.link.href} target="_blank" rel="noreferrer" className="font-semibold underline">{status.link.label}</a>
          )}
        </p>
      </div>
    </div>,
    document.body,
  );
}

function Tile({ name, bg, icon, onClick, disabled }: { name: string; bg: string; icon: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="group flex flex-col items-center gap-1.5 disabled:opacity-40">
      <span className="flex h-12 w-12 items-center justify-center rounded-full ring-1 ring-white/15 transition group-hover:scale-105" style={{ background: bg }}>
        {icon}
      </span>
      <span className="text-[11px] font-semibold text-white/80">{name}</span>
    </button>
  );
}

/** Download / Share / Start over, under a share image. */
export function ShareActions({ image, message, onRestart }: { image: ShareImage; message: ShareMessage; onRestart: () => void }) {
  const [open, setOpen] = useState(false);
  const shareRef = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    shareRef.current?.focus();
  };
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={image.save} disabled={image.busy}
          className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black hover:bg-white/90 disabled:opacity-60">
          {image.busy ? "Saving…" : "Download"}
        </button>
        <button ref={shareRef} type="button" onClick={() => setOpen(true)}
          className="flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black hover:bg-white/90">
          <span className="invert"><ShareIcon size={16} /></span>
          Share
        </button>
      </div>
      <button type="button" onClick={onRestart}
        className="rounded-full border border-white/40 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/10">
        Start over
      </button>
      {open && <ShareSheet image={image} message={message} onClose={close} />}
    </div>
  );
}
