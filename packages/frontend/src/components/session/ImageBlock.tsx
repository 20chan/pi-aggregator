import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ContentBlock } from '#/lib/dtos';
import { useArtifactUrl } from './SessionBaseContext';

export function blocksOf(content: string | ContentBlock[] | undefined) {
  if (content === undefined) {
    return [];
  }
  return typeof content === 'string'
    ? [{ type: 'text', text: content } as ContentBlock]
    : content;
}

export function ImageBlock({
  block,
  alt = 'attached to the message',
}: {
  block: Extract<ContentBlock, { type: 'image' }>;
  alt?: string;
}) {
  const artifactUrl = useArtifactUrl();
  const src = block.artifactId
    ? artifactUrl(block.artifactId)
    : block.data
      ? `data:${block.mimeType};base64,${block.data}`
      : null;
  if (!src) {
    return <div className="text-muted text-sm">[image]</div>;
  }
  return <ImageViewer src={src} alt={alt} />;
}

/** Thumbnail that opens full screen in place: a new tab in the installed app has no way back. */
function ImageViewer({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="block my-1 cursor-zoom-in"
        onClick={() => setOpen(true)}
      >
        <img
          src={src}
          alt={alt}
          loading="lazy"
          className="max-h-80 max-w-full border border-muted"
        />
      </button>
      {open && (
        <ImagePreview src={src} alt={alt} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

/** Full-screen image over the app; Esc, ✕ or a click closes it. */
export function ImagePreview({
  src,
  alt,
  onClose,
}: {
  src: string;
  alt: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      className="fixed inset-0 z-200 bg-black/90 flex flex-col p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex flex-row justify-end gap-3 text-white text-sm shrink-0">
        <a href={src} target="_blank" rel="noreferrer" className="underline">
          open original
        </a>
        <button
          type="button"
          aria-label="close"
          className="cursor-pointer"
          onClick={onClose}
        >
          <X size={22} />
        </button>
      </div>
      <button
        type="button"
        aria-label="close"
        className="flex-1 min-h-0 flex items-center justify-center cursor-zoom-out"
        onClick={onClose}
      >
        <img
          src={src}
          alt={alt}
          className="max-h-full max-w-full object-contain"
        />
      </button>
    </div>,
    document.body,
  );
}
