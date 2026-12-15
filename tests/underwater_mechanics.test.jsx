// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { SEA_PRESETS } from '../src/levels/sea_shared/presets.ts';
import STRINGS from '../src/strings.ts';
import GameInstance from '../src/components/GameInstance.tsx';
import GameEntity from '../src/components/GameEntity.tsx';
import OutOfAirModal from '../src/components/OutOfAirModal.tsx';
import AirIndicator from '../src/components/AirIndicator.tsx';
import FishingCatchOverlay from '../src/components/FishingCatchOverlay.tsx';
import Hero from '../src/components/Hero.tsx';
import { ClickIndicator } from '../src/components/EffectsOverlay.tsx';
import {
  BoatSVG,
  BoatWakeEffect,
  GiantClamSVG,
  GiantOctopusBreachSVG,
  RaftCampSVG,
  SeabedSandMoundSVG,
  SunkenVaultSVG
} from '../src/levels/underwater/components.tsx';
import { SeaWitchSVG } from '../src/levels/sea_shared/components.tsx';
import { generateUnderwaterPuzzle } from '../src/levels/underwater/generator.ts';
import { solvePuzzle } from '../src/logic/solver.ts';
import {
  HUMAN_TRINKET_IDS,
  canDirectGrabFish,
  createSpookedFishState,
  evaluateFishingCatch,
  findInterceptedFish,
  getAquaticHeroFace,
  getDirectGrabRadius,
  getHeldLanternfishLightCount,
  getLanternfishGlowOpacity,
  getOutOfAirDropBounds,
  getSchoolFishPosition,
  getSurfaceSwimDurationMs,
  getUnderwaterAirCost,
  getUnderwaterInspectRadius,
  getUnderwaterMoveDurationMs,
  isEntityMurkyFar,
  isFishItem,
  isHeavyDivingLoad,
  isSeabedTreasureItem,
  isSchoolFishExpired,
  resolveOutOfAirDrop,
  shouldSpookFishFromPoint,
  verifyUnderwaterAirSolvability
} from '../src/logic/underwater.ts';
import { createSavePayload } from '../src/logic/saveState.ts';
import {
  ACTION_ANIM_MS,
  AIR_REFILL_INTERVAL_MS,
  BOAT_SPAWN_INTERVAL_MS,
  DROWNING_ALERT_DELAY_MS,
  DROWNING_RETURN_DELAY_MS,
  MAX_AIR,
  SURFACE_SWIM_HEAVY_CAP_MS,
  SURFACE_SWIM_MAX_MS,
  SURFACE_SWIM_MIN_MS,
  UNDERWATER_FULL_BAG_SPEED_MULTIPLIER
} from '../src/constants.ts';

