import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { formatTimecode, videoSource } from "@/lib/clientArea";

export interface PlayerHandle {
  /** Momento atual (arquivo, YouTube e Vimeo; Drive e Loom não informam e devolvem null). */
  currentTime: () => number | null;
  seek: (seconds: number) => void;
}

interface Props {
  url: string;
  /** Marcadores na linha do tempo (comentários). */
  markers?: { id: string; seconds: number; text: string }[];
  /** Momento do vídeo a cada mudança. Só é chamado quando o player informa o tempo. */
  onTime?: (seconds: number) => void;
}

/** Mensagens dos players: { event, info } no YouTube e { event, data } no Vimeo. */
interface PlayerTime {
  currentTime?: number;
  seconds?: number;
  duration?: number;
}
interface PlayerMessage {
  event?: string;
  info?: PlayerTime | null;
  data?: PlayerTime | null;
}

const parse = (data: unknown): PlayerMessage | null => {
  if (data && typeof data === "object") return data as PlayerMessage;
  try {
    const value = JSON.parse(String(data));
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
};

/** Player do vídeo: arquivo direto (com linha do tempo), embed do YouTube/Vimeo/Drive/Loom ou link. */
const VideoPlayer = forwardRef<PlayerHandle, Props>(function VideoPlayer({ url, markers = [], onTime }, ref) {
  const source = videoSource(url);
  const video = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);

  const frame = useRef<HTMLIFrameElement>(null);
  const provider = source.kind === "embed" ? source.provider : "";
  const timed = provider === "YouTube" || provider === "Vimeo";
  const embedTime = useRef<number | null>(null);
  const timeCallback = useRef(onTime);
  timeCallback.current = onTime;

  /** Mensagem para o player do YouTube/Vimeo dentro do iframe. */
  const post = (message: Record<string, unknown>) => {
    if (source.kind === "embed") frame.current?.contentWindow?.postMessage(JSON.stringify(message), new URL(source.src).origin);
  };
  const hello = () => {
    if (provider === "YouTube") post({ event: "listening", id: 1, channel: "widget" });
    if (provider === "Vimeo") ["timeupdate", "seeked", "loaded"].forEach((value) => post({ method: "addEventListener", value }));
  };

  // YouTube e Vimeo contam por mensagem em que momento o vídeo está.
  useEffect(() => {
    embedTime.current = null;
    setDuration(0);
    setTime(0);
    if (!timed) return;
    const onMessage = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const data = parse(event.data);
      if (!data) return;
      if (data.event === "ready" || data.event === "onReady") hello();
      const info = provider === "YouTube" ? data.info : data.data;
      const seconds = provider === "YouTube" ? info?.currentTime : info?.seconds;
      if (typeof info?.duration === "number" && info.duration > 0) setDuration(info.duration);
      if (typeof seconds === "number") {
        embedTime.current = seconds;
        setTime(seconds);
        timeCallback.current?.(seconds);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [url, timed, provider]); // eslint-disable-line react-hooks/exhaustive-deps

  const seek = (seconds: number) => {
    if (video.current) {
      video.current.currentTime = seconds;
      void video.current.play().catch(() => undefined);
    } else if (provider === "YouTube") {
      post({ event: "command", func: "seekTo", args: [seconds, true] });
      post({ event: "command", func: "playVideo", args: [] });
    } else if (provider === "Vimeo") {
      post({ method: "setCurrentTime", value: seconds });
      post({ method: "play" });
    }
  };

  useImperativeHandle(ref, () => ({ currentTime: () => (video.current ? video.current.currentTime : embedTime.current), seek }));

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
            onLoadedMetadata={(event) => {
              setDuration(event.currentTarget.duration || 0);
              onTime?.(event.currentTarget.currentTime);
            }}
            onTimeUpdate={(event) => {
              setTime(event.currentTarget.currentTime);
              onTime?.(event.currentTarget.currentTime);
            }}
          />
        ) : (
          <iframe
            ref={frame}
            onLoad={hello}
            src={source.src}
            title="Vídeo"
            className="aspect-video w-full"
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        )}
      </div>
      {duration > 0 && markers.length ? (
        <div className="relative mt-3 h-6" aria-label="Linha do tempo">
          <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-charcoal/[0.1]" />
          <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-tan/50" style={{ width: `${Math.min(100, (time / duration) * 100)}%` }} />
          {markers.map((marker) => (
            <button
              key={marker.id}
              type="button"
              title={`${formatTimecode(marker.seconds)} — ${marker.text}`}
              onClick={() => seek(marker.seconds)}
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
