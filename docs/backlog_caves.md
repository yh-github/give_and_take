# Caves: Ideas to Brainstorm

## A real "hidden passage" feel in The Abyssal Descent

**Status:** open, to brainstorm. Nothing is decided.

**What happened.** Until December 2026 a lighting bug covered every row of rocks with a rectangle of darkness, so a
rock barrier could only be seen by clicking on it. In the deep cave, where some barriers are off to the *side* of a
tunnel, this had an accidental upside: finding one felt like discovering a secret passage. With the bug fixed
(rocks are lit on the side facing the torch), the side barriers are simply visible.

**Goal.** Bring that feeling back on purpose: the player suspects, searches, and is rewarded for looking.

**What it should respect**
- **Fair:** there is always a visible clue. The old bug gave none, and it hid ordinary rocks as well.
- **Chosen, not everywhere:** only some side passages are secret. Barriers on the main route stay plainly visible.
- **Solvable:** the solver and hints must know about secret passages; a puzzle may not depend on an unmarked guess
  unless the difficulty says so.
- **Text-free**, like the rest of the game, and playable on a phone (no hover, no tiny targets).
- **Intentional light:** use the lighting as it is, and do not re-break rock shading to hide things.

**Starting points for the brainstorm**
1. **Disguised wall:** the barrier is drawn as cave wall, with a hairline crack or a slightly different stone. It turns
   into rocks once noticed (tapped, or approached closely).
2. **Raking light:** the seam only shows when the torch is beside it, because the light catches its edge. The gliding
   torch already makes this possible: the player sees it flash by while walking.
3. **Air and dust:** the torch flame leans, or dust drifts, near a hidden opening.
4. **Light from behind:** a faint glow or glint leaks through the gaps from the room beyond.
5. **Creature clues:** a bat flies out of a "wall", or a mole's tracks end at it.
6. **Knock to check:** tapping a wall answers with a dull or a hollow thud (with a visual cue as well as sound).
7. **Braziers as keys:** lighting the right brazier reveals the outline from a second angle.

**Questions to settle**
- Is the secret optional (bonus loot, shortcut) or can the solution need it on Hard/Expert?
- Does a found passage stay marked, including after undo and in Show Solution?
- How often per level, so that players keep looking without tapping every wall?

**Where it would live:** `src/levels/deep_cave/generator.ts` and `encounters/` (placement; *Mushroom Grotto* is already
a pocket behind a side doorway), `getCaveRockSilhouettes` in `src/levels/cave_shared/components.tsx` and
`CaveDarkness.tsx` (what light shows), `src/logic/visibility.ts` (what counts as seen).
