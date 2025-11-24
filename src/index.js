/* Public entrypoint that re-exports the core primitives (vdom, renderer,
 * component base, event manager, store, router) so apps can import from a
 * single place without poking individual internal modules. */
// Public surface of the mini framework.
export { h, createTextElement, TEXT_ELEMENT } from './core/vdom.js';
export { render, createApp } from './core/renderer.js';
export { Component, createComponent } from './core/component.js';
export { eventManager } from './core/events.js';
export {
  createStore,
  createActions,
  connect,
  bindComponentToStore,
} from './core/store.js';
export {
  createRouter,
  createRouterView,
  createLinkComponent,
  Router,
} from './core/router.js';
