# Third-party notices

The plugin embeds Montserrat, Orbitron, Poppins, Rajdhani, Russo One, and Work Sans font assets from pinned `@fontsource/*` build dependencies. These fonts use the SIL Open Font License 1.1. Their individual copyright notices and full license texts are embedded with their font-face declarations in the distributed plugin. The build retains each included language subset and does not fetch fonts from Google during a reveal.

Angular 1.8.3 and the pinned Firebot 5.67 input, overlay, UI-extension loader, page directive, and form-control sources are test fixtures only. Firebot's fixture source URLs and GPL attribution are recorded in the fixture files. The Bootstrap stylesheet used for layout verification is also a test-only fixture, its license is in `tests/fixtures/BOOTSTRAP-LICENSE.txt`. These fixtures are not included in the runtime plugin artifact. The Firebot SDK is provided by the host at runtime rather than bundled.
