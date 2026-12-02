# Third-party UI sources

Jobvion uses these components as part of its application. They are bundled locally; user document data is not sent to these projects.

## React Bits SpotlightCard

Copyright (c) 2026 David Haz. MIT + Commons Clause license; full text in [licenses/react-bits.txt](licenses/react-bits.txt).

Source: https://reactbits.dev/r/SpotlightCard-TS-CSS.json and https://github.com/DavidHDev/react-bits

Adapted in `components/react-bits/spotlight-card.tsx` and its stylesheet. Jobvion changes use theme tokens for surfaces and spotlight color, the light intensity preset, and disable visual effects for reduced-motion preferences. Ref updates occur after render for the project's React rules, and off-screen cards skip pointer work. Original pointer/focus, proximity, animation-frame cleanup and intersection behavior are retained. No components are sold as a standalone component library.

## Watermelon UI

Copyright (c) 2025-present Watermelon Contributors. MIT license; full text in [licenses/watermelon-ui.txt](licenses/watermelon-ui.txt).

Registry sources inspected and adapted:

- https://registry.watermelon.sh/r/bento-01.json — mixed-span visual/content card composition adapted to Jobvion's homepage, authentication and studio surfaces.
- https://registry.watermelon.sh/r/hero-10.json — editorial headline/content/action hierarchy adapted around Jobvion's own CV artifacts.

Source repository: https://github.com/WatermelonCorp/watermellon-registry

Demo names, metrics, badges, photographs and third-party icon packages are replaced by existing localized Jobvion content, actual computed examples and the project's icon system. Original demo data is not presented as Jobvion evidence.

## Apache ECharts

Apache ECharts 6.1.0, Apache License 2.0. License and notices are retained under `licenses/apache-echarts*` and in the installed package.

Source and documentation: https://echarts.apache.org/handbook/en/get-started/ and https://github.com/apache/echarts

Only locally bundled chart modules and SVG rendering are used. Charts receive authorized aggregate report data or the user's existing match counts. Financial charts keep each currency separate. Equivalent text/table data remains available for assistive technology and unavailable-JavaScript cases.
