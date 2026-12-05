"use client";

import { RotateCcw, X, ZoomIn } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import modal from "@/features/publishing/publishing.module.css";
import {
  clampCropOffset,
  computeCoverSize,
  computeSourceCropRect,
  isAspectMismatch,
} from "./crop-math";
import styles from "./settings.module.css";

export type CropCandidate = {
  field: "profileImageAssetId" | "wallCoverAssetId";
  file: File;
  url: string;
  naturalWidth: number;
  naturalHeight: number;
  targetAspect: number;
  shape: "circle" | "banner";
  title: string;
};

export async function loadCropCandidate(
  field: CropCandidate["field"],
  file: File,
): Promise<CropCandidate | null> {
  if (
    typeof window === "undefined" ||
    typeof URL.createObjectURL !== "function" ||
    file.type === "image/gif" ||
    file.type === "image/svg+xml"
  ) {
    return null;
  }
  const probe = document.createElement("canvas");
  if (!probe.getContext?.("2d")) return null;

  const targetAspect = field === "profileImageAssetId" ? 1 : 3;
  const url = URL.createObjectURL(file);
  try {
    const dimensions = await new Promise<{ width: number; height: number }>(
      (resolve, reject) => {
        const img = new window.Image();
        img.onload = () =>
          resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => reject(new Error("decode_failed"));
        img.src = url;
      },
    );
    if (!isAspectMismatch(dimensions.width, dimensions.height, targetAspect)) {
      URL.revokeObjectURL(url);
      return null;
    }
    return {
      field,
      file,
      url,
      naturalWidth: dimensions.width,
      naturalHeight: dimensions.height,
      targetAspect,
      shape: field === "profileImageAssetId" ? "circle" : "banner",
      title:
        field === "profileImageAssetId"
          ? "Crop profile image"
          : "Crop wall image",
    };
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

export function ImageCropDialog({
  candidate,
  busy = false,
  onCancel,
  onConfirm,
}: {
  candidate: CropCandidate;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}) {
  const frameWidth = candidate.shape === "circle" ? 280 : 450;
  const frameHeight = candidate.shape === "circle" ? 280 : 150;

  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map(),
  );
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    startCenterX: number;
    startCenterY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialogRef.current;
    if (el?.showModal) el.showModal();
    else el?.setAttribute("open", "");
    return () => {
      if (el?.open) el.close?.();
    };
  }, []);

  const cover = computeCoverSize(
    candidate.naturalWidth,
    candidate.naturalHeight,
    frameWidth,
    frameHeight,
    zoom,
  );
  const clamped = clampCropOffset(
    offset.x,
    offset.y,
    cover.width,
    cover.height,
    frameWidth,
    frameHeight,
  );

  function updateOffset(nextX: number, nextY: number, nextZoom = zoom) {
    const nextCover = computeCoverSize(
      candidate.naturalWidth,
      candidate.naturalHeight,
      frameWidth,
      frameHeight,
      nextZoom,
    );
    setOffset(
      clampCropOffset(
        nextX,
        nextY,
        nextCover.width,
        nextCover.height,
        frameWidth,
        frameHeight,
      ),
    );
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 24 : 10;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      updateOffset(clamped.x - step, clamped.y);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      updateOffset(clamped.x + step, clamped.y);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      updateOffset(clamped.x, clamped.y - step);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      updateOffset(clamped.x, clamped.y + step);
    }
  }

  async function applyCrop() {
    setExporting(true);
    setError("");
    try {
      const rect = computeSourceCropRect(
        candidate.naturalWidth,
        candidate.naturalHeight,
        frameWidth,
        frameHeight,
        zoom,
        clamped.x,
        clamped.y,
      );
      const maxOutW = candidate.shape === "circle" ? 512 : 1500;
      const minOutW = candidate.shape === "circle" ? 256 : 600;
      const outW = Math.min(maxOutW, Math.max(minOutW, Math.round(rect.sw)));
      const outH = Math.max(1, Math.round(outW / candidate.targetAspect));

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new window.Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Image load failed"));
        image.src = candidate.url;
      });

      ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, outW, outH);

      const mime =
        candidate.file.type === "image/png" ? "image/png" : "image/jpeg";
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, mime, 0.92),
      );
      if (!blob) throw new Error("Export failed");
      const ext = mime === "image/png" ? "png" : "jpg";
      const base = candidate.file.name.replace(/\.[^.]+$/, "") || "photo";
      onConfirm(new File([blob], `${base}-cropped.${ext}`, { type: mime }));
    } catch {
      setError("Could not crop this image. Try another photo.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.cropDialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onCancel();
      }}
    >
      <div className={modal.header}>
        <h2 id={titleId}>{candidate.title}</h2>
        <button
          type="button"
          className={modal.close}
          aria-label="Close crop dialog"
          disabled={busy || exporting}
          onClick={onCancel}
        >
          <X size={17} />
        </button>
      </div>
      <div className={styles.cropBody}>
        <p className={styles.cropHint}>
          Drag or pinch to adjust; use zoom slider or arrow keys.
        </p>
        <div
          ref={stageRef}
          className={styles.cropStage}
          data-shape={candidate.shape}
          style={{ aspectRatio: String(candidate.targetAspect) }}
          tabIndex={0}
          role="application"
          aria-label="Position image crop"
          onKeyDown={handleKeyDown}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture?.(event.pointerId);
            const pointers = activePointersRef.current;
            pointers.set(event.pointerId, {
              x: event.clientX,
              y: event.clientY,
            });
            if (pointers.size === 1) {
              pinchRef.current = null;
              dragRef.current = {
                pointerId: event.pointerId,
                startX: event.clientX,
                startY: event.clientY,
                originX: clamped.x,
                originY: clamped.y,
              };
            } else if (pointers.size >= 2) {
              dragRef.current = null;
              const [p1, p2] = Array.from(pointers.values());
              pinchRef.current = {
                startDist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
                startZoom: zoom,
                startCenterX: (p1.x + p2.x) / 2,
                startCenterY: (p1.y + p2.y) / 2,
                originX: clamped.x,
                originY: clamped.y,
              };
            }
          }}
          onPointerMove={(event) => {
            const pointers = activePointersRef.current;
            if (!pointers.has(event.pointerId)) return;
            pointers.set(event.pointerId, {
              x: event.clientX,
              y: event.clientY,
            });

            const rect = stageRef.current?.getBoundingClientRect();
            const scale = rect && rect.width > 0 ? frameWidth / rect.width : 1;

            const pinch = pinchRef.current;
            if (pointers.size >= 2 && pinch && pinch.startDist > 0) {
              const [p1, p2] = Array.from(pointers.values());
              const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
              const nextZoom = Math.min(
                3,
                Math.max(1, pinch.startZoom * (dist / pinch.startDist)),
              );
              const centerX = (p1.x + p2.x) / 2;
              const centerY = (p1.y + p2.y) / 2;
              setZoom(nextZoom);
              updateOffset(
                pinch.originX + (centerX - pinch.startCenterX) * scale,
                pinch.originY + (centerY - pinch.startCenterY) * scale,
                nextZoom,
              );
              return;
            }

            const drag = dragRef.current;
            if (!drag || drag.pointerId !== event.pointerId) return;
            updateOffset(
              drag.originX + (event.clientX - drag.startX) * scale,
              drag.originY + (event.clientY - drag.startY) * scale,
            );
          }}
          onPointerUp={(event) => {
            const pointers = activePointersRef.current;
            pointers.delete(event.pointerId);
            if (pointers.size < 2) {
              pinchRef.current = null;
            }
            if (pointers.size === 1) {
              const [[remainingId, remainingPt]] = Array.from(
                pointers.entries(),
              );
              dragRef.current = {
                pointerId: remainingId,
                startX: remainingPt.x,
                startY: remainingPt.y,
                originX: clamped.x,
                originY: clamped.y,
              };
            } else if (pointers.size === 0) {
              dragRef.current = null;
            }
          }}
          onPointerCancel={(event) => {
            const pointers = activePointersRef.current;
            pointers.delete(event.pointerId);
            if (pointers.size < 2) {
              pinchRef.current = null;
            }
            if (pointers.size === 0) {
              dragRef.current = null;
            }
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- Blob preview requires native dimensions and transform positioning. */}
          <img
            src={candidate.url}
            alt="Crop preview"
            draggable={false}
            className={styles.cropImage}
            style={{
              width: `${(cover.width / frameWidth) * 100}%`,
              height: `${(cover.height / frameHeight) * 100}%`,
              transform: `translate(calc(-50% + ${(clamped.x / cover.width) * 100}%), calc(-50% + ${(clamped.y / cover.height) * 100}%))`,
            }}
          />
          {candidate.shape === "circle" && (
            <span className={styles.cropCircleGuide} aria-hidden="true" />
          )}
        </div>
        <div className={styles.cropControls}>
          <label className={styles.zoomControl}>
            <ZoomIn size={16} aria-hidden="true" />
            <span>Zoom</span>
            <input
              type="range"
              aria-label="Zoom"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(event) => {
                const nextZoom = Number(event.target.value);
                setZoom(nextZoom);
                updateOffset(clamped.x, clamped.y, nextZoom);
              }}
            />
          </label>
          <button
            type="button"
            className={modal.button}
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
          >
            <RotateCcw size={14} aria-hidden="true" /> Reset
          </button>
        </div>
        {error && (
          <p className={modal.error} role="alert">
            {error}
          </p>
        )}
        <div className={modal.actions}>
          <button
            type="button"
            className={modal.button}
            disabled={busy || exporting}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className={modal.primary}
            disabled={busy || exporting}
            onClick={() => void applyCrop()}
          >
            {exporting ? "Cropping…" : "Apply & upload"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
