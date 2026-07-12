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
    const [canvasMirror, setCanvasMirror] = useState(() => needsCanvasMirror(recorderMode));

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
    }, []);

    const drawFrame = useCallback(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || !canvasMirror) return;

      if (video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth && video.videoHeight) {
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
          }
        } catch {
          // If a provider blocks canvas drawing, fall back to the native video.
          setCanvasMirror(false);
          return;
        }
      }

      if (!video.paused && !video.ended) {
        rafRef.current = requestAnimationFrame(drawFrame);
      }
    }, [canvasMirror]);

    const startMirror = useCallback(() => {
      if (!canvasMirror) return;
      stopMirror();
      rafRef.current = requestAnimationFrame(drawFrame);
    }, [canvasMirror, drawFrame, stopMirror]);

    useEffect(() => stopMirror, [stopMirror]);

    useEffect(() => {
      stopMirror();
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
      opacity: canvasMirror ? 0.01 : style?.opacity,
      objectFit,
    };

    return (
      <div className={className} style={wrapperStyle}>
        <video
          {...props}
          {...({ "x-webkit-airplay": "allow" } as Record<string, string>)}
          ref={setVideoRef}
          className="absolute inset-0 h-full w-full"
          playsInline
          disablePictureInPicture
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