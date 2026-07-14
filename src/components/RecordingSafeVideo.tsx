import React, { forwardRef, useCallback, useEffect, useRef, useState } from "react";

type RecordingSafeVideoProps = React.VideoHTMLAttributes<HTMLVideoElement> & {
  /** Keep direct <video> rendering on desktop, mirror through canvas on mobile recorders. */
  recorderMode?: "mobile" | "always" | "off";
};

const isMobileRecorderTarget = () => {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
};

const needsCanvasMirror = (mode: RecordingSafeVideoProps["recorderMode"]) => {
  if (mode === "off") return false;
  if (mode === "always") return true;
  return isMobileRecorderTarget();
};

/**
 * Mobile screen recorders often cancel or capture black frames when the browser
 * puts <video> on a protected/hardware overlay plane. We keep the real video
 * playing for audio/timing, then mirror decoded frames to a canvas that records
 * reliably as normal page pixels.
 */
const RecordingSafeVideo = forwardRef<HTMLVideoElement, RecordingSafeVideoProps>(
  ({ className, style, recorderMode = "mobile", onCanPlay, onLoadedData, onPlay, onPause, onEnded, ...props }, forwardedRef) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const rafRef = useRef<number | null>(null);
    const videoFrameRef = useRef<number | null>(null);
    const [canvasMirror, setCanvasMirror] = useState(() => needsCanvasMirror(recorderMode));
    const [hasFrame, setHasFrame] = useState(false);

    useEffect(() => {
      setCanvasMirror(needsCanvasMirror(recorderMode));
    }, [recorderMode]);

    const setVideoRef = useCallback(
      (node: HTMLVideoElement | null) => {
        videoRef.current = node;
        if (typeof forwardedRef === "function") forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
      },
      [forwardedRef]
    );

    const stopMirror = useCallback(() => {
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const video = videoRef.current as (HTMLVideoElement & { cancelVideoFrameCallback?: (handle: number) => void }) | null;
      if (videoFrameRef.current != null) {
        video?.cancelVideoFrameCallback?.(videoFrameRef.current);
        videoFrameRef.current = null;
      }
    }, []);

    const scheduleFrame = useCallback((callback: () => void) => {
      const video = videoRef.current as (HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number;
      }) | null;

      if (video?.requestVideoFrameCallback) {
        videoFrameRef.current = video.requestVideoFrameCallback(callback);
      } else {
        rafRef.current = requestAnimationFrame(callback);
      }
    }, []);

    const drawFrame = useCallback(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || !canvasMirror) return;

      if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }

        try {
          const ctx = canvas.getContext("2d", { alpha: false });
          if (ctx) {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            setHasFrame(true);
          }
        } catch {
          // If a provider blocks canvas drawing, fall back to the native video.
          setCanvasMirror(false);
          return;
        }
      }

      if (!video.paused && !video.ended) {
        scheduleFrame(drawFrame);
      }
    }, [canvasMirror, scheduleFrame]);

    const startMirror = useCallback(() => {
      if (!canvasMirror) return;
      stopMirror();
      scheduleFrame(drawFrame);
    }, [canvasMirror, drawFrame, scheduleFrame, stopMirror]);

    useEffect(() => {
      return () => {
        stopMirror();
        const video = videoRef.current;
        if (video) {
          try {
            video.pause();
            video.muted = true;
            video.removeAttribute("src");
            video.load();
          } catch {
            // Best-effort cleanup: Android WebView needs the media surface released
            // before route changes, otherwise some OEM recorders stop immediately.
          }
        }
      };
    }, [stopMirror]);

    useEffect(() => {
      stopMirror();
      setHasFrame(false);
      if (canvasMirror) startMirror();
    }, [props.src, canvasMirror, startMirror, stopMirror]);

    const hasPositionClass = /\b(absolute|fixed|relative|sticky)\b/.test(className || "");
    const objectFit = style?.objectFit || (/(^|\s)object-contain(\s|$)/.test(className || "") ? "contain" : "cover");

    const wrapperStyle: React.CSSProperties = {
      ...style,
      ...(hasPositionClass ? {} : { position: "relative" }),
      overflow: style?.overflow || "hidden",
    };

    const baseCompositorStyle: React.CSSProperties = {
      transform: "translateZ(0)",
      WebkitTransform: "translateZ(0)",
      backfaceVisibility: "hidden",
      WebkitBackfaceVisibility: "hidden",
      willChange: "transform",
      contain: "paint",
    };

    const videoStyle: React.CSSProperties = {
      ...baseCompositorStyle,
      opacity: canvasMirror ? 0 : style?.opacity,
      objectFit,
      pointerEvents: canvasMirror ? "none" : style?.pointerEvents,
    };

    const videoClassName = canvasMirror
      ? "absolute left-0 top-0 h-px w-px"
      : "absolute inset-0 h-full w-full";

    return (
      <div className={className} style={wrapperStyle}>
        {canvasMirror && props.poster && !hasFrame && (
          <img
            src={props.poster}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full"
            style={{ objectFit, pointerEvents: "none" }}
          />
        )}
        <video
          {...props}
          {...({ "x-webkit-airplay": "deny", "webkit-playsinline": "true" } as Record<string, string>)}
          ref={setVideoRef}
          className={videoClassName}
          crossOrigin={props.crossOrigin ?? "anonymous"}
          playsInline
          disablePictureInPicture
          disableRemotePlayback
          controlsList="nodownload noremoteplayback nofullscreen"
          style={videoStyle}
          onCanPlay={(event) => {
            startMirror();
            onCanPlay?.(event);
          }}
          onLoadedData={(event) => {
            startMirror();
            onLoadedData?.(event);
          }}
          onPlay={(event) => {
            startMirror();
            onPlay?.(event);
          }}
          onPause={(event) => {
            stopMirror();
            onPause?.(event);
          }}
          onEnded={(event) => {
            stopMirror();
            onEnded?.(event);
          }}
        />
        {canvasMirror && (
          <canvas
            ref={canvasRef}
            className="absolute inset-0 h-full w-full"
            aria-hidden="true"
            style={{ ...baseCompositorStyle, pointerEvents: "none", objectFit }}
          />
        )}
      </div>
    );
  }
);

RecordingSafeVideo.displayName = "RecordingSafeVideo";

export default RecordingSafeVideo;