# CritterScript

**Status: early work in progress (playable prototype).**

CritterScript is an experimental browser-based RPG for learning to code. The idea is simple: change the JavaScript that defines your pet, see the result in the game, and learn through battles and quests.

**[Play the current prototype — no download](https://robhessdev.github.io/CritterScript/)**

**Recommended for now:** For the best-tested experience, use desktop Google Chrome on a Mac. Other browsers and devices have not been fully tested.

Start directly in your browser; local development is optional. Browser edits and progress stay in that browser's storage, not a separate backup. A private window may discard them when closed. Local Chrome checks covered desktop and simulated compact layouts; Safari, Firefox, physical devices and full progression remain unverified. See the [testing notes](HANDOFF.md).

## Getting started

1. Open the prototype and try a spar with Embersnoot.
2. Follow the quests below the arena. Use the built-in code editor to change your pet and run your edits.
3. For local experimentation, download the repository and open `index.html` in a browser. A text editor can be used to modify the learner files.

The game uses HTML, CSS and JavaScript. No build step is required. Browser-editor changes are stored locally in your browser; only run code you trust.

## Public prototype preview

![Initial spar in the current public browser prototype](docs/screenshots/public-prototype/02-First-spar.png)

Read the opponent’s next move, choose a tactic, then follow the current quest. The built-in editor shows the original learner file and Save & run control.

<img src="docs/screenshots/public-prototype/03-Code-editor.png" width="420" alt="Public prototype code editor showing the original pet definition and Save & run control">

[See the welcome screen](docs/screenshots/public-prototype/01-Welcome.png). These captures show the hosted public prototype, not the unreleased M4 candidate.

## Project structure

- `index.html` — game interface
- `game-parts/` — game logic, styles and assets
- `my-embersnoot.js` — customizable pet settings
- `my-lore.js`, `my-quests.js` and `practice/` — learning and customization exercises
- `tests/` — development checks

## Current state

The prototype includes pet battles, adjustable difficulty, quests, a notebook and a built-in code editor. Development and playtesting are ongoing. Full progression, accessibility, cross-browser compatibility and real-device testing remain incomplete. It is not a finished release or a production-ready educational platform.

This is a personal, AI-assisted learning and game-development experiment. Feedback is welcome through GitHub Issues.

See the [development handoff](HANDOFF.md) for the latest recorded testing and known limitations.
