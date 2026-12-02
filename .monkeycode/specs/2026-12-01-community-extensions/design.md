# Community Extensions Technical Design

## Architecture

Keep the existing Go single-binary server and React SPA. Add focused registries and compatibility fields instead of introducing runtime code loading or an SSR framework.

## Data and compatibility

### Check-in

Add `CheckInDay string` to `Session`. Store the site-local `YYYY-MM-DD` day after a successful automatic settlement. A session with today's value is read-only on subsequent requests. Existing empty values remain eligible. Reuse `settleCheckin` as the only reward mutation path and preserve its existing daily uniqueness checks.

Extend interaction settings with `Mode` (`auto` or `manual`) while keeping the public JSON field `captchaOn`. Missing or invalid modes resolve to `auto`. Automatic settlement runs from the authenticated session-loading path, so both restored sessions and new logins share the same guard.

### Pinning

Add `PinScope string` to `Topic` with values `none`, `category`, and `global`. During migration, copy legacy `Pinned=true` rows to `global`; false rows use `none`. Keep the legacy boolean in JSON for compatibility, derived from `PinScope != none`. Queries order global pins on the home list and matching category pins in category views, then creation time. New writes normalize invalid values to `none`.

### Theme configuration

Represent themes with a Go registry keyed by stable ID. Each definition supplies name, description, semantic light/dark CSS tokens, and a JSON-compatible default configuration. Site settings store `active_theme`; a separate setting stores a map of per-theme configuration. The public site response includes active theme metadata, tokens, and only that theme's public configuration. Administrator endpoints expose the catalog and update selection/configuration. Unknown themes fall back to `tide`.

Initial built-ins remain deliberately small: `tide` preserves the current monochrome reading experience and a second built-in demonstrates token-level variation. The existing brand, menu, media, and motion settings remain shared site configuration.

### Plugins

Add `internal/plugin` with:

- `Definition`: ID, name, version, description, official status, defaults, and navigation metadata.
- `Plugin`: optional `Routes`, `Hooks`, and configuration normalization.
- `Registry`: deterministic registration, lookup, catalog, enablement, and hook dispatch.
- `HookFunc`: typed context payload/result for named extension points.

Core code dispatches hooks only through the registry and tolerates an empty registry. Plugin HTTP routes mount below `/api/plugins/{id}` and use the server's existing middleware and response conventions. Enablement is stored in site settings; only compiled official definitions appear in the catalog.

Ship an official `community-pulse` sample that returns a lightweight public community summary, exposes an optional navigation item, and demonstrates a topic-created hook. Its data comes from existing store queries and contains no runtime installation mechanism.

## API additions

- `GET /api/site`: add active theme tokens/config and enabled public plugin navigation.
- `GET /api/admin/themes`: return theme catalog, active ID, and per-theme configuration.
- `PUT /api/admin/themes`: select a built-in theme and/or update its configuration.
- `GET /api/admin/apps`: return compiled official app definitions and enabled states.
- `PUT /api/admin/apps/{id}`: toggle a known official app.
- `GET /api/admin/update`: return a cached Gitea release comparison.
- `GET /api/plugins/community-pulse/summary`: sample plugin public summary.
- Existing topic mutation endpoints accept `pinScope` and return both scope and compatibility boolean.

Use existing `writeJSON`/error helpers and administrator authorization. Do not expose secrets or settings unrelated to the active public theme.

## Frontend

- Replace the home category wrapper with a full-bleed-on-mobile horizontal scroller; use `flex-nowrap`, `shrink-0`, hidden scrollbars, and symmetric 16px content padding.
- Move the rendered TOC block above the body only for stored topic content. Preserve Markdown editor previews.
- Add pin-scope controls and badges using current component patterns.
- Add check-in mode controls and automatic-check-in feedback driven by server responses.
- Introduce a small route metadata component using `useLocation`, site state, and direct DOM head management. Remove obsolete tags on route changes and use `textContent`/DOM properties for values.
- Convert Theme Library into theme selection/configuration and add an Apps section plus an update card in System.
- Render enabled official plugin destinations through a dedicated React route without dynamically executing remote JavaScript.

## Update client

Use a standard-library HTTP client with a 5-second timeout, strict response-size limit, JSON decoding, and semantic version comparison. Cache a successful response for 10 minutes. Reject draft/prerelease payloads and return a controlled upstream error for 404 or transport failures. Current version remains the single `appVersion` value.

## Testing and rollout

Add Go tests for avatar modes, pin normalization/query ordering where practical, check-in day guards, TOC placement, theme fallback, plugin registry behavior, and release parsing/comparison. Run targeted tests first, then all internal tests and vet. Build the frontend before embedding `webui/dist` in the Go binary. Deploy with the existing atomic binary replacement and verify public and authenticated API behavior on production.
