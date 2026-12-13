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
}: {
  block: Extract<ContentBlock, { type: 'image' }>;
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
  return (
    <a href={src} target="_blank" rel="noreferrer" className="block my-1">
      <img
        src={src}
        alt="attachment"
        loading="lazy"
        className="max-h-80 max-w-full border border-muted"
      />
    </a>
  );
}
