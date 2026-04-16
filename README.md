# Mini Framework

This repository contains a small, dependency-free front-end framework that provides:

- Virtual DOM abstraction with diff-based rendering.
- Declarative components (class-based or functional) with local state.
- A centralized event system that wraps native listeners with delegated handlers.
- A predictable global store plus helpers to bind components to shared state.
- A lightweight router that keeps the UI in sync with the URL via the History API, with a hash fallback when necessary.

The goal is to demonstrate how routing, state management, and event handling can be implemented without relying on third-party libraries.

## Project layout

- `index.html` – Demo entry point.
- `docs/guide.md` – Step-by-step documentation for using the framework.
- `src/core/vdom.js` – Virtual node helpers.
- `src/core/renderer.js` – Virtual DOM renderer and reconciler.
- `src/core/component.js` – Base component abstraction.
- `src/core/events.js` – Event delegation system.
- `src/core/store.js` – Global state container and helpers.
- `src/core/router.js` – Client-side router.
- `src/index.js` – Public API surface.
- `todomvc/` – TodoMVC implementation showcasing a larger workflow built on the framework.

## Running the demo

No build step is required. Any static file server will work:

```bash
# Using PowerShell
Start-Process powershell -ArgumentList "npm", "exec", "http-server"

# Or with Python
python -m http.server 8080
```

Then open `http://localhost:8080/index.html` in your browser. The bundled example demonstrates navigation, global store updates, and delegated event handling.

Opening `index.html` directly from the filesystem works as well, but history-mode routing may fall back to hash routing depending on the browser.

For the TodoMVC sample, visit `http://localhost:8080/todomvc/index.html`.

## Screenshot

![TodoMVC built with mini-framework](./Screenshot.png)

## Core concepts

- **Virtual DOM** (`src/core/vdom.js`): `h(type, props, ...children)` creates lightweight virtual nodes. The renderer diffs the previous and next trees and mutates the real DOM minimally.
- **Renderer** (`src/core/renderer.js`): `render(vnode, container)` and `createApp(component)` mount and re-render trees. The reconciler understands DOM elements, functional components, and class components.
- **Components** (`src/core/component.js`): Extend `Component` or use plain functions. Class components receive `props` and can track local state via `this.setState(...)`, which schedules re-renders through the renderer.
- **Event system** (`src/core/events.js`): Events are registered through virtual DOM props such as `onClick` or `onSubmit`. A custom `EventManager` attaches a single handler to the root container and dispatches to matched nodes, providing an abstraction that replaces ad-hoc `addEventListener` calls.
- **State management** (`src/core/store.js`): `createStore(initialState, reducer?)` returns a frozen state container with `getState`, `setState`, `dispatch`, and `subscribe`. The `connect` helper wires store slices into components without manual subscription boilerplate, and `createActions` binds command functions to the store.
- **Routing** (`src/core/router.js`): `createRouter({ routes, mode, base })` tracks the current location and notifies subscribers. `createRouterView(router)` renders the component that matches the active route, and `createLinkComponent(router)` produces declarative navigation links.

## Public API

Import from `src/index.js`:

```javascript
import {
  h,
  render,
  createApp,
  Component,
  createComponent,
  eventManager,
  createStore,
  createActions,
  connect,
  bindComponentToStore,
  createRouter,
  createRouterView,
  createLinkComponent,
} from './src/index.js';
```

### Rendering
- `h(type, props, ...children)`: Create a virtual node. Children can be primitives, arrays, or other virtual nodes.
- `render(vnode, container)`: Reconcile a vnode tree into an actual DOM container.
- `createApp(rootComponent)`: Returns `{ mount(target) }` to bootstrap the application with a root component.

### Components
- `Component`: Base class with `initialState`, `setState`, `forceUpdate`, and `dispose` hooks.
- `createComponent({ render, initialState? })`: Wrap a simple render function into a stateful class component.

### Event management
- `eventManager.bind(domNode, eventName, handler)` / `eventManager.unbind(...)` / `eventManager.trigger(...)`: Low-level utilities leveraged by the renderer. Components typically rely on `on<Event>` props rather than invoking these directly.

### State
- `createStore(initialState, reducer?)`: Creates the single source of truth. The optional reducer enables `dispatch(action)` patterns; when omitted, dispatching a plain object merges it into the state.
- `createActions(store, actionCreators)`: Binds action creators to the store. Functions may return partial state objects, thunks, or call `dispatch` directly.
- `connect(store, mapStateToProps, mapActionsToProps)(Component)`: Higher-order component that injects store slices and bound actions as props.
- `bindComponentToStore(store, component, mapState, mapActions)`: Convenience wrapper that returns a function component already wired to the store.

### Routing
- `createRouter({ routes, mode, base })`: Configures the router. Each route can define `path`, `component`, and optional `onEnter`, `onLeave`, or `action` hooks.
- `createRouterView(router, { fallback })`: Produces a component that renders the current route.
- `createLinkComponent(router)`: Returns a component that renders navigable links using the router's navigation API.



## Extending the framework

- **Lifecycle hooks**: Add optional methods (for example, `componentDidMount`) to `Component` and invoke them from the renderer to support richer lifecycles.
- **Effects**: Build a small effect scheduler around the existing subscription system for asynchronous workflows.
- **Dev tooling**: Because the store exposes `subscribe`, it is straightforward to log state transitions or plug in time-travel debugging.
- **SSR**: Swap the renderer to produce HTML strings rather than DOM nodes, then hydrate on the client with the same virtual tree.

## Notes

- The router automatically falls back to hash mode when the History API is unavailable, ensuring broad browser support without extra configuration.
- All DOM interactions happen through the virtual DOM layer. Direct calls to `addEventListener` are confined to the event manager so that components maintain a consistent declarative API.
- State objects are frozen before being exposed to consumers, making accidental mutation easier to detect during development.

Feel free to explore the source files for deeper insight into each subsystem and adapt the code to fit your needs. Contributions and experiments are welcome!
