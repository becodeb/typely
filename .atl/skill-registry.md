# Skill Registry — typely

<!-- Rebuilt by sdd-init on 2026-09-05. The previous file was stale: it named
a different project ("Mecanografia-BAU-EZES") and Windows-only paths
(C:\Users\gonib\...) that do not exist on this machine. Regenerate with the
skill-registry skill after installing/removing skills. -->

Last updated: 2026-09-05

## Sources scanned

User-level (only existing directories listed; the rest of the conventional
set — `~/.pi/agent/skills`, `~/.config/agents/skills`, `~/.kimi/skills`,
`~/.config/kilo/skills`, `~/.gemini/skills`, `~/.gemini/antigravity/skills`,
`~/.cursor/skills`, `~/.copilot/skills`, `~/.codex/skills`,
`~/.codeium/windsurf/skills`, `~/.qwen/skills`, `~/.kiro/skills`,
`~/.openclaw/skills` — do not exist on this machine):

- `~/.agents/skills`
- `~/.claude/skills` (same skill set as `~/.agents/skills`, deduplicated below)
- `~/.config/opencode/skills`

Project-level (only existing directories listed):

- `typely/.agents/skills`
- `typely/Skills` (referenced by CLAUDE.md §14 as the project's frontend-design copy)

Project convention files found and folded into `openspec/config.yaml` context:

- `CLAUDE.md` — single source of truth (architecture, RBAC, design system, deploy, branching, agent rules)
- `AGENTS.md` — stub pointing to `CLAUDE.md`
- `.cursor/rules/project.mdc` — stub pointing to `CLAUDE.md`

Not found: `.cursorrules`, `GEMINI.md`, `copilot-instructions.md`.

`sdd-*`, `_shared`, and `skill-registry` itself are excluded from the table below per convention.

## Contract

**Delegator use only.** This registry is an index, not a summary. Any agent that launches subagents reads it to select relevant skills, then passes exact `SKILL.md` paths for the subagent to read before work.

`SKILL.md` remains the source of truth. Do not inject generated summaries or compact rules by default; pass paths so subagents load the full runtime contract and preserve author intent.

## Skills

| Skill | Trigger / description | Scope | Path |
| --- | --- | --- | --- |
| `frontend-design` | Create distinctive, production-grade frontend interfaces with high design quality. Use when building web components, pages, or applications; avoids generic AI aesthetics. | project | `/home/opencode/projects/typely/Skills/frontend-design/SKILL.md` |
| `tailwind` | Tailwind CSS v4.2 browser-runtime patterns for HyperFrames compositions — theme tokens, v3-vs-v4 syntax, when to compile vs. use the browser runtime. Written for HyperFrames, only partially applicable to this project's compiled Tailwind 4 setup. | project | `/home/opencode/projects/typely/.agents/skills/tailwind/SKILL.md` |
| `branch-pr` | Create Gentle AI pull requests with issue-first checks. Trigger: creating, opening, or preparing PRs for review. | user | `/home/opencode/.agents/skills/branch-pr/SKILL.md` |
| `captions-overlay` | Overlay doctrine for embedded-captions — caption model (drop/rail/embed), captions as overlay not a reserved band. | user | `/home/opencode/.agents/skills/captions-overlay/SKILL.md` |
| `changelog-video` | Turn a weekly changelog .md into a finished branded changelog video. | user | `/home/opencode/.agents/skills/changelog-video/SKILL.md` |
| `chained-pr` | Trigger: PRs over 400 lines, stacked PRs, review slices. Split oversized changes into chained PRs that protect review focus. | user | `/home/opencode/.agents/skills/chained-pr/SKILL.md` |
| `cognitive-doc-design` | Design docs that reduce cognitive load. Trigger: writing guides, READMEs, RFCs, onboarding, architecture, or review-facing docs. | user | `/home/opencode/.agents/skills/cognitive-doc-design/SKILL.md` |
| `comment-writer` | Write warm, direct collaboration comments. Trigger: PR feedback, issue replies, reviews, Slack messages, or GitHub comments. | user | `/home/opencode/.agents/skills/comment-writer/SKILL.md` |
| `cut-the-curve` | Technique catalog for HyperFrames scene transitions/seams (velocity-matched cuts, waterfall entry, nudge curve). | user | `/home/opencode/.agents/skills/cut-the-curve/SKILL.md` |
| `embedded-captions` | Embedded captions workflow for HyperFrames videos. | user | `/home/opencode/.agents/skills/embedded-captions/SKILL.md` |
| `faceless-explainer` | Turn arbitrary text into a faceless explainer video (topic explainers, concept breakdowns, how-tos). | user | `/home/opencode/.agents/skills/faceless-explainer/SKILL.md` |
| `figma` | Import Figma content into a HyperFrames composition (assets, tokens, components, motion). | user | `/home/opencode/.agents/skills/figma/SKILL.md` |
| `general-video` | General-purpose HyperFrames video build entry point. | user | `/home/opencode/.agents/skills/general-video/SKILL.md` |
| `gentle-ai-bench` | Trigger: bench, journey, journeys, driven mode, gentle-ai-bench, journey corpus, j-numbers, bench axis. Author and verify gentle-ai bench journeys. | user | `/home/opencode/.agents/skills/gentle-ai-bench/SKILL.md` |
| `go-testing` | Trigger: Go tests, go test coverage, Bubbletea teatest, golden files. Apply focused Go testing patterns. | user | `/home/opencode/.agents/skills/go-testing/SKILL.md` |
| `hyperframes` | HyperFrames video-composition system entry point/gateway. | user | `/home/opencode/.agents/skills/hyperframes/SKILL.md` |
| `hyperframes-animation` | All animation knowledge for HyperFrames — atomic motion rules, blueprints, transitions, runtime adapters (GSAP, Lottie, Three.js, etc.). | user | `/home/opencode/.agents/skills/hyperframes-animation/SKILL.md` |
| `hyperframes-audio` | HyperFrames audio engine/voiceover/transcription patterns. | user | `/home/opencode/.agents/skills/hyperframes-audio/SKILL.md` |
| `hyperframes-cli` | HyperFrames CLI usage patterns. | user | `/home/opencode/.agents/skills/hyperframes-cli/SKILL.md` |
| `hyperframes-core` | The HyperFrames composition contract — structure, timing attributes, tracks, Tailwind projects. | user | `/home/opencode/.agents/skills/hyperframes-core/SKILL.md` |
| `hyperframes-creative` | Non-animation creative direction for HyperFrames videos (palettes, typography, narration, beats). | user | `/home/opencode/.agents/skills/hyperframes-creative/SKILL.md` |
| `hyperframes-keyframes` | HyperFrames keyframe authoring patterns. | user | `/home/opencode/.agents/skills/hyperframes-keyframes/SKILL.md` |
| `hyperframes-registry` | Install/discover/wire registry blocks and components into HyperFrames compositions. | user | `/home/opencode/.agents/skills/hyperframes-registry/SKILL.md` |
| `issue-creation` | Create and triage GitHub issues from repository evidence. Trigger: issue creation, bug reports, feature requests, or issue approval. | user | `/home/opencode/.agents/skills/issue-creation/SKILL.md` |
| `judgment-day` | Trigger: judgment day, dual review, adversarial review, juzgar. Run explicit blind dual review with at most two scoped fix/re-judgment rounds. | user | `/home/opencode/.agents/skills/judgment-day/SKILL.md` |
| `media-use` | Agent Media OS — resolve/generate BGM, SFX, images, icons, logos, voice, grading for HyperFrames projects. | user | `/home/opencode/.agents/skills/media-use/SKILL.md` |
| `motion-doctrine` | GATEWAY — load first before composing any HyperFrames animation/video; high-level motion law for continuity. | user | `/home/opencode/.agents/skills/motion-doctrine/SKILL.md` |
| `motion-graphics` | Motion graphics patterns for HyperFrames. | user | `/home/opencode/.agents/skills/motion-graphics/SKILL.md` |
| `music-to-video` | Turn a music track into a beat-synced video. | user | `/home/opencode/.agents/skills/music-to-video/SKILL.md` |
| `oversized-cursor` | House-style oversized macOS cursor technique for HyperFrames launch videos. | user | `/home/opencode/.agents/skills/oversized-cursor/SKILL.md` |
| `pr-to-video` | Turn a GitHub pull request into a code-change explainer video. | user | `/home/opencode/.agents/skills/pr-to-video/SKILL.md` |
| `product-launch-video` | Turn a product/marketing URL or brief into a launch/promo video. | user | `/home/opencode/.agents/skills/product-launch-video/SKILL.md` |
| `rdd-defect-workflow` | Trigger: RDD, receipt-driven development, review authority, receipt/lineage, correction/recovery, delivery gate/kill switch, bounded review defects. | user | `/home/opencode/.agents/skills/rdd-defect-workflow/SKILL.md` |
| `remotion-to-hyperframes` | Port an existing Remotion (React) composition to HyperFrames HTML. | user | `/home/opencode/.agents/skills/remotion-to-hyperframes/SKILL.md` |
| `seam-craft` | Render-correctness doctrine for scene-to-scene seams in HyperFrames videos. | user | `/home/opencode/.agents/skills/seam-craft/SKILL.md` |
| `skill-creator` | Trigger: new skills, agent instructions, documenting AI usage patterns. Create LLM-first skills with valid frontmatter. | user | `/home/opencode/.agents/skills/skill-creator/SKILL.md` |
| `skill-improver` | Trigger: improve skills, audit skills, refactor skills, skill quality. Audit and upgrade existing LLM-first skills. | user | `/home/opencode/.agents/skills/skill-improver/SKILL.md` |
| `slideshow` | HyperFrames slideshow build pattern. | user | `/home/opencode/.agents/skills/slideshow/SKILL.md` |
| `svg-animations` | Create beautiful, performant SVG animations and illustrations (SMIL, CSS, path drawing, morphing, spinners). | user | `/home/opencode/.config/opencode/skills/svg-animations/SKILL.md` |
| `systemic-issue-triage` | Trigger: new issue, bug report, triage, backlog, issue flood, root cause. Attack issues by root class, not one-by-one. | user | `/home/opencode/.agents/skills/systemic-issue-triage/SKILL.md` |
| `talking-head-recut` | Package a talking-head/interview/podcast video with timed graphic overlays synced to transcript. | user | `/home/opencode/.agents/skills/talking-head-recut/SKILL.md` |
| `work-unit-commits` | Plan commits as reviewable work units. Trigger: implementation, commit splitting, chained PRs, or keeping tests and docs with code. | user | `/home/opencode/.agents/skills/work-unit-commits/SKILL.md` |

Note: most of the `hyperframes-*`/video-production skills above are generic
user-level installs unrelated to this React/Vite SPA; they are indexed for
completeness but unlikely to match any typely task trigger. The
`.opencode/agents/skills/enrutador-complejidad/skill.md` file is excluded —
it is lower-cased (`skill.md`, not `SKILL.md`) and is an OpenCode-only
subagent router (per CLAUDE.md §14), not a Claude Code skill.

## Loading protocol

1. Match task context and target files against the `Trigger / description` column.
2. Pass only the matching `Path` values to the subagent under `## Skills to load before work`.
3. Instruct the subagent to read those exact `SKILL.md` files before reading, writing, reviewing, testing, or creating artifacts.
4. If no matching skill exists, proceed without project skill injection and report `skill_resolution: none`.
