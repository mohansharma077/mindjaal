# MindJaal on Google Play: listing and form answers

Copy these into Play Console. Text limits are Google's.

## Store listing

**App name** (max 30): MindJaal: Trick Puzzles

**Short description** (max 80):
Tricky brain puzzles where nothing is what it seems. Think sideways to win.

**Full description** (max 4000):

Every knot hides a trick.

MindJaal is a puzzle game that refuses to play fair. The obvious answer is almost never the right one. Drag, poke, tilt, shake and flip your phone. Read every word. Look in the corners. Then think sideways.

Spindle, a cheeky little weaver, has strung a whole night sky of riddles and she wants to see you untie them.

• 30 hand-made trick puzzles across three chapters, with more on the way
• Thread: touch and drag puzzles that teach you to pull smarter, not harder
• Knot: word puzzles where every word matters
• Machine: your phone is the puzzle, so tilt it, turn it, shake it (each one also works by touch)
• A new Daily Trap every day, and a streak to keep alive
• Three-step hints for when you're stuck: a nudge, a strong hint, or the answer
• Earn stars for solving on the first try
• No ads, no accounts, no in-app purchases
• Works offline

Perfect for a quick brain break, or for passing your phone around and watching friends fall for it.

**Category:** Game → Puzzle
**Tags (pick up to 5):** Puzzle, Brain games, Logic, Casual, Offline
**Contact email:** (required, shown publicly)
**Privacy policy URL:** (required: host `store/privacy-policy.md` somewhere public and paste the link)

## Graphics

| Asset | Requirement | Status |
|---|---|---|
| App icon | 512 × 512 PNG | Ready: `store/play-icon-512.png` |
| Feature graphic | 1024 × 500 PNG or JPG | To make |
| Phone screenshots | 2 to 8, 9:16 portrait, at least 1080 px on the short side recommended | Take on your phone: home, a level, the map, the solve card |
| Tablet screenshots | Optional | Optional |

## App content answers

**Privacy policy:** the hosted URL of `store/privacy-policy.md`.

**Ads:** No, the app contains no ads.

**App access:** All functionality is available without special access (no login).

**Content rating (IARC questionnaire):** Category "Game". Answer No to violence, fear, sexuality, language, controlled substances, gambling, user interaction, sharing location, digital purchases. Expected rating: Everyone / PEGI 3.

**Target audience:** 13 and over is simplest. Choosing ages under 13 puts the app under the Families policy (extra review and rules). It qualifies, because it collects nothing and has no ads, but the review takes longer.

**News app:** No. **COVID-19 app:** No. **Government app:** No. **Financial features:** None. **Health:** None.

**Data safety:**
- Does your app collect or share any of the required user data types? **No.**
- Reason: progress and settings are stored only on the device; microphone loudness is measured on-device and never recorded or transmitted; nothing is sent off the device.
- Is all user data encrypted in transit? Not applicable (no data transmitted).
- Can users request data deletion? Data lives only on the device; uninstalling or Settings → Reset progress removes it.

**Permissions the app requests:**
- Microphone (`RECORD_AUDIO`): one puzzle reacts to blowing on the phone. Audio is never recorded.
- `MODIFY_AUDIO_SETTINGS`: switching the audio mode for that puzzle.
- Foreground service, storage and draw-over-apps permissions are blocked in `app.json`, so no extra declarations are needed.
