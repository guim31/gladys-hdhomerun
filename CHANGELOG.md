# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-01

### Added

- The HDHomeRun network TV tuners in Gladys: one device per box (reachable,
  tuners in use, tuner count, channels, firmware, firmware update available)
  and one per tuner (in use, channel, client, signal strength, signal quality,
  symbol quality).
- Automatic discovery of the boxes through Gladys (UDP 65001), or typed
  addresses; a box keeps its devices when its address changes.
- Scene triggers: a tuner starts playing, every tuner is in use, a channel scan
  finishes.
- Scene actions: tuners in use, stream link of a channel, start a channel scan
  (only when allowed in the configuration).
- The "HDHomeRun tuners" dashboard widget.
- Actions on the configuration screen: find the boxes, start a channel scan.
- Documentation in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-hdhomerun/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-hdhomerun/releases/tag/v1.0.0
