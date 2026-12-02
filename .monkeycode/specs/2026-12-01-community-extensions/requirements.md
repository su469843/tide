# Community Extensions Requirements

## Scope

This iteration extends Tide 0.9.2 with navigation, publishing, engagement, appearance, extension, update, and discovery improvements. Existing accounts, topics, replies, settings, and routes must remain compatible.

## Requirements

### Navigation and content

- **REQ-NAV-001** While the home page is displayed on a narrow viewport, the category navigation shall render one non-wrapping, horizontally scrollable row with non-shrinking tabs.
- **REQ-NAV-002** When the home category row is initially displayed, the first tab shall have a 16px leading inset and the row shall not display reply counts.
- **REQ-TOC-001** When a published topic contains `[toc]`, the topic detail page shall render the generated table of contents immediately before the article body while preserving heading anchors and editor preview behavior.
- **REQ-TOC-002** The renderer shall continue to support existing Markdown, media shortcodes, sanitization, and non-topic rendering contexts.

### Check-in and avatars

- **REQ-CHK-001** The system shall provide `auto` and `manual` check-in modes, with `auto` as the compatibility default.
- **REQ-CHK-002** When automatic check-in is enabled, the system shall settle an eligible user's check-in at most once per local site day across login, restored sessions, and repeated page requests.
- **REQ-CHK-003** When manual check-in is enabled, the system shall leave settlement to the existing authenticated check-in action and retain current points and streak rules.
- **REQ-CHK-004** The interface shall communicate successful automatic check-in without duplicating rewards or exposing unsettled state as success.
- **REQ-AVT-001** The system shall preserve `custom`, `gravatar`, `qq`, and `cartoon` default-avatar modes and apply the selected mode during registration.
- **REQ-AVT-002** Automated tests shall cover each default-avatar mode and safe fallback behavior.

### Scoped pinning

- **REQ-PIN-001** A topic shall support `none`, `category`, and `global` pin scopes.
- **REQ-PIN-002** The home list shall order globally pinned topics before ordinary topics, and a category list shall order its category-pinned topics before ordinary topics.
- **REQ-PIN-003** Existing truthy boolean pin data shall migrate to global scope without requiring manual database edits.
- **REQ-PIN-004** Authorized author and administrator interfaces shall expose the same pin scopes and the public interface shall identify globally and category-pinned topics.

### Themes

- **REQ-THM-001** The system shall ship a built-in theme registry containing the current `tide` appearance as the default theme.
- **REQ-THM-002** When an administrator selects a theme, public pages shall apply that theme's semantic CSS tokens without changing forum data or routes.
- **REQ-THM-003** The system shall store each theme's editable configuration independently and preserve the current Tide appearance by default.
- **REQ-THM-004** Theme metadata, selection, and configuration shall be available through authenticated administration APIs and a public site-configuration response.

### Plugins and official apps

- **REQ-PLG-001** The system shall use a compile-time Go plugin registry and shall not execute downloaded third-party code.
- **REQ-PLG-002** A plugin shall be able to declare metadata, enablement, version, API routes, navigation items, and named lifecycle hooks.
- **REQ-PLG-003** Disabled or absent plugins shall leave core forum behavior available.
- **REQ-PLG-004** The release shall include a small official sample plugin that demonstrates registration, configuration, hooks, API access, and a front-end destination.
- **REQ-APP-001** The administration interface shall provide an official app center that lists built-in official extensions and their enablement state.
- **REQ-APP-002** Enabling or disabling an official extension shall take effect without replacing the server binary.

### Updates

- **REQ-UPD-001** When an administrator requests an update check, the server shall query `https://gitea.com/api/v1/repos/xkd/bbs/releases/latest` with a bounded timeout.
- **REQ-UPD-002** The update response shall include current version, latest stable tag, release URL, notes, publication time, and an update-available result.
- **REQ-UPD-003** The server shall treat draft and prerelease releases as ineligible and shall handle missing releases and upstream failures without affecting forum availability.
- **REQ-UPD-004** The system shall cache successful update results briefly and shall only inform administrators; it shall not install updates automatically.

### SEO

- **REQ-SEO-001** When SPA routes change, the client shall update the document title, description, canonical URL, Open Graph metadata, and route-appropriate JSON-LD.
- **REQ-SEO-002** Server-side head injection, sitemap, RSS, and `llms.txt` behavior shall remain compatible.
- **REQ-SEO-003** Client-generated metadata shall use escaped text and canonical site URLs and shall not inject raw HTML.

## Acceptance

- Frontend TypeScript checking and production build succeed.
- Go formatting, unit tests, vet, and binary build succeed.
- Existing 0.9.2 topic, reply, authentication, settings, and rendering flows continue to work.
- Production smoke tests cover home navigation, a topic with a TOC, check-in settings, scoped pinning, theme/app administration, update failure handling, and route metadata.
