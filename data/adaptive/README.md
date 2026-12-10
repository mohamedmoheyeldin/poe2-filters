# Adaptive Filtering data packs

Proprietary: see [LICENSE](LICENSE). Not covered by the repository's Apache License.

`pack.json` holds every number, name and list the Adaptive engine uses: phases, the strictness table,
class and ascendancy profiles, gear classes, the never-touch list and the guards. The app ships this
file inside it and fetches newer ones from poe2filters.com.

Maintainer steps: `node scripts/adaptive-pack.mjs validate | build`; see
[docs/adaptive-filtering/07-data-packs-spec.md](../../docs/adaptive-filtering/07-data-packs-spec.md).
Bump `version` (`YYYY.MM.DD-N`) with every change and add a line under "Filters & data packs" in
`docs/CHANGELOG.md`.
