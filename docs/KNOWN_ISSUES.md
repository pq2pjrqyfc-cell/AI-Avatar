# Known issues and blockers

## Blockers (need the owner)
1. **Conversation AI key** – set `ANTHROPIC_API_KEY` in the Netlify site environment, then redeploy. Without it the character still does actions and memory, but cannot chat. (Paid usage on the owner's Anthropic account.)
2. **Netlify visitor access** – the site is deployed but behind Netlify team login; set the project's Visitor access to Public to open it on iPhone.
3. **Meshy credit spend** – 258 credits of the approved ≈250 were used on 2026-12-03 for 5 furniture pieces and 2 looks (balance 1,662). Eyeballs/mouth interior, a clothes-free base body and per-garment fitting were **not** done: they need a different modelling route (see MESHY_PIPELINE) and a new approval.
4. **Apple Developer account** – required for a native iOS build/TestFlight. The PWA works on iPhone today.

## Visual / 3D limitations of `aiwoman_hero_v1`
- Hair and clothes are **fused** into each look's body mesh. Changing them means switching to another complete look (3 exist); single garments/hairstyles are not separate meshes yet.
- Eyes are painted on the head mesh (no eyeballs): eye colour is a shader recolour of the iris; eye movement is head/neck look-at only; blinking is a surface morph.
- Hair colour is a shader recolour of each look's hair texture; with very light targets the eyebrow edges can show a light halo, and strands crossing the eyes may keep a darker patch.
- The app's own buttons and menus are in English; she understands and answers Danish.
- No mouth cavity/teeth: lip sync deforms the lips/jaw surface only.
- Meshy rig has no finger or facial bones: hands animate as a unit.
- Feet are not IK-locked; walking speed is matched to the walk cycle to minimise sliding.
- The plant is still procedural placeholder geometry; other furniture is Meshy. Furniture models are fitted to their footprints by scaling.
- Looks were rebuilt from an edited concept image: same face, but small differences in skin texture between looks are visible.
- Age slider changes the AI's self-description, not geometry.

## Platform notes
- iOS Safari only speaks after a user gesture; the first message unlocks speech.
- Speech recognition availability and voice quality depend on the browser/OS (best on iOS with "Enhanced/Premium" voices installed).
- Notifications on iPhone need the app added to the Home Screen (iOS 16.4+).
- Software-rendered browsers (no GPU) run at low FPS; Auto quality steps down.
