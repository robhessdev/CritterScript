# CritterScript

**Status: early work in progress (playable prototype).**

CritterScript is an experimental browser-based RPG for learning to code. The idea is simple: change the JavaScript that defines your pet, see the result in the game, and learn through battles and quests.

[Play the current prototype](https://robhessdev.github.io/CritterScript/)

## Getting started

1. Open the prototype and try a spar with Embersnoot.
2. Follow the quests below the arena. Use the built-in code editor to change your pet and run your edits.
3. For local experimentation, download the repository and open `index.html` in a browser. A text editor can be used to modify the learner files.

The game uses HTML, CSS and JavaScript. No build step is required. Browser-editor changes are stored locally in your browser; only run code you trust.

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