describe('Underwater Level Mechanics, Overhaul & Solvability Suite', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('Procedural Generator, Strict Provenance & Air Solvability', () => {
    it('enforces 0 vents, strict item provenance, 3 circling mermaids, Giant Octopus 8-item goal & Merman transform across difficulties', () => {
      const underwater = LEVEL_REGISTRY.underwater;

      for (const preset of [SEA_PRESETS.easy, SEA_PRESETS.normal, SEA_PRESETS.hard, SEA_PRESETS.expert]) {
        const { targetSteps, numDiggers } = preset;
        const puzzle = generateUnderwaterPuzzle(underwater, targetSteps, numDiggers, `uw-overhaul-${targetSteps}`);
          expect(puzzle).not.toBeNull();
          expect(puzzle.startItems).toEqual([]);
          expect(puzzle.goalEntityId).toBe('giant_octopus');
          expect(puzzle.boatTradeMap).toBeDefined();
          expect(Array.isArray(puzzle.boatOfferedItems)).toBe(true);
          expect(puzzle.boatOfferedItems.length).toBeGreaterThanOrEqual(2);

          // Strict provenance: no vents, no fish rewards, no human trinket rewards from creatures
          const vents = puzzle.puzzleEntities.filter(e => e.isVent || e.isPreset === 'bubble_vent');
          expect(vents.length).toBe(0);

          puzzle.puzzleEntities.forEach(ent => {
            if (ent.reward) {
              expect(isFishItem(ent.reward)).toBe(false);
              expect(HUMAN_TRINKET_IDS.includes(ent.reward)).toBe(false);
            }
          });

          // Circling mermaids: Easy/Normal require human trinkets; Hard deepest mermaid requires seabed treasure;
          // Expert deepest mermaid requires BOTH rare human trinket AND seabed treasure (AND).
          const mermaids = puzzle.puzzleEntities.filter(e => e.id.startsWith('mermaid_'));
          expect(mermaids.length).toBe(3);
          mermaids.forEach(m => {
            expect(m.reward).toBe('mermaid_voice');
            expect(m.orbit).toBeDefined();
            m.requires.forEach(req => {
              expect(HUMAN_TRINKET_IDS.includes(req) || isSeabedTreasureItem(req)).toBe(true);
            });
          });
          const deepestMermaid = mermaids.find(m => m.id === 'mermaid_3');
          if (targetSteps === SEA_PRESETS.hard.targetSteps) {
            expect(deepestMermaid.requires.some(r => isSeabedTreasureItem(r))).toBe(true);
          } else if (targetSteps >= SEA_PRESETS.expert.targetSteps) {
            expect(deepestMermaid.reqType).toBe('AND');
            expect(deepestMermaid.requires.some(r => HUMAN_TRINKET_IDS.includes(r))).toBe(true);
            expect(deepestMermaid.requires.some(r => isSeabedTreasureItem(r))).toBe(true);
          } else {
            mermaids.forEach(m => m.requires.forEach(req => expect(HUMAN_TRINKET_IDS.includes(req)).toBe(true)));
          }

          // Sea Witch requires 3x mermaid_voice and has no returnRequires
          const witch = puzzle.puzzleEntities.find(e => e.id === 'sea_witch');
          expect(witch).toBeDefined();
          expect(witch.requires).toEqual(['mermaid_voice', 'mermaid_voice', 'mermaid_voice']);
          expect(witch.returnRequires).toBeUndefined();

          // Giant Octopus always requires 8x Gold Doubloons
          const kraken = puzzle.puzzleEntities.find(e => e.id === 'giant_octopus');
          expect(kraken).toBeDefined();
          expect(kraken.isGoal).toBe(true);
          expect(kraken.requires).toEqual(Array(8).fill('doubloon'));

          if (targetSteps >= SEA_PRESETS.hard.targetSteps) {
            expect(puzzle.puzzleEntities.some(e => (e.requires || []).includes('doubloon') && !e.isGoal)).toBe(true);
            expect(puzzle.puzzleEntities.some(e => e.reward === 'doubloon' && (e.rewardCount || 1) >= 4)).toBe(true);
          }

          // Solver path covers boats, sea_witch, and giant_octopus
          expect(puzzle.solution.some(step => step.isBoatTrade)).toBe(true);
          expect(puzzle.solution.some(step => step.entityId === 'sea_witch')).toBe(true);
          expect(puzzle.solution.some(step => step.entityId === 'giant_octopus')).toBe(true);

          // Grounded half-buried sand mounds (2 per map, strictly optional shortcuts) & real + decoy Clams on Normal+
          const mounds = puzzle.puzzleEntities.filter(e => e.isPreset === 'sand_mound');
          expect(mounds.length).toBe(2);
          const nonMoundSol = solvePuzzle(
            puzzle.startItems,
            puzzle.puzzleEntities.filter(e => e.isPreset !== 'sand_mound'),
            'giant_octopus',
            underwater,
            { boatOfferedItems: puzzle.boatOfferedItems, boatTradeMap: puzzle.boatTradeMap }
          );
          expect(nonMoundSol).not.toBeNull();
          if (targetSteps >= 6) {
            const clams = puzzle.puzzleEntities.filter(e => e.id.startsWith('clam_'));
            expect(clams.length).toBeGreaterThanOrEqual(2);
            const allReqs = new Set(puzzle.puzzleEntities.flatMap(e => e.requires || []));
            const realClam = clams.some(c => c.reward && allReqs.has(c.reward));
            const trapOrDecoyClam = clams.some(
              c =>
                !c.reward ||
                !allReqs.has(c.reward) ||
                (c.requires.length >= 2 && ((c.rewardCount || 1) === 6 || (c.rewardCount || 1) === 1))
            );
            expect(realClam).toBe(true);
            expect(trapOrDecoyClam).toBe(true);
          }

          if (targetSteps >= 7) {
            const gleamingSet = new Set(['pearl', 'gem', 'abyssal_pearl', 'trident']);
            const mermaid3 = puzzle.puzzleEntities.find(e => e.id === 'mermaid_3');
            const mermaidRelicReqs = (mermaid3?.requires || []).filter(r => gleamingSet.has(r));
            expect(mermaidRelicReqs.length).toBe(1);
            expect(mermaid3?.requires).not.toContain('anchor_key');
            expect(mermaid3?.requires).not.toContain('shell');
          }

          const airCheck = verifyUnderwaterAirSolvability(underwater, puzzle);
          expect(airCheck.unreachableEntities).toEqual([]);
          expect(airCheck.solvable).toBe(true);
      }
    });
  });

  describe('Pure Underwater Helpers (src/logic/underwater.ts)', () => {
    it('charges 1 air for 0-3 items and 1 + (items - 3) air for 4+ items, marks >= 4 heavy, and scales duration', () => {
      const underwater = LEVEL_REGISTRY.underwater;
      expect(getUnderwaterAirCost([])).toBe(1);
      expect(getUnderwaterAirCost(['fish', 'pearl', 'comb'])).toBe(1);
      expect(getUnderwaterAirCost(['mermaid_voice', 'mermaid_voice', 'mermaid_voice'])).toBe(1);
      expect(getUnderwaterAirCost(['pearl', 'shell', 'comb', 'mirror'])).toBe(2);
      expect(getUnderwaterAirCost(['fish', 'fish', 'pearl', 'pearl', 'comb', 'comb', 'starfish', 'gem'])).toBe(6);

      expect(isHeavyDivingLoad(underwater, ['fish', 'pearl', 'comb'], false)).toBe(false);
      expect(isHeavyDivingLoad(underwater, ['fish', 'fish', 'pearl', 'comb'], false)).toBe(true);
      expect(isHeavyDivingLoad(underwater, ['fish', 'fish', 'pearl', 'comb'], true)).toBe(false);

      expect(getUnderwaterMoveDurationMs(500, false)).toBe(500);
      expect(getUnderwaterMoveDurationMs(500, true)).toBe(
        Math.round(500 * UNDERWATER_FULL_BAG_SPEED_MULTIPLIER)
      );
    });

    it('keeps 0-1 items unchanged, floats dropped non-fish in open ocean bounds in underwater, and discards dropped fish', () => {
      expect(resolveOutOfAirDrop([], null, { x: 50, y: 40 }, 100)).toEqual({
        nextInventory: [],
        droppedFloatingItems: [],
        discardedFishCount: 0
      });

      expect(resolveOutOfAirDrop(['pearl'], null, { x: 50, y: 40 }, 100)).toEqual({
        nextInventory: ['pearl'],
        droppedFloatingItems: [],
        discardedFishCount: 0
      });

      const underwaterBounds = getOutOfAirDropBounds(LEVEL_REGISTRY.underwater);
      expect(underwaterBounds).toEqual({ min: 24, max: 88 });
      const multi = resolveOutOfAirDrop(
        ['comb', 'fish', 'blowfish', 'mermaid_voice', 'pearl'],
        'comb',
        { x: 50, y: 60 },
        1000,
        underwaterBounds,
        { sinkToSeabed: true }
      );
      expect(multi.nextInventory).toEqual(['comb']);
      expect(multi.discardedFishCount).toBe(2);
      expect(multi.droppedFloatingItems).toHaveLength(2);
      const droppedVoice = multi.droppedFloatingItems.find(d => d.id === 'mermaid_voice');
      const droppedPearl = multi.droppedFloatingItems.find(d => d.id === 'pearl');
      expect(droppedVoice?.isFloating).toBe(true);
      expect(droppedVoice?.y).toBeGreaterThanOrEqual(24);
      expect(droppedVoice?.y).toBeLessThanOrEqual(88);
      expect(droppedPearl?.isFloating).toBe(false);
      expect(droppedPearl?.isSunken).toBe(true);
      expect(droppedPearl?.y).toBeGreaterThanOrEqual(91);
    });

    it('evaluates timing-ring fishing catch windows accurately across tiers', () => {
      expect(evaluateFishingCatch(0.5, 'fish')).toEqual({ caught: true, quality: 'perfect' });
      expect(evaluateFishingCatch(0.65, 'fish')).toEqual({ caught: true, quality: 'good' });
      expect(evaluateFishingCatch(0.95, 'fish')).toEqual({ caught: false, quality: 'miss' });

      // Blowfish has tighter window than regular fish, and Merman form widens the catch window
      expect(evaluateFishingCatch(0.68, 'fish').caught).toBe(true);
      expect(evaluateFishingCatch(0.68, 'blowfish').caught).toBe(false);
      expect(evaluateFishingCatch(0.68, 'blowfish', true).caught).toBe(true);
    });

    it('expands murky visibility with 1-3 held Lanternfish and wild passing Lanternfish, and treats Sea Witch & Captain Chest as murky when distant', () => {
      const underwaterLevel = LEVEL_REGISTRY.underwater;
      const shipwreckLevel = LEVEL_REGISTRY.shipwreck;
      const heroPos = { x: 50, y: 20 };

      expect(getHeldLanternfishLightCount([])).toBe(0);
      expect(getHeldLanternfishLightCount(['blowfish'])).toBe(1);
      expect(getHeldLanternfishLightCount(['blowfish', 'blowfish', 'blowfish', 'blowfish'])).toBe(3);
      expect(getUnderwaterInspectRadius([])).toBe(22);
      expect(getUnderwaterInspectRadius(['blowfish', 'blowfish'])).toBe(46);
      expect(getUnderwaterInspectRadius(['blowfish', 'blowfish', 'blowfish', 'blowfish'])).toBe(58);

      // Sea Witch & Captain's Chest are murky when distant and unlit; Giant Octopus is always clear
      expect(isEntityMurkyFar(underwaterLevel, { id: 'sea_witch' }, { x: 50, y: 58 }, heroPos)).toBe(true);
      expect(isEntityMurkyFar(underwaterLevel, { id: 'giant_octopus' }, { x: 72, y: 90 }, heroPos)).toBe(false);
      expect(isEntityMurkyFar(shipwreckLevel, { id: 'captains_chest' }, { x: 81, y: 23 }, { x: 11, y: 69 })).toBe(true);

      // Carrying 2 Lanternfish illuminates the Sea Witch at distance 38 (<= 46)
      expect(
        isEntityMurkyFar(underwaterLevel, { id: 'sea_witch' }, { x: 50, y: 58 }, heroPos, {
          inventory: ['blowfish', 'blowfish']
        })
      ).toBe(false);

      // A wild passing Lanternfish illuminates a nearby seabed entity inside its circular sphere,
      // but NOT an entity far below it vertically on the stretched 3.5-screen map
      expect(
        isEntityMurkyFar(underwaterLevel, { id: 'octopus_1' }, { x: 68, y: 82 }, heroPos, {
          inventory: [],
          wildLightSources: [{ x: 60, y: 80 }]
        })
      ).toBe(false);

      expect(
        isEntityMurkyFar(underwaterLevel, { id: 'sunken_vault' }, { x: 50, y: 95 }, heroPos, {
          inventory: [],
          wildLightSources: [{ x: 50, y: 80 }]
        })
      ).toBe(true);

      expect(
        isEntityMurkyFar(underwaterLevel, { id: 'giant_octopus' }, { x: 50, y: 95 }, heroPos, {
          inventory: [],
          wildLightSources: [{ x: 50, y: 93 }]
        })
      ).toBe(false);

      // Zone 3 tight murky radius (13): entity at dist 16 is murky unlit, revealed with 1 Lanternfish (radius 25)
      expect(
        isEntityMurkyFar(underwaterLevel, { id: 'clam_0' }, { x: 66, y: 80 }, { x: 50, y: 80 }, { inventory: [] })
      ).toBe(true);
      expect(
        isEntityMurkyFar(underwaterLevel, { id: 'clam_0' }, { x: 66, y: 80 }, { x: 50, y: 80 }, { inventory: ['blowfish'] })
      ).toBe(false);
      expect(
        isEntityMurkyFar(underwaterLevel, { id: 'preset_sand_mound_0', isPreset: 'sand_mound' }, { x: 66, y: 92 }, { x: 50, y: 92 }, { inventory: [] })
      ).toBe(true);

      // Lanternfish light sphere fades out in sunlit surface waters and glows at full strength in the murky depths
      expect(getLanternfishGlowOpacity(underwaterLevel, { x: 50, y: 14 })).toBe(0);
      expect(getLanternfishGlowOpacity(underwaterLevel, { x: 50, y: 30 })).toBeLessThanOrEqual(0.15);
      expect(getLanternfishGlowOpacity(underwaterLevel, { x: 50, y: 80 })).toBe(1);
      expect(getLanternfishGlowOpacity(shipwreckLevel, { x: 80, y: 20 })).toBe(0);
      expect(getLanternfishGlowOpacity(shipwreckLevel, { x: 40, y: 60 })).toBe(1);
    });

    it('makes catching fish easier when transformed into a Merman', () => {
      const deepFish = {
        id: 99,
        type: 'blowfish',
        y: 80,
        isRight: true,
        speed: 10,
        spawnTime: 1000,
        startX: 10,
        endX: 110,
        isSpooked: false,
        spookCount: 0
      };
      const posAt6s = getSchoolFishPosition(deepFish, 6000);
      expect(posAt6s.y).toBeGreaterThan(75); // Deep Lanternfish stays in deep waters

      const heroAtMediumDist = { x: posAt6s.x - 11, y: posAt6s.y };
      expect(canDirectGrabFish(deepFish, heroAtMediumDist, 6000, false)).toBe(false);
      expect(canDirectGrabFish(deepFish, heroAtMediumDist, 6000, true)).toBe(true);

      const interceptClick = { x: posAt6s.x + 9.0, y: posAt6s.y };
      expect(findInterceptedFish([deepFish], interceptClick, 6000, false)).toBeNull();
      expect(findInterceptedFish([deepFish], interceptClick, 6000, true)?.id).toBe(99);

      const trailingClick = { x: posAt6s.x - 15, y: posAt6s.y };
      expect(shouldSpookFishFromPoint(deepFish, trailingClick, 6000, false)).toBe(true);
      expect(shouldSpookFishFromPoint(deepFish, trailingClick, 6000, true)).toBe(false);
    });

    it('tracks live school fish coordinates, spooks distant fish with vertical dodges, and intercepts led ambush clicks', () => {
      const baseFish = {
        id: 42,
        type: 'blowfish',
        y: 50,
        isRight: true,
        speed: 10,
        spawnTime: 1000,
        startX: 10,
        endX: 110,
        isSpooked: false,
        spookCount: 0
      };

      const basePos = getSchoolFishPosition(baseFish, 6000);
      expect(basePos.x).toBe(60);
      expect(basePos.y).toBeCloseTo(55, 5);

      const spooked = createSpookedFishState(baseFish, 6000);
      expect(spooked.isSpooked).toBe(true);
      expect(spooked.spookCount).toBe(1);
      expect(spooked.startX).toBe(60);
      expect(spooked.speed).toBeLessThan(4);
      expect(spooked.dodgeFromY).toBeCloseTo(55, 2);
      expect(spooked.y).not.toBe(50);

      // Lead ahead of baseFish at t = 6000 (fish is at x = 60, y = 55) -> matches within arrival window
      expect(findInterceptedFish([baseFish], { x: 62, y: 50 }, 6000)?.id).toBe(42);
      expect(findInterceptedFish([baseFish], { x: 88, y: 50 }, 6000)).toBeNull();

      // Chasing from behind (x = 50 while fish is at x = 60 going right) spooks; leading ahead (x = 68) does not
      expect(shouldSpookFishFromPoint(baseFish, { x: 50, y: 50 }, 6000)).toBe(true);
      expect(shouldSpookFishFromPoint(baseFish, { x: 68, y: 50 }, 6000)).toBe(false);
      // Already-spooked fish is not re-spooked endlessly on plain movement
      expect(shouldSpookFishFromPoint(spooked, { x: 55, y: spooked.y }, 6100)).toBe(false);

      // Goldfish dart pattern pauses during the first 50% of each cycle (constant x)
      const dartFish = {
        id: 43,
        type: 'gold_fish',
        y: 40,
        isRight: true,
        speed: 9.6, // 4 cycles of 2400ms
        spawnTime: 0,
        startX: 0,
        endX: 100,
        isSpooked: false,
        spookCount: 0
      };
      expect(getSchoolFishPosition(dartFish, 240).x).toBe(0);
      expect(getSchoolFishPosition(dartFish, 960).x).toBe(0);
      expect(getSchoolFishPosition(dartFish, 2400).x).toBeCloseTo(25, 5);

      // Close-range direct grab gating & reach radius helper
      expect(getDirectGrabRadius('fish', false)).toBe(12);
      expect(getDirectGrabRadius('blowfish', false)).toBe(8);
      expect(getDirectGrabRadius('blowfish', true)).toBeGreaterThan(getDirectGrabRadius('blowfish', false));
      expect(canDirectGrabFish(baseFish, { x: 55, y: 52 }, 6000)).toBe(true);
      expect(canDirectGrabFish(baseFish, { x: 20, y: 52 }, 6000)).toBe(false);

      // Expired fish detection & frozen post-arrival vertical position (prevents offscreen bobbing)
      expect(isSchoolFishExpired(baseFish, 11000, 0)).toBe(true);
      expect(isSchoolFishExpired(baseFish, 11100, 200)).toBe(false);
      expect(isSchoolFishExpired(baseFish, 11200, 200)).toBe(true);
      expect(getSchoolFishPosition(baseFish, 15000)).toEqual(getSchoolFishPosition(baseFish, 11000));
    });
  });

  describe('OutOfAirModal, AirIndicator, FishingCatchOverlay & SunkenVaultSVG', () => {
    it('requires selecting 1 item when holding multiple items and shows fish/float/sink status', () => {
      const onConfirmKeep = vi.fn();
      render(
        <OutOfAirModal
          items={['comb', 'fish', 'mermaid_voice', 'pearl']}
          level={LEVEL_REGISTRY.underwater}
          dict={STRINGS.en}
          lang="en"
          onConfirmKeep={onConfirmKeep}
        />
      );

      const confirmBtn = screen.getByTestId('out-of-air-confirm');
      expect(confirmBtn.disabled).toBe(true);

      fireEvent.click(screen.getByTestId('out-of-air-item-comb'));
      expect(confirmBtn.disabled).toBe(false);
      expect(screen.getByText(`✓ ${STRINGS.en.outOfAirKeepBadge}`)).toBeDefined();
      expect(screen.getByText(`💨 ${STRINGS.en.outOfAirFishGone}`)).toBeDefined();
      expect(screen.getByText(`🫧 ${STRINGS.en.outOfAirDropFloat}`)).toBeDefined();
      expect(screen.getByText(`⚓ ${STRINGS.en.outOfAirDropSink}`)).toBeDefined();

      fireEvent.click(confirmBtn);
      expect(onConfirmKeep).toHaveBeenCalledWith('comb');
    });

    it('allows immediate confirmation in OutOfAirModal when holding 0 or 1 item (with RTL support)', () => {
      const onConfirmSingle = vi.fn();
      const { rerender } = render(
        <OutOfAirModal
          items={['pearl']}
          level={LEVEL_REGISTRY.underwater}
          dict={STRINGS.he}
          lang="he"
          onConfirmKeep={onConfirmSingle}
        />
      );
      expect(screen.getByTestId('out-of-air-modal').getAttribute('dir')).toBe('rtl');
      const confirmBtn = screen.getByTestId('out-of-air-confirm');
      expect(confirmBtn.disabled).toBe(false);
      fireEvent.click(confirmBtn);
      expect(onConfirmSingle).toHaveBeenCalledWith('pearl');

      const onConfirmEmpty = vi.fn();
      rerender(
        <OutOfAirModal
          items={[]}
          level={LEVEL_REGISTRY.underwater}
          dict={STRINGS.en}
          lang="en"
          onConfirmKeep={onConfirmEmpty}
        />
      );
      expect(screen.getByText(STRINGS.en.outOfAirEmpty)).toBeDefined();
      fireEvent.click(screen.getByTestId('out-of-air-confirm'));
      expect(onConfirmEmpty).toHaveBeenCalledWith(null);
    });

    it('renders non-emoji AirIndicator progressbar gauge and heavy backpack cost badge', () => {
      const { rerender } = render(
        <AirIndicator
          air={12}
          level={LEVEL_REGISTRY.underwater}
          isTransformed={false}
          isHeavy={true}
          airCost={5}
          onSwimToSurface={() => {}}
        />
      );
      expect(screen.getByTestId('air-indicator').querySelector('svg')).toBeNull();
      expect(screen.getByRole('progressbar')).toBeDefined();
      expect(screen.getByRole('progressbar').contains(screen.getByTestId('air-count-badge'))).toBe(true);
      expect(screen.getByTestId('air-gauge-fill')).toBeDefined();
      expect(screen.getByTestId('air-count-badge').textContent).toBe('12/20');
      expect(screen.getByTestId('heavy-air-badge').textContent).toContain('-5');

      rerender(
        <AirIndicator
          air={12}
          level={LEVEL_REGISTRY.underwater}
          isTransformed={false}
          isHeavy={false}
          airCost={1}
          onSwimToSurface={() => {}}
        />
      );
      expect(screen.queryByTestId('heavy-air-badge')).toBeNull();
    });

    it('animates AirIndicator out on transform and back in on revert, and supports 6 clams + greedy bundle traps on Expert', () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const underwater = LEVEL_REGISTRY.underwater;

      const expertA = generateUnderwaterPuzzle(underwater, 8, 6, 'expert-variety-a');
      const expertB = generateUnderwaterPuzzle(underwater, 8, 6, 'expert-variety-b');
      expect(expertA).not.toBeNull();
      expect(expertB).not.toBeNull();
      expect(expertA.puzzleEntities.filter(e => e.id.startsWith('clam_')).length).toBe(6);
      const hasGreedyBundleTrap = expertA.puzzleEntities.some(
        e => (e.requires || []).length === 2 && e.reward === 'doubloon' && e.rewardCount === 6
      );
      expect(hasGreedyBundleTrap).toBe(true);

      const coordsA = expertA.puzzleEntities.filter(e => e.zone === 3 && !e.isGoal).map(e => `${e.x},${e.y}`).join('|');
      const coordsB = expertB.puzzleEntities.filter(e => e.zone === 3 && !e.isGoal).map(e => `${e.x},${e.y}`).join('|');
      expect(coordsA).not.toBe(coordsB);

      const { rerender } = render(
        <AirIndicator
          air={18}
          level={underwater}
          isTransformed={false}
          isHeavy={false}
          onSwimToSurface={() => {}}
        />
      );
      expect(screen.getByTestId('air-indicator').getAttribute('data-air-transition')).toBe('idle');

      rerender(
        <AirIndicator
          air={18}
          level={underwater}
          isTransformed={true}
          isHeavy={false}
          onSwimToSurface={() => {}}
        />
      );
      expect(screen.getByTestId('air-indicator').getAttribute('data-air-transition')).toBe('disappearing');
      act(() => {
        vi.advanceTimersByTime(900);
      });
      expect(screen.queryByTestId('air-indicator')).toBeNull();

      rerender(
        <AirIndicator
          air={20}
          level={underwater}
          isTransformed={false}
          isHeavy={false}
          onSwimToSurface={() => {}}
        />
      );
      expect(screen.getByTestId('air-indicator').getAttribute('data-air-transition')).toBe('appearing');
      act(() => {
        vi.advanceTimersByTime(900);
      });
      expect(screen.getByTestId('air-indicator').getAttribute('data-air-transition')).toBe('idle');
      vi.useRealTimers();
    });

    it('renders GiantOctopusBreachSVG, SeabedSandMoundSVG, and legacy SunkenVaultSVG cleanly', () => {
      const { rerender } = render(
        <GiantOctopusBreachSVG emoji="🐙" isDefeated={false} isMurkyFar={true} />
      );
      expect(screen.getByTestId('giant-octopus')).toBeDefined();
      expect(screen.getByTestId('giant-octopus').querySelector('svg')).not.toBeNull();
      const breachClip = screen.getByTestId('shipwreck-breach-clip');
      expect(breachClip.className).toContain('overflow-hidden');
      expect(breachClip.className).toContain('top-[-25%]');
      expect(breachClip.className).toContain('w-[100%]');
      expect(screen.getByText('🐙')).toBeDefined();

      rerender(<SeabedSandMoundSVG rewardId="doubloon" rewardEmoji="🪙" isMurkyFar={true} />);
      const moundEl = screen.getByTestId('seabed-sand-mound');
      expect(moundEl).toBeDefined();
      expect(screen.queryByText('?')).toBeNull();
      expect(moundEl.querySelector('svg')).not.toBeNull();
      expect(moundEl.querySelector('svg text, svg [data-sprite-id]')).not.toBeNull();

      rerender(
        <GiantClamSVG rewardId="doubloon" rewardEmoji="🪙" rewardCount={4} isDefeated={false} isBuried={false} isMurkyFar={false} />
      );
      expect(screen.getByTestId('clam-reward-count-badge').textContent).toBe('x4');

      rerender(
        <SunkenVaultSVG reqEmojis={['⚪', '⭐']} isDefeated={true} isMurkyFar={false} />
      );
      expect(screen.getByTestId('sunken-vault')).toBeDefined();
      expect(screen.getByText('👑')).toBeDefined();
    });

    it('hides rewardCount xN multiplier on closed Giant Clams and buried diggers while showing only ?', () => {
      const clamEnt = {
        id: 'clam_0',
        name: 'Giant Clam',
        emoji: '🐚',
        requires: ['blowfish'],
        reqType: 'OR',
        reward: 'doubloon',
        rewardCount: 4,
        x: 38,
        y: 94,
        zone: 3
      };
      const uwPuzzle = { puzzleEntities: [clamEnt], goalEntityId: 'giant_octopus', startItems: [], solution: [], steps: 1 };

      const { rerender } = render(
        <GameEntity
          ent={clamEnt}
          puzzle={uwPuzzle}
          level={LEVEL_REGISTRY.underwater}
          defeated={[]}
          alertEntityId={null}
          alertReason={null}
          selectedEntityId="clam_0"
          animatingEntities={[]}
          buriedEntities={['clam_0']}
          inkFogEntities={new Set()}
          unlockedZones={[1, 2, 3]}
          visibleEntitiesSet={null}
          wallSegments={[]}
          displayPlayerPos={{ x: 38, y: 94 }}
          breakingRockIds={{}}
          inventory={['blowfish']}
          isTransformed={true}
          hasDeepTreasure={false}
          handleInteract={() => {}}
          dict={STRINGS.en}
        />
      );
      expect(screen.queryByText('x4')).toBeNull();
      expect(screen.getAllByText('❓').length).toBeGreaterThanOrEqual(1);

      rerender(
        <GameEntity
          ent={clamEnt}
          puzzle={uwPuzzle}
          level={LEVEL_REGISTRY.underwater}
          defeated={[]}
          alertEntityId={null}
          alertReason={null}
          selectedEntityId="clam_0"
          animatingEntities={[]}
          buriedEntities={[]}
          inkFogEntities={new Set()}
          unlockedZones={[1, 2, 3]}
          visibleEntitiesSet={null}
          wallSegments={[]}
          displayPlayerPos={{ x: 38, y: 94 }}
          breakingRockIds={{}}
          inventory={['blowfish']}
          isTransformed={true}
          hasDeepTreasure={false}
          handleInteract={() => {}}
          dict={STRINGS.en}
        />
      );
      expect(screen.getAllByText('x4').length).toBeGreaterThanOrEqual(1);

      const diggerEnt = {
        id: 'dog_1',
        name: 'Hound',
        emoji: '🐶',
        requires: ['bone'],
        reqType: 'OR',
        reward: 'gold',
        rewardCount: 3,
        x: 50,
        y: 50,
        zone: 1
      };
      rerender(
        <GameEntity
          ent={diggerEnt}
          puzzle={{ puzzleEntities: [diggerEnt], goalEntityId: 'troll', startItems: [], solution: [], steps: 1 }}
          level={LEVEL_REGISTRY.river_crossing}
          defeated={[]}
          alertEntityId={null}
          alertReason={null}
          selectedEntityId="dog_1"
          animatingEntities={[]}
          buriedEntities={['dog_1']}
          inkFogEntities={new Set()}
          unlockedZones={[1]}
          visibleEntitiesSet={null}
          wallSegments={[]}
          displayPlayerPos={{ x: 50, y: 50 }}
          breakingRockIds={{}}
          inventory={['bone']}
          isTransformed={false}
          hasDeepTreasure={false}
          handleInteract={() => {}}
          dict={STRINGS.en}
        />
      );
      expect(screen.queryByText('x3')).toBeNull();
      expect(screen.getByText('❓')).toBeDefined();
    });

    it('resolves FishingCatchOverlay as caught when tapped inside golden target timing window', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const onResolve = vi.fn();
      render(
        <FishingCatchOverlay
          fishType="fish"
          fishEmoji="🐟"
          fishName="Fish"
          dict={STRINGS.en}
          lang="en"
          onResolve={onResolve}
        />
      );

      // FISHING_CATCH_CONFIG.fish.durationMs = 1800 -> center is 900ms
      await act(async () => {
        vi.advanceTimersByTime(900);
      });

      await act(async () => {
        fireEvent.click(screen.getByTestId('fishing-catch-button'));
      });

      expect(screen.getByText(`✓ ${STRINGS.en.fishingCaught}`)).toBeDefined();

      await act(async () => {
        vi.advanceTimersByTime(250);
      });

      expect(onResolve).toHaveBeenCalledWith(true);
    });

    it('renders SeaWitchSVG floating in water with glow and sparkles (no cauldron or arch) and cast fx', () => {
      const { rerender } = render(
        <SeaWitchSVG isTransformed={false} isCastingMagic={false} />
      );
      const witchRoot = screen.getByTestId('sea-witch-grotto');
      expect(witchRoot).toBeDefined();
      expect(screen.getByTestId('sea-witch-sparkles')).toBeDefined();
      const auraSvg = witchRoot.querySelector('svg[aria-hidden="true"]');
      expect(auraSvg).not.toBeNull();
      expect(auraSvg.querySelector('path')).toBeNull();
      expect(auraSvg.querySelector('ellipse')).toBeNull();
      expect(screen.queryByTestId('witch-cast-fx')).toBeNull();

      rerender(<SeaWitchSVG isTransformed={false} isCastingMagic={true} />);
      expect(screen.getByTestId('witch-cast-fx')).toBeDefined();
    });

    it('shows face exhaling emoji while refilling air after drowning and scales surface swim duration smoothly', () => {
      expect(
        getAquaticHeroFace({
          isDrowning: true,
          isRefillingAir: true,
          isTransformed: false,
          isInventoryFullAlert: false,
          isSubmerged: false
        })
      ).toBe('😵');

      expect(
        getAquaticHeroFace({
          isDrowning: false,
          isRefillingAir: true,
          isTransformed: false,
          isInventoryFullAlert: false,
          isSubmerged: false
        })
      ).toBe('😮‍💨');

      expect(
        getAquaticHeroFace({
          isDrowning: false,
          isRefillingAir: false,
          isTransformed: false,
          isInventoryFullAlert: false,
          isSubmerged: false
        })
      ).toBe('🤠');

      const underwater = LEVEL_REGISTRY.underwater;
      const shallowMs = getSurfaceSwimDurationMs(underwater, { x: 50, y: 24 }, { x: 50, y: 14 }, [], false);
      const deepMs = getSurfaceSwimDurationMs(underwater, { x: 50, y: 63 }, { x: 50, y: 14 }, [], false);
      const heavyDeepMs = getSurfaceSwimDurationMs(
        underwater,
        { x: 50, y: 63 },
        { x: 50, y: 14 },
        ['fish', 'comb', 'pearl', 'shell'],
        false,
        true
      );

      expect(shallowMs).toBeGreaterThanOrEqual(SURFACE_SWIM_MIN_MS);
      expect(deepMs).toBeGreaterThan(shallowMs);
      expect(deepMs).toBeLessThanOrEqual(SURFACE_SWIM_MAX_MS);
      expect(heavyDeepMs).toBeLessThanOrEqual(SURFACE_SWIM_HEAVY_CAP_MS);
      expect(heavyDeepMs).toBeGreaterThanOrEqual(deepMs);
    });

    it('keeps hero lantern glow and reach cue inside hero-bob-wrapper and renders distinct fish miss indicators', () => {
      const { rerender } = render(
        <Hero
          playerVisualX={50}
          playerVisualY={70}
          playerRotation={0}
          playerScale="scale-100"
          playerFilter=""
          playerZ={160}
          playerTransition="ease-out"
          isTransformed={false}
          isSubmerged={true}
          isDrowning={false}
          heroFace="🤿"
          level={LEVEL_REGISTRY.underwater}
          isAnimatingLoot={false}
          lanternfishLightCount={1}
          fishReachCue={{ id: 1, radiusCqw: 12 }}
        />
      );

      const bobWrapper = screen.getByTestId('hero-bob-wrapper');
      expect(bobWrapper.className).toContain('animate-bob');
      expect(bobWrapper.contains(screen.getByTestId('hero-lantern-glow'))).toBe(true);
      expect(bobWrapper.contains(screen.getByTestId('hero-reach-cue'))).toBe(true);

      rerender(<ClickIndicator indicator={{ id: 1, x: 40, y: 50, isValid: false, kind: 'fish_whiff' }} />);
      expect(screen.getByTestId('fish-whiff-indicator')).toBeDefined();

      rerender(<ClickIndicator indicator={{ id: 2, x: 40, y: 50, isValid: false, kind: 'fish_spook', flipX: false }} />);
      const spookElLeft = screen.getByTestId('fish-spook-indicator');
      expect(spookElLeft).toBeDefined();
      expect(spookElLeft.querySelector('span').style.transform).toBe('scaleX(1)');

      rerender(<ClickIndicator indicator={{ id: 3, x: 40, y: 50, isValid: false, kind: 'fish_spook', flipX: true }} />);
      const spookElRight = screen.getByTestId('fish-spook-indicator');
      expect(spookElRight.querySelector('span').style.transform).toBe('scaleX(-1)');
    });
  });

});
