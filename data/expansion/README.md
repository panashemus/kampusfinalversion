# Expansion catalogue provenance

Fetched 29 November 2026; retained local snapshots, never executing upstream code.

- `institutions.json`: https://github.com/Hipo/university-domains-list / world_universities_and_domains.json. MIT, see LICENSE.txt. 10,273 entries at retrieval. Suggestions only, not a comprehensive or accreditation-verified registry. Filter by alpha-two country code. Manual institution entry always available.
- `countries-source.json`: https://github.com/mledoze/countries / countries.json. ODbL, see COUNTRIES-LICENSE.txt. `countries.json` is a derived subset (code, English common name, approximate latitude/longitude), under the same ODbL license. Includes countries and territories; labels do not assert political recognition.
- `public/expansion/world.geojson`: Natural Earth 1:110m administrative country boundaries, https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson. Public domain, https://www.naturalearthdata.com/about/terms-of-use/. Country boundaries are cartographic context, not respondent locations.

Refresh through a reviewed snapshot update. Validate country mappings and compare counts. Do not silently replace respondent-entered institutions. Map positions never imply city or campus coordinates.
