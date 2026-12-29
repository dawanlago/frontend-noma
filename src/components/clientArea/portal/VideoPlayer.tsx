import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { formatTimecode, videoSource } from "@/lib/clientArea";

export interface PlayerHandle {
  /** Momento atual (só em arquivo de vídeo; embeds externos devolvem null). */
  currentTime: () => number | null;
  seek: (seconds: number) => void;
  canReadTime: boolean;
}

interface Props {
  url: string;
  /** Marcadores na linha do tempo (comentários). */
  markers?: { id: string; seconds: number; text: string }[];
}

/** Player do vídeo: arquivo direto (com linha do tempo), embed do YouTube/Vimeo/Drive/Loom ou link. */
const VideoPlayer = forwardRef<PlayerHandle, Props>(function VideoPlayer({ url, markers = [] }, ref) {
  const source = videoSource(url);
  const video = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);

  useImperativeHandle(
    ref,
    () => ({
      canReadTime: source.kind === "file",
      currentTime: () => (video.current ? video.current.currentTime : null),
      seek: (seconds) => {
        if (!video.current) return;
        video.current.currentTime = seconds;
        void video.current.play().catch(() => undefined);
      },
    }),
    [source.kind],
  );

  if (source.kind === "link" || failed) {
    return (
      <div className="card-muted flex flex-wrap items-center justify-between gap-3 px-4 py-4">
        <p className="text-sm text-charcoal/70">{failed ? "Este navegador não conseguiu tocar o arquivo." : "O vídeo abre em outra página."}</p>
        <a href={url} target="_blank" rel="noopener noreferrer" className="btn-primary">
          Abrir vídeo
        </a>
      </div>
    );
  }

  return (
    <div>
      <div className="overflow-hidden rounded-2xl bg-charcoal/[0.06]">
        {source.kind === "file" ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video
            ref={video}
            src={source.src}
            controls
            playsInline
            preload="metadata"
            className="aspect-video max-h-[70vh] w-full bg-black object-contain"
            onError={() => setFailed(true)}
            onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
            onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
          />
        ) : (
          <iframe
            src={source.src}
            title="Vídeo"
            className="aspect-video w-full"
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        )}
      </div>
      {source.kind === "file" && duration > 0 && markers.length ? (
        <div className="relative mt-3 h-6" aria-label="Linha do tempo">
          <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-charcoal/[0.1]" />
          <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-tan/50" style={{ width: `${Math.min(100, (time / duration) * 100)}%` }} />
          {markers.map((marker) => (
            <button
              key={marker.id}
              type="button"
              title={`${formatTimecode(marker.seconds)} — ${marker.text}`}
              onClick={() => {
                if (video.current) video.current.currentTime = marker.seconds;
              }}
              className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-tan"
              style={{ left: `${Math.min(100, (marker.seconds / duration) * 100)}%` }}
            />
          ))}
        </div>
      ) : source.kind === "embed" ? (
        <p className="mt-2 text-xs text-charcoal/50">
          Vídeo no {source.provider}.{" "}
          <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-tan">
            Abrir em outra aba
          </a>
        </p>
      ) : null}
    </div>
  );
});

export default VideoPlayer;
