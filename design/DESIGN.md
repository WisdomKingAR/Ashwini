# ASHWINI: design system

Source of truth for values: `design/tokens.json` (copied to `mobile/src/shared/theme/tokens.json`). No raw hex, size or font name in components.

## Look
Clinical, calm, trustworthy. Light theme by default, night theme follows the phone setting. The home hero is always a night road scene so the ambulance lights read.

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
8 pt scale (4, 8, 12, 16, 24, 32, 48, 64). Card radius 12, controls 10, chips fully round. One card style (surface, hairline border, no shadow in night mode), one primary button (52 high), one secondary, one text button. No card inside a card.

## Touch and layout
44 pt minimum target, 8 pt between targets, safe areas respected, bottom tab bar 4 items (Home, Crew, Hospital, Evidence), predictable back, content max width 560 on tablets and web.

## Components (shared/ui)
Screen, Text (variants), Button (primary, secondary, quiet), Chip (selectable), Card, Badge (ready, alert, caution), EvidenceMark (● ◐ ○ with label), SimulatedChip, Banner (alert, caution, info), ListRow, EmptyState, ErrorState, Loading, Icon set (inline SVG: ambulance, heart, brain, bolt, hospital, clock, check, cross, info, map).

## Motion
Contextual, not uniform: taps 120 ms spring, enter 240 ms, exit 160 ms (exit faster than enter). Transform and opacity only. Reduce Motion on: hero shows a still pose, transitions become fades. Pause hero when the app is in the background.

## Home hero (Persuade)
Layered SVG ambulance on a perspective road (RN perspective, rotateX, rotateY). Road lines scroll toward the viewer, wheels spin, light bar alternates red and blue, body bobs, two skyline layers parallax, scene tilts with the phone (expo-sensors) with touch drag as fallback. Headline: "Send the ambulance where care is ready". One sentence. Two buttons: Try the crew screen, See the evidence. A visible Simulated chip.

## Do not
Emoji as icons, gradients as decoration, shadows as hierarchy, more than one idea per screen, invented numbers.
