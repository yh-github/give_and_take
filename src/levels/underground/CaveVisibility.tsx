import React from 'react';
import type { CaveDarknessMode } from '../cave_shared/presets.ts';
import type { ExtraLightPolygon, LightingSettings, Point2D } from '../../types/index.ts';

export interface CaveVisibilityProps {
  heroPos: Point2D;
  polygon: readonly Point2D[] | null;
  extraLightPolygons?: readonly ExtraLightPolygon[];
  exploredPolygons?: readonly string[];
  darknessMode?: CaveDarknessMode;
  gameTime: number;
  screens?: number;
  worldWidth?: number | null;
  worldHeight?: number | null;
  yScale?: number | null;
  bottomExtensionUnits?: number;
  lighting?: Partial<LightingSettings>;
  hullDarknessPolygon?: string | null;
  alwaysLitPolygons?: ReadonlyArray<{
    points?: string;
    fill?: string;
    radial?: {
      cx: number;
      cy: number;
      r: number;
      innerOpacity?: number;
      midOpacity?: number;
    };
  }>;
}

const CaveVisibility = React.memo(({
  heroPos,
  polygon,
  extraLightPolygons = [],
  exploredPolygons = [],
  darknessMode = 'darkness',
  gameTime,
  screens = 2.5,
  worldWidth = null,
  worldHeight = null,
  yScale = null,
  bottomExtensionUnits = 0,
  lighting = {},
  hullDarknessPolygon = null,
  alwaysLitPolygons = []
}: CaveVisibilityProps) => {
  const {
    radius = 50,
    blur: _blur = 0.45,
    darknessColor = '#080604',
    darknessOpacity = 0.95,
    ambientColor = '#ffaa3c',
    ambientOpacity = 0.06,
    flickerIntensity = 1.0
  } = lighting;

  const effectiveWidth = worldWidth ?? 100;
  const effectiveHeight = worldHeight ?? (screens * 100);
  const effectiveYScale = yScale ?? screens;
  const totalHeight = effectiveHeight + bottomExtensionUnits;
  const heightPct = effectiveHeight > 0 ? (totalHeight / effectiveHeight) * 100 : 100;

  // Hero Y scaled to match the SVG viewBox
  const scaledHeroY = heroPos.y * effectiveYScale;
  
  // Torch flicker
  const flicker = (Math.sin(gameTime * 10) * 0.8 + Math.sin(gameTime * 7) * 0.5) * flickerIntensity;
  const currentRadius = radius > 0 ? Math.max(1, radius + flicker) : 0;
  
  const pointsString = React.useMemo(() => polygon ? polygon.map(p => `${p.x},${p.y}`).join(' ') : '', [polygon]);
  const extraPaths = React.useMemo(
    () => extraLightPolygons.map(src => ({
      ...src,
      pointsString: src.polygon.map(p => `${p.x},${p.y}`).join(' ')
    })),
    [extraLightPolygons]
  );
  
  return (
    <svg 
      className="absolute left-0 top-0 w-full pointer-events-none z-[150]" 
      style={{ height: `${heightPct}%` }}
      viewBox={`0 0 ${effectiveWidth} ${totalHeight}`} 
      preserveAspectRatio="none"
    >
      <defs>
        {/* Transparent black-opacity gradients let multiple light sources overlap without dark halos */}
        <radialGradient id="torchMaskGrad" cx={heroPos.x} cy={scaledHeroY} gradientUnits="userSpaceOnUse" r={currentRadius}>
          <stop offset="0%" stopColor="black" stopOpacity="1" />
          <stop offset="56%" stopColor="black" stopOpacity="1" />
          <stop offset="78%" stopColor="black" stopOpacity="0.62" />
          <stop offset="91%" stopColor="black" stopOpacity="0.22" />
          <stop offset="100%" stopColor="black" stopOpacity="0" />
        </radialGradient>

        {extraPaths.map((src, idx) => (
          <radialGradient
            key={`extra-grad-${src.id}-${idx}`}
            id={`extraLightGrad_${idx}`}
            cx={src.x}
            cy={src.y * effectiveYScale}
            gradientUnits="userSpaceOnUse"
            r={Math.max(8, src.radius + flicker * 0.65)}
          >
            <stop offset="0%" stopColor="black" stopOpacity="1" />
            <stop offset="56%" stopColor="black" stopOpacity="1" />
            <stop offset="78%" stopColor="black" stopOpacity="0.62" />
            <stop offset="91%" stopColor="black" stopOpacity="0.22" />
            <stop offset="100%" stopColor="black" stopOpacity="0" />
          </radialGradient>
        ))}

        {hullDarknessPolygon && (
          <clipPath id="hullExploredClip">
            <polygon points={hullDarknessPolygon} />
          </clipPath>
        )}

        {alwaysLitPolygons.map((poly, idx) => (
          poly.radial ? (
            <radialGradient
              key={`always-lit-grad-${idx}`}
              id={`alwaysLitRadial_${idx}`}
              cx={poly.radial.cx}
              cy={poly.radial.cy * effectiveYScale}
              gradientUnits="userSpaceOnUse"
              r={poly.radial.r}
            >
              <stop offset="0%" stopColor="black" stopOpacity={poly.radial.innerOpacity ?? 0.92} />
              <stop offset="55%" stopColor="black" stopOpacity={poly.radial.midOpacity ?? 0.56} />
              <stop offset="100%" stopColor="black" stopOpacity="0" />
            </radialGradient>
          ) : null
        ))}

        <mask id="caveMask">
          {hullDarknessPolygon ? (
            <>
              {/* Outside sunken hull: light ambient deep-water veil so exterior matches Under the Sea */}
              <rect x="0" y="0" width={effectiveWidth} height={totalHeight} fill="#242424" />
              {/* Flooded ship hull interior: murky darkness */}
              <polygon points={hullDarknessPolygon} fill="white" />
              {alwaysLitPolygons.map((poly, idx) => (
                poly.radial ? (
                  <g key={`always-lit-${idx}`} clipPath="url(#hullExploredClip)">
                    <circle
                      cx={poly.radial.cx}
                      cy={poly.radial.cy * effectiveYScale}
                      r={poly.radial.r}
                      fill={`url(#alwaysLitRadial_${idx})`}
                    />
                  </g>
                ) : poly.points ? (
                  <polygon
                    key={`always-lit-${idx}`}
                    points={poly.points}
                    fill={poly.fill || 'black'}
                  />
                ) : null
              ))}
            </>
          ) : (
            <rect x="0" y="0" width={effectiveWidth} height={totalHeight} fill="white" />
          )}

          {/* Explored territory layer: Easy clears darkness, Normal/Hard keeps dim fog-of-war, Expert clears nothing */}
          {darknessMode !== 'darkness' && (
            <g clipPath={hullDarknessPolygon ? 'url(#hullExploredClip)' : undefined}>
              {exploredPolygons.map((pts, idx) => (
                pts ? (
                  <polygon
                    key={`explored-mask-${idx}`}
                    data-testid={`explored-mask-${idx}`}
                    points={pts}
                    fill={darknessMode === 'revealed' ? 'black' : '#8f8f8f'}
                  />
                ) : null
              ))}
            </g>
          )}

          {/* Cut holes where the hero's torch & lit braziers/campfire/ghost shine */}
          {extraPaths.length > 0 && (
            hullDarknessPolygon ? (
              <g clipPath="url(#hullExploredClip)">
                {extraPaths.map((src, idx) => (
                  src.pointsString ? (
                    <polygon
                      key={`extra-mask-${src.id}-${idx}`}
                      points={src.pointsString}
                      fill={`url(#extraLightGrad_${idx})`}
                    />
                  ) : null
                ))}
              </g>
            ) : (
              extraPaths.map((src, idx) => (
                src.pointsString ? (
                  <polygon
                    key={`extra-mask-${src.id}-${idx}`}
                    points={src.pointsString}
                    fill={`url(#extraLightGrad_${idx})`}
                  />
                ) : null
              ))
            )
          )}

          {pointsString && currentRadius > 0 && (
            hullDarknessPolygon ? (
              <g clipPath="url(#hullExploredClip)">
                <polygon
                  points={pointsString}
                  fill="url(#torchMaskGrad)"
                />
              </g>
            ) : (
              <polygon
                points={pointsString}
                fill="url(#torchMaskGrad)"
              />
            )
          )}
        </mask>
      </defs>

      {/* Darkness layer — visible everywhere EXCEPT the lit light pools */}
      <rect 
        data-testid="cave-darkness-overlay"
        data-darkness-mode={darknessMode}
        x="0" y="0" 
        width={effectiveWidth} height={totalHeight} 
        fill={darknessColor} 
        mask="url(#caveMask)"
        opacity={darknessOpacity}
      />

      {/* Warm ambient tint inside lit braziers, ghost, and hero torch */}
      {extraPaths.length > 0 && (
        hullDarknessPolygon ? (
          <g clipPath="url(#hullExploredClip)">
            {extraPaths.map((src, idx) => (
              src.pointsString ? (
                <polygon
                  key={`extra-glow-${src.id}-${idx}`}
                  points={src.pointsString}
                  fill={src.ambientColor || ambientColor}
                  fillOpacity={ambientOpacity * 0.85}
                />
              ) : null
            ))}
          </g>
        ) : (
          extraPaths.map((src, idx) => (
            src.pointsString ? (
              <polygon
                key={`extra-glow-${src.id}-${idx}`}
                points={src.pointsString}
                fill={src.ambientColor || ambientColor}
                fillOpacity={ambientOpacity * 0.85}
              />
            ) : null
          ))
        )
      )}
      {pointsString && currentRadius > 0 && ambientOpacity > 0 && (
        hullDarknessPolygon ? (
          <g clipPath="url(#hullExploredClip)">
            <polygon
              points={pointsString}
              fill={ambientColor}
              fillOpacity={ambientOpacity}
            />
          </g>
        ) : (
          <polygon
            points={pointsString}
            fill={ambientColor}
            fillOpacity={ambientOpacity}
          />
        )
      )}
    </svg>
  );
});

export default CaveVisibility;
