# Project checklist

## 1. Stabilize the chapter build
- [x] Confirm the local preview server is running.
- [x] Load all seven pages directly and check for runtime errors.
- [x] Fix any page-specific markup, script or interaction regressions. (No page-level regressions found.)
- [x] Inspect every rendered figure: hero, roadmap, dataset, neuron poles, heatmaps, circuit, checkpoints, capacity and atlas. (All render with measured content.)
- [x] Keep the hero's noun labels in the tangled state only; the resolved field is left unlabeled.

## 2. Rebuild the circuit microscope
- [x] Render all 32 units, all 32 readers, 160 neighbour records, 128 reader weights and 8 class exemplars around the focused unit.
- [x] Add three-second held-out class playback with pause/resume and manual class selection.
- [x] Add unit focus, neighbour highlighting, reader selection, mesh toggle, lightbox inspection and CSV export.
- [x] Store the focused unit, held-out class and selected reader in the URL; shared views reopen paused.
- [x] Add a Copy link control with an inline confirmation.
- [x] Include mesh visibility and the open measured lightbox in shareable URLs.
- [x] Add browser Back/Forward restoration for explicit circuit changes while playback uses replacement history.
- [x] Verify the full-bleed desktop layout and the internally scrollable mobile graph with zero document overflow.
- [x] Regenerate the README circuit still and interaction GIF from the new figure.

## 3. Make the GitHub presentation
- [x] Rewrite the README as a complete project landing page.
- [x] Record a real hero-animation preview GIF.
- [x] Record a real scroll-through preview GIF.
- [x] Add screenshots or a GIF for the measured circuit map.
- [x] Refresh the hero, overview and circuit captures after the final labels and controls.
- [x] Keep every preview clearly identified as a real capture of the site.

## 4. Clean the package
- [x] Remove build scripts, source backups, screenshots and cache files.
- [x] Remove any editor, tool or AI attribution from the project.
- [x] Verify every internal link, image and data reference.
- [x] Check the README and media render from a clean local path.

## 5. Package one folder
- [x] Copy only the public site, source experiment files, data and README into one clean folder.
- [x] Test the packaged folder independently.
- [x] Final review of the folder tree and file sizes.

**Status:** release-ready in `the-shape-of-a-neuron/`.
