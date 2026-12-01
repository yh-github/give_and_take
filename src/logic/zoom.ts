export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

export interface PanOffset {
  x: number;
  y: number;
}

export interface ZoomState {
  zoom: number;
  pan: PanOffset;
}

export const DEFAULT_ZOOM_STATE: ZoomState = {
  zoom: MIN_ZOOM,
  pan: { x: 0, y: 0 },
};

/**
 * Clamp a pan offset (in px, with transformOrigin '0 0') so the zoomed
 * map always fills its viewport without exposing empty margins.
 */
export function clampPan(
  pan: PanOffset,
  zoom: number,
  width: number,
  height: number
): PanOffset {
  if (zoom <= MIN_ZOOM || width <= 0 || height <= 0) {
    return { x: 0, y: 0 };
  }
  const minX = -width * (zoom - 1);
  const minY = -height * (zoom - 1);
  return {
    x: Math.min(0, Math.max(minX, pan.x)),
    y: Math.min(0, Math.max(minY, pan.y)),
  };
}

export interface ComputeZoomParams {
  zoom: number;
  pan: PanOffset;
  deltaY: number;
  deltaMode?: number;
  cursorX: number;
  cursorY: number;
  width: number;
  height: number;
}

/**
 * Compute the next zoom level and pan offset anchored at (cursorX, cursorY)
 * in viewport-local pixel coordinates.
 */
export function computeZoomAtPoint({
  zoom,
  pan,
  deltaY,
  deltaMode = 0,
  cursorX,
  cursorY,
  width,
  height,
}: ComputeZoomParams): ZoomState {
  if (width <= 0 || height <= 0) {
    return { zoom, pan };
  }

  let dy = deltaY;
  if (deltaMode === 1) dy *= 16;
  else if (deltaMode === 2) dy *= 300;
  dy = Math.max(-200, Math.min(200, dy));

  if (dy === 0) {
    return { zoom, pan };
  }

  let nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * Math.exp(-dy * 0.002)));
  if (dy > 0 && nextZoom < 1.02) {
    nextZoom = MIN_ZOOM;
  }

  if (nextZoom === zoom) {
    return { zoom, pan };
  }

  if (nextZoom === MIN_ZOOM) {
    return DEFAULT_ZOOM_STATE;
  }

  const clampedCursorX = Math.max(0, Math.min(width, cursorX));
  const clampedCursorY = Math.max(0, Math.min(height, cursorY));

  const unscaledX = (clampedCursorX - pan.x) / zoom;
  const unscaledY = (clampedCursorY - pan.y) / zoom;

  const rawPan = {
    x: clampedCursorX - unscaledX * nextZoom,
    y: clampedCursorY - unscaledY * nextZoom,
  };

  return {
    zoom: nextZoom,
    pan: clampPan(rawPan, nextZoom, width, height),
  };
}

export interface ComputePinchParams {
  zoom: number;
  pan: PanOffset;
  prevDist: number;
  nextDist: number;
  prevMidX: number;
  prevMidY: number;
  nextMidX: number;
  nextMidY: number;
  width: number;
  height: number;
}

/**
 * Compute the next zoom level and pan offset for a two-finger pinch gesture,
 * keeping the map point under the pinch midpoint anchored while allowing
 * simultaneous two-finger panning.
 */
export function computePinchZoom({
  zoom,
  pan,
  prevDist,
  nextDist,
  prevMidX,
  prevMidY,
  nextMidX,
  nextMidY,
  width,
  height,
}: ComputePinchParams): ZoomState {
  if (prevDist <= 0 || nextDist <= 0 || width <= 0 || height <= 0) {
    return { zoom, pan };
  }

  let nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * (nextDist / prevDist)));
  if (nextDist < prevDist && nextZoom < 1.02) {
    nextZoom = MIN_ZOOM;
  }

  if (nextZoom === MIN_ZOOM) {
    return DEFAULT_ZOOM_STATE;
  }

  const unscaledX = (prevMidX - pan.x) / zoom;
  const unscaledY = (prevMidY - pan.y) / zoom;

  const rawPan = {
    x: nextMidX - unscaledX * nextZoom,
    y: nextMidY - unscaledY * nextZoom,
  };

  return {
    zoom: nextZoom,
    pan: clampPan(rawPan, nextZoom, width, height),
  };
}
