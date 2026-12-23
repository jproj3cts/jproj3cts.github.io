# JEK web apps · Restructure and simplification

Review snapshot for 23 December 2026

The five apps can now build and run independently. Each app owns its interface, project state and save decisions. Code that several apps need lives in [shared](../jek/tools/shared/). A change to the coating calculations, for example, should rebuild JEKray and JEKfilm. A change to the JEKray stylesheet should rebuild only JEKray.

## What is on GitHub

[PR #53](https://github.com/jproj3cts/jproj3cts.github.io/pull/53) at `a91165aa` includes the restructure through upstream commit `7d227ce2`. The follow-up work below was local at the time of this snapshot.

- The five `order.json` manifests went from 49 references to sibling app sources to zero. All 28 modules used by multiple builds now live under `jek/tools/shared/`. Each app keeps its own build entry point, page template and styles.
- The shared builder, lint checks, worker startup code and common styles support the five standalone pages. Shared calculations, exporters and file readers have explicit consumers.
- [Isolated builds](scripts/test-isolated.mjs) exercise an app with only its declared inputs. [Rebuild tests](scripts/integration/rebuilds.test.mjs) check which pages change after a source edit. The [dependency checks](scripts/app-dependencies.test.mjs) guard against new sibling references.
- The branch also includes a combined release history, offline edit recovery and a correction to coherent 3D field calculations. The field correction intentionally changes affected results. On the rotated Michelson example, the corrected peak agreed with the sum of two independent polarisation runs.

## Local follow-up through Stage 4A

| Area | Change | What to verify |
|---|---|---|
| JEKray study safety | Studies run in slices and put every part back exactly as it was (`holdSettings`) before each step, whenever the page has its turn and at the end. A study ends if the bench changes under it. | Edit a lens during optimisation, then reopen the saved project. The edit should survive. |
| Code from `main` | Moved cloud saving, Earlier versions, share links, a bench's place in Undo and the glasses' transmission into `shared/` when `main` was merged in. | Save the same cloud bench from two tabs. The second should show the newer version or ask. |
| JEKsuite folders | Build one folder lookup per count operation and reuse it across benches. | Switch workspaces with reused folder IDs and check the counts. |
| JEKray dependencies | Moved numerical helpers into core and gave the panel ownership of Sweeps labels. Direct mutual import pairs fell from 121 to 118. Two large cycles remain. | Check field labels, units, focus and restored bench height after closing Sweeps. |
| JEKion saves | Connected autosave and cloud notifications at startup. Direct mutual imports fell from two pairs to zero. One four-module cycle remains. | Test an offline edit, retry and reload against a simulated service. |
| JEKfilm and JEKcad | Consolidated film undo and redo rules and drawing coordinate conversions. | Check redo after an edit and dimensions on a moved, scaled drawing. |
| Version comparisons | JEKray and JEKsuite now share `jek/tools/shared/ui/diff.js`, bringing the shared count to 29. Each app retains its own merge and save logic. | Select the newer version first and confirm the comparison still reads from older to newer. |

### What the measurements show

In seven alternating pairs of local Chromium runs, JEKsuite loaded 1,000 folders and 10,000 benches with a fresh profile in a median **394 ms instead of 1,556 ms** for a flat workspace and **259 ms instead of 1,426 ms** for a deep one. The small workspace stayed within measurement variation. These synthetic workloads used a simulated service.

The final local Stage 4A runs recorded 1,241 Node tests, 1,099 browser checks and 96 shared and integration checks passing, including a standalone JEKcad rerun. All 24 dialog screenshots, 32 comparison records and 53 JEKray demos matched their references. These results apply to the local snapshot before integrating newer changes from main.

## Open checks

1. **Merge preview in JEKray and JEKsuite.** With a single conflict, changing the selection can leave an empty preview. This also occurred before the renderer was shared. With an initial x of 80, target 120 and source 70, switch target → source → target. Expect zero, one and zero rows. Confirm each choice separately and reopen the saved version. The original reproduction stopped before saving.
2. **JEKion retry status.** A successful lease renewal can show “Saving to the cloud…” while a retry is waiting. The tested edit survived. Recheck both response orders.
3. **JEKsuite folder cycles.** The core traversal has a cycle guard. The breadcrumb traversal lacks one. Define a safe fallback before testing malformed data in the UI.
4. **JEKcad browser tests.** Plane selection and cache timing each failed once. Both passed in isolation. Their causes remain open.

## How to review the restructure

Start with the manifests, [shared builder](../jek/tools/shared/build.mjs), app sources and tests. In the published comparison, 18 generated pages and entry modules account for 9,070 of 18,640 added or removed lines. The following command leaves 9,570 lines for the first review pass. Run it from the repository root.

```sh
git diff --find-renames 7d227ce2...a91165aa -- . \
  ':(exclude,glob)jek/tools/jek*-dev.html' \
  ':(exclude,glob)jek/tools/jek*/src/main.js' \
  ':(exclude,glob)jek/tools/jek*/src/worker-main.js' \
  ':(exclude)jek/tools/jekray.html' ':(exclude)jek/tools/jekcad.html' \
  ':(exclude)jek/tools/jekion.html' ':(exclude)jek/tools/jekfilm.html' \
  ':(exclude)jek/tools/jeksuite.html'
```

Keep the generated outputs in Git. Review them separately by rebuilding from source and checking byte equality. Before merging, integrate the latest main, resolve source conflicts, regenerate the outputs and follow the [contributor checks](../CONTRIBUTING.md). Report fresh results and any failed attempts alongside reruns.
