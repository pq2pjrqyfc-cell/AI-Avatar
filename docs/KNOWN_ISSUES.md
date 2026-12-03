# Known issues and blockers

## Blockers (need the owner)
1. **Conversation AI key** – set `ANTHROPIC_API_KEY` in the Netlify site environment. Without it the character still does actions and memory, but cannot chat. (Paid usage on the owner's Anthropic account.)
2. **Netlify access** – the existing site `mellifluous-fenglisu-399dcf.netlify.app` is not reachable from this environment, so it has **not** been updated. Connect the GitHub repo to that site (or a new one) – see DEPLOYMENT.
3. **Meshy credit spend** – furniture, separate hair assets, eyeballs/mouth interior and garments each cost credits (≈ 20–40 per asset). Paused until approved. Balance on 2026-12-03: 1,920 credits (≈ 94 used so far).
4. **Apple Developer account** – required for a native iOS build/TestFlight. The PWA works on iPhone today.

## Visual / 3D limitations of `aiwoman_hero_v1`
- Hair (low bun) and clothes (charcoal tee, black leggings) are **fused** into the body mesh → hairstyle and outfit changes need separate Meshy assets.
- Eyes are painted on the head mesh (no eyeballs): eye colour is stored but not rendered; eye movement is head/neck look-at only; blinking is a surface morph.
- No mouth cavity/teeth: lip sync deforms the lips/jaw surface only.
- Meshy rig has no finger or facial bones: hands animate as a unit.
- Feet are not IK-locked; walking speed is matched to the walk cycle to minimise sliding.
- Furniture is procedural placeholder geometry (clearly labelled) until Meshy furniture is approved.
- Age slider changes the AI's self-description, not geometry.

## Platform notes
- iOS Safari only speaks after a user gesture; the first message unlocks speech.
- Speech recognition availability and voice quality depend on the browser/OS (best on iOS with "Enhanced/Premium" voices installed).
- Notifications on iPhone need the app added to the Home Screen (iOS 16.4+).
- Software-rendered browsers (no GPU) run at low FPS; Auto quality steps down.
