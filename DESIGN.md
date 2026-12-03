# DESIGN.md — Script Studio (Vietnamese TTS script workspace)

## Character
A quiet, focused writing-and-audio studio. Content (the script) is the hero; chrome stays out of the way.
Reference feel: Linear / Raycast density, with a calm editorial writing surface. Not a "SaaS dashboard".

## Hard bans (these make it look AI-generated)
- No gradients anywhere (including progress bars).
- No backdrop-filter / glassmorphism / blur.
- No colored glows, no box-shadow glow, no pulse animations, no transform: scale on hover/active.
- No indigo/violet/purple. No emoji as icons.
- No nested cards (card inside card inside modal). Use dividers and spacing instead.
- No translucent tinted pills with 1px tinted border. Badges are plain text or a flat neutral chip.
- No inline style="" for visual styling; use classes and tokens.

## Color tokens (dark only)
--bg-base:      #121211   app background
--bg-surface:   #191918   panels (sidebar, assistant panel)
--bg-raised:    #222221   inputs, hovered rows, modals
--border:       #2e2e2c
--border-strong:#3d3d3a
--text:         #ecebe7
--text-muted:   #a8a69f
--text-faint:   #77756e
--accent:       #e0a458   single accent (warm amber): primary buttons, focus ring, active word
--accent-hover: #ebb46c
--accent-ink:   #1a1409   text on accent
--success: #6fbf8b   --warning: #e0a458 (same as accent; use text+icon to distinguish)   --danger: #e5766b
Rule: one accent only. Status colors appear only as small text/icon, never as big tinted blocks.

## Typography (self-host woff2 in static/fonts/, Vietnamese subset required)
- UI: "IBM Plex Sans" 400/500/600
- Script editor + karaoke text: "Source Serif 4" 400/600, 1.15rem, line-height 1.75
- Mono (job ids, timestamps, tags like [pause]): "JetBrains Mono" or "IBM Plex Mono"
- Scale: 12 / 13 / 14 / 16 / 20 / 28. Verify Vietnamese diacritics render correctly.

## Spacing, radius, elevation
- Spacing scale (4px base): --s1 4, --s2 8, --s3 12, --s4 16, --s5 24, --s6 32.
- Radius: 6px for controls and chips, 10px for modals and dialogs only. Nothing else.
- Elevation: none on panels (use borders). Modals only: 0 12px 32px rgba(0,0,0,.5) + plain rgba(0,0,0,.6) overlay.

## Icons
Inline SVG, Lucide style (24px grid, 1.75 stroke, currentColor), in one sprite file static/icons.svg
referenced with <use>. 16px in buttons, 14px in dense rows.

## Components
- Buttons: primary (accent fill), secondary (border only), ghost (no border), danger (text only until hover). Same height 32px, 28px for dense.
- Modal: one shared shell via native <dialog>. Closes on Esc and backdrop click. Header, body, footer separated by 1px borders.
- Toast: bottom-right, replaces alert(). Confirm and prompt use a small <dialog>, not window.confirm/prompt.
- Lists (projects, voices, claims, takes, history): rows separated by dividers, hover = --bg-raised. No card per row unless selectable.
- Karaoke active word: --accent background at 20% opacity + underline. No glow, no scale.
- Focus: 2px --accent outline, offset 2px, on every interactive element.

## Behavior principles
- State must be visible: current voice, pacing preset and audio status live in the top bar at all times.
- Errors are shown where they happen (inline or toast), never swallowed to console.
- Every list has an empty state, loading state and error state with a retry action.
