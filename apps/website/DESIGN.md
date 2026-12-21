---
name: Vectalon
description: Shared development workflows for coding agents over MCP.
colors:
  primary: "#2B52E6"
  surface: "#FFFFFF"
  inset: "#F5F6F9"
  ink: "#15171E"
  muted: "#545B6B"
  line: "#E0E3EA"
  dark-primary: "#96B8FF"
  dark-surface: "#101115"
  dark-panel: "#191B21"
  dark-ink: "#F2F6FF"
  dark-line: "#353944"
typography:
  display:
    fontFamily: "Inter Variable, sans-serif"
    fontSize: "5.3rem"
    fontWeight: 650
    lineHeight: 1.04
    letterSpacing: "-0.04em"
  body:
    fontFamily: "Inter Variable, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.75
  control:
    fontFamily: "Inter Variable, sans-serif"
    fontSize: "15px"
    fontWeight: 550
rounded:
  field: "7px"
  button: "9px"
  node: "12px"
  panel: "16px"
spacing:
  action-gap: "12px"
  toolbar: "24px"
  editor: "56px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.button}"
    padding: "0 21px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.button}"
  field:
    rounded: "{rounded.field}"
    padding: "10px 12px"
  node:
    rounded: "{rounded.node}"
    backgroundColor: "{colors.surface}"
  view-switch:
    textColor: "{colors.primary}"
---

# Vectalon design system

## Overview

**Creative North Star: "Follow the change"**

A developer should be able to trace a change from issue to merge and see who makes each decision. The homepage pairs an interactive example with an editable workflow and sample review evidence.

The same layout principles carry through the operator console and setup guides. Leave space around the task, keep controls near their effects and label the source of each result.

**Key Characteristics:**
- Neutral surfaces with cobalt actions
- Connected workflow steps
- Separate views for guidance and evidence

## Colors

Cobalt marks the hero emphasis, primary actions and selection. Use white type on cobalt. In dark mode use pale blue controls with deep navy text (#091836) over graphite. Keep the original light and dark Vectalon logo assets.

**The Selection Rule.** Mark the current step with an outline and tint. Show completion with a check mark so status remains readable without color.

## Typography

Inter Variable carries headings, navigation and controls. Scale the hero from 2rem to 5.3rem on desktop and switch to 8.65vw on mobile. Keep guide copy at 17px, workflow labels at 14px and code blocks at 13px. Reserve monospace for code, revisions and data.

## Layout

Center the workspace at 92% width up to 1120px. Keep the builder settings beside instructions until 840px, then stack them. At 760px turn the workflow vertical and preserve the parallel branches. Keep guide text within the 48rem article.

## Elevation & Depth

Thin outlines separate panels. Use the shared shadow `0 2px 3px #11193312, 0 5px 8px #11193306` for the workspace and graph nodes. Give the active node a small blue shadow. Use dots only on the graph canvas.

## Shapes

Use 7px field corners, 9px action corners, 12px workflow nodes and 16px outer panels. Circular playback controls and check marks distinguish actions and state from content.

## Components

### Buttons and fields

Pair the 48px primary action with an outlined secondary action. Keep field labels visible above the input and validation next to the draft.

### Navigation

Use the shared wordmark and theme switch. Keep operator destinations accessible by horizontal scrolling on small screens.

### Workflow studio

Workflow, Builder and Evidence share a view switch. Trace connections over 1.4 seconds. Only advance steps after the visitor starts playback. Keep pause and manual navigation available. The verification chart uses a separate 0.8 second reveal. Disable both entrance effects for reduced motion.

## Do's and Don'ts

### Do:
- Label examples and identify measured results.
- Show CI and human approval as separate gates.
- Preserve keyboard access and visible focus.

### Don't:
- Treat an agent instruction as proof that a check passed.
- Present refresh times as model performance.
