/**
 * Camera for large overland maps. World units are drawn at `zoom` screen pixels each, and the camera looks at
 * the world point in the middle of the screen. Unlike `zoom.ts` (small maps: 1x and closer), it can pull back
 * until the whole world fits.
 */

export interface WorldCamera {
  x: number;
  y: number;
  zoom: number;
}

export interface WorldBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface ViewSize {
  width: number;
  height: number;
}

export const MAX_WORLD_ZOOM = 2;

/** Zoom at which the whole world fits on the screen. */
export function fitZoom(view: ViewSize, bounds: WorldBounds): number {
  return Math.min(view.width / (bounds.maxX - bounds.minX), view.height / (bounds.maxY - bounds.minY));
}

/** Keeps the zoom in range and the screen on the world; an axis with room to spare is centred. */
export function clampCamera(camera: WorldCamera, view: ViewSize, bounds: WorldBounds): WorldCamera {
  const zoom = Math.min(MAX_WORLD_ZOOM, Math.max(fitZoom(view, bounds), camera.zoom));
  const axis = (at: number, lo: number, hi: number, half: number) =>
    hi - lo <= half * 2 ? (lo + hi) / 2 : Math.min(hi - half, Math.max(lo + half, at));
  return {
    x: axis(camera.x, bounds.minX, bounds.maxX, view.width / zoom / 2),
    y: axis(camera.y, bounds.minY, bounds.maxY, view.height / zoom / 2),
    zoom
  };
}

/** Zooms by `factor`, keeping the world point under the screen point (sx, sy) where it is. */
export function zoomCameraAt(
  camera: WorldCamera, factor: number, sx: number, sy: number, view: ViewSize, bounds: WorldBounds
): WorldCamera {
  const { zoom } = clampCamera({ ...camera, zoom: camera.zoom * factor }, view, bounds);
  const [dx, dy] = [sx - view.width / 2, sy - view.height / 2];
  return clampCamera(
    { x: camera.x + dx / camera.zoom - dx / zoom, y: camera.y + dy / camera.zoom - dy / zoom, zoom }, view, bounds
  );
}

export function screenToWorld(camera: WorldCamera, sx: number, sy: number, view: ViewSize): { x: number; y: number } {
  return { x: camera.x + (sx - view.width / 2) / camera.zoom, y: camera.y + (sy - view.height / 2) / camera.zoom };
}

/**
 * Drawing scale of creatures. Zooming in magnifies them with the world; zooming out shrinks them more slowly,
 * so they can still be recognised and clicked when the whole map is in view.
 */
export function creatureScale(zoom: number): number {
  return zoom >= 1 ? zoom : Math.pow(zoom, 0.55);
}
