# Veillée

A cozy pixel-art new tab for Chrome: a knight and his wolf keep watch by a campfire while you focus.

- Focus timer (Pomodoro style) with breaks, XP bar and daily goal
- Daily to-do list and a day planner (today and tomorrow)
- Site blocker during focus sessions
- Daily time limits per site, with +5 / +15 / +30 minute extensions on the block page
- The scene follows the real time of day: dawn, day, dusk, night
- English, French and Arabic (right-to-left), 100% local, no account, no tracking

## Install for development

1. Open `chrome://extensions` and turn on Developer mode.
2. Click "Load unpacked" and choose this folder.

## Build the store package

```
python scripts/package.py
```

This writes `dist/veillee-<version>.zip`, ready to upload to the Chrome Web Store.

## Art

The knight and the wolf are original illustrations; their sources are in `art/src/`. See `art/README.md` to swap in your own sprites.
