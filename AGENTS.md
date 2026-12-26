# Repository Guidelines

## Project Structure

- `client/src/` contains the Vite frontend. Put screens in `views/`, CSS in `styles/`, and Three.js rendering code in `campus/`. Keep `campus/lnsy-vendor/` read-only. Store artwork in `client/public/assets/`.
- `server/src/` separates Express and WebSocket handlers in `routes/`, simulation and trade rules in `engine/`, and SQLite access in `db/`.
- `shared/protocol.js` defines REST endpoints and WebSocket messages. Keep both ends in sync when changing a contract, and update `docs/architecture.md`. Check `docs/basketball-mechanics.md` before changing rules in `shared/basketball-constants.js`.

## Build, Test, and Development

Use Node.js 24 for built-in SQLite support. Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm run install:all` | Install server and client dependencies. |
| `npm run dev:server` | Watch the API and WebSocket server on port 3001. |
| `npm run dev:client` | Start Vite in a second terminal at `http://127.0.0.1:5173`. It proxies `/api` and `/ws` to port 3001. |
| `npm run test:server` | Run the server test suite. |
| `npm run build:client` | Build the frontend into `client/dist/`. |
| `npm start` | Serve the API and the built frontend on port 3001. |

## Coding Style and Naming

Use ES modules, two-space indentation, single quotes, and semicolons. Use camelCase for functions and files such as `liveMatchView.js`, PascalCase for classes, and UPPER_SNAKE_CASE for shared constants. Follow nearby formatting. The project has no configured formatter or linter.

## Testing

Place `*.test.js` files directly in `server/tests/`. Use `node:test` and `node:assert/strict`. Follow `engine.test.js` to isolate SQLite data and reset the league between tests. Cover changed behavior and failure cases, such as a rejected trade leaving both rosters unchanged. No coverage threshold is configured.

For UI changes, build the client and check the affected view in the browser. For live match changes, verify that the score updates and the final report opens.

## Commits and Pull Requests

Follow the history's `type(scope): summary` pattern, with an optional scope. Use an imperative summary, such as `fix(server): preserve lineup after rejected trade`.

Describe the behavior change, link related issues, and report the checks you ran. Include screenshots for visible changes and flag any protocol or database changes.
