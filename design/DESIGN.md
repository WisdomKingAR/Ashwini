# ASHWINI: design system

Source of truth for values: `design/tokens.json` (copied to `mobile/src/shared/theme/tokens.json`). No raw hex, size or font name in components.

## Look
Clinical, calm, trustworthy, and light only. The app never switches to a dark theme and ignores the phone colour scheme. Screens are pure white (#FFFFFF). The style is soft and tactile, like a real clinical device: depth comes from light and shadow, never from colour tricks. Light falls from the top left.

Shadow recipe (built only by `raised()`, `inset()`, `pressed()` in `theme/elevation.ts`, from the `shadow` tokens):
- raised: a white highlight up left plus a soft dark shadow down right. Cards, secondary buttons, unselected chips, badges, hero icon discs.
- inset: a sunken well. Inputs, the segmented control track, bar tracks, the map well.
- pressed: inset plus a 1px shift down. Selected chips (teal text and a check icon), a button while held.
- primary button: vertical teal gradient (primaryTop to primaryBottom), a 1px top highlight, a raised shadow, and a flat deep fill with inset shadow when pressed.
Accessibility rule: shape plus shadow plus border, never shadow alone. Cards carry a 1px hairline (line #E3ECEF), controls a 1px input border (3 to 1 or better). Selected state is never colour alone.
No glass blur, no purple, no emoji icons, no decorative gradients other than the primary button and the hero sky.

## Colour roles (one meaning each)
- primary (teal): brand, primary action, links, focus ring.
- ready (green): accepted, capable, evidence stated.
- alert (red): declined, out of time, clock gate.
- caution (amber tint): simulated, partial evidence, unverified.
- Never carry meaning by colour alone: every status has a word or an icon, evidence uses the symbols ● ◐ ○.
- Contrast: all text pairs 4.5 to 1 or better (computed in the plan), input borders 3 to 1.

## Type
Figtree for headings, Noto Sans for body, bundled through expo-font. System font fallback. Body 16, caption 13, never below 13. Sentence case labels, no tracked capitals, no eyebrow text.

## Space and shape
8 pt scale (4, 8, 12, 16, 24, 32, 48, 64). Card radius 12, controls 10, chips fully round. One card style (white, hairline border, raised), one primary button (52 high), one secondary, one text button. No card inside a card.

## Touch and layout
44 pt minimum target, 8 pt between targets, safe areas respected, bottom tab bar 4 items (Home, Crew, Hospital, Evidence), predictable back, content max width 560 on tablets and web.

## Components (shared/ui)
Screen, Text (variants), Button (primary, secondary, quiet), Chip (selectable), Card, Badge (ready, alert, caution), EvidenceMark (● ◐ ○ with label), SimulatedChip, Banner (alert, caution, info), ListRow, EmptyState, ErrorState, Loading, Icon set (inline SVG: ambulance, heart, brain, bolt, hospital, clock, check, cross, info, map).

## Motion
Contextual, not uniform: taps 120 ms spring, enter 240 ms, exit 160 ms (exit faster than enter). Transform and opacity only. Reduce Motion on: hero shows a still pose, transitions become fades. Pause hero when the app is in the background.

## Home hero (Persuade)
A bright daylight scene: pale sky gradient, faint clouds, pale skyline layers, light grey road. The ambulance and the road share one oblique projection. The ambulance drives toward its nose (left and down on screen); road marks, buildings and clouds flow the opposite way, far layers slowest, and the wheels roll forward at the road speed. Light bar alternates red and blue with a coloured glow, body bobs, the scene tilts with the phone (expo-sensors) with touch drag as fallback. Headline: "Send the ambulance where care is ready". One sentence. Two buttons: Try the crew screen, See the evidence. A visible Simulated chip.

## Do not
Emoji as icons, gradients as decoration, shadow as the only edge, more than one idea per screen, invented numbers.
