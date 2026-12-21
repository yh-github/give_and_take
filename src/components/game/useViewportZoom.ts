import { useState, useEffect, useRef, useCallback, type RefObject, type PointerEvent as ReactPointerEvent } from 'react';
import {
  DEFAULT_ZOOM_STATE,
  clampPan,
  computePinchZoom,
  computeZoomAtPoint,
  type ZoomState
} from '../../logic/zoom.ts';
import type { PuzzleData } from '../../types/index.ts';

export interface UseViewportZoomParams {
  mapRef: RefObject<HTMLDivElement | null>;
  zoomContainerRef: RefObject<HTMLDivElement | null>;
  levelId: string;
  puzzle: PuzzleData | null;
  isLevelEditor: boolean;
  isCutsceneActive: boolean;
}

/**
 * Owns map zoom/pan state, wheel zooming, pinch-to-zoom, and drag panning for `GameInstance`.
 */
export function useViewportZoom({
  mapRef,
  zoomContainerRef,
  levelId,
  puzzle,
  isLevelEditor,
  isCutsceneActive
}: UseViewportZoomParams) {
  const [zoomState, setZoomState] = useState<ZoomState>(DEFAULT_ZOOM_STATE);
  const zoomStateRef = useRef<ZoomState>(DEFAULT_ZOOM_STATE);
  const [isPanning, setIsPanning] = useState(false);
  const suppressNextClickRef = useRef(false);

  const resetZoom = useCallback(() => {
    zoomStateRef.current = DEFAULT_ZOOM_STATE;
    setZoomState(DEFAULT_ZOOM_STATE);
    setIsPanning(false);
  }, []);

  useEffect(() => {
    resetZoom();
  }, [levelId, puzzle, resetZoom]);

  useEffect(() => {
    if (isLevelEditor) return;
    const el = mapRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      const container = zoomContainerRef.current;
      if (!container) return;
      e.preventDefault();
      const rect = container.getBoundingClientRect();
      const next = computeZoomAtPoint({
        zoom: zoomStateRef.current.zoom,
        pan: zoomStateRef.current.pan,
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
        cursorX: e.clientX - rect.left,
        cursorY: e.clientY - rect.top,
        width: rect.width,
        height: rect.height
      });
      zoomStateRef.current = next;
      setZoomState(next);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [isLevelEditor, puzzle, mapRef, zoomContainerRef]);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{ dist: number; midX: number; midY: number } | null>(null);
  const dragAnchorRef = useRef<{ x: number; y: number; pan: { x: number; y: number }; moved: boolean } | null>(null);
  const hadGestureRef = useRef(false);
  const pointerListenersCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      pointerListenersCleanupRef.current?.();
      pointerListenersCleanupRef.current = null;
    };
  }, []);

  const handleZoomPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (isLevelEditor || isCutsceneActive) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    const container = zoomContainerRef.current;
    if (!container) return;

    const pointers = activePointersRef.current;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      hadGestureRef.current = false;
      dragAnchorRef.current = {
        x: e.clientX,
        y: e.clientY,
        pan: zoomStateRef.current.pan,
        moved: false
      };
    } else if (pointers.size === 2) {
      const [p1, p2] = Array.from(pointers.values());
      const rect = container.getBoundingClientRect();
      pinchStateRef.current = {
        dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
        midX: (p1.x + p2.x) / 2 - rect.left,
        midY: (p1.y + p2.y) / 2 - rect.top
      };
      dragAnchorRef.current = null;
      hadGestureRef.current = true;
      setIsPanning(false);
    }

    if (pointerListenersCleanupRef.current) return;

    const onPointerMove = (moveEvt: PointerEvent) => {
      if (!pointers.has(moveEvt.pointerId)) return;
      pointers.set(moveEvt.pointerId, { x: moveEvt.clientX, y: moveEvt.clientY });

      if (pointers.size >= 2) {
        const [p1, p2] = Array.from(pointers.values());
        const rect = container.getBoundingClientRect();
        const nextDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const nextMidX = (p1.x + p2.x) / 2 - rect.left;
        const nextMidY = (p1.y + p2.y) / 2 - rect.top;

        if (pinchStateRef.current) {
          const next = computePinchZoom({
            zoom: zoomStateRef.current.zoom,
            pan: zoomStateRef.current.pan,
            prevDist: pinchStateRef.current.dist,
            nextDist,
            prevMidX: pinchStateRef.current.midX,
            prevMidY: pinchStateRef.current.midY,
            nextMidX,
            nextMidY,
            width: rect.width,
            height: rect.height
          });
          zoomStateRef.current = next;
          setZoomState(next);
        }
        pinchStateRef.current = { dist: nextDist, midX: nextMidX, midY: nextMidY };
        hadGestureRef.current = true;
        return;
      }

      if (pointers.size === 1 && dragAnchorRef.current && zoomStateRef.current.zoom > 1) {
        const dx = moveEvt.clientX - dragAnchorRef.current.x;
        const dy = moveEvt.clientY - dragAnchorRef.current.y;
        if (!dragAnchorRef.current.moved && Math.hypot(dx, dy) > 8) {
          dragAnchorRef.current.moved = true;
          hadGestureRef.current = true;
          setIsPanning(true);
        }
        if (!dragAnchorRef.current.moved) return;

        const rect = container.getBoundingClientRect();
        const nextPan = clampPan(
          { x: dragAnchorRef.current.pan.x + dx, y: dragAnchorRef.current.pan.y + dy },
          zoomStateRef.current.zoom,
          rect.width,
          rect.height
        );
        const nextState = { zoom: zoomStateRef.current.zoom, pan: nextPan };
        zoomStateRef.current = nextState;
        setZoomState(nextState);
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      pointerListenersCleanupRef.current = null;
    };

    const onPointerUp = (upEvt: PointerEvent) => {
      pointers.delete(upEvt.pointerId);

      if (pointers.size < 2) {
        pinchStateRef.current = null;
      }

      if (pointers.size === 1) {
        const [remaining] = Array.from(pointers.values());
        dragAnchorRef.current = {
          x: remaining.x,
          y: remaining.y,
          pan: zoomStateRef.current.pan,
          moved: false
        };
      } else if (pointers.size === 0) {
        cleanup();
        dragAnchorRef.current = null;
        setIsPanning(false);
        if (hadGestureRef.current) {
          hadGestureRef.current = false;
          suppressNextClickRef.current = true;
          setTimeout(() => {
            suppressNextClickRef.current = false;
          }, 0);
        }
      }
    };

    pointerListenersCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }, [isLevelEditor, isCutsceneActive, zoomContainerRef]);

  return {
    zoomState,
    isPanning,
    suppressNextClickRef,
    resetZoom,
    handleZoomPointerDown
  };
}
