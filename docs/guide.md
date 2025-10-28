# Mini Framework Documentation

This guide explains the core ideas behind the framework and shows how to build interfaces with it from scratch. By the end, you should be able to create elements, hand wire events, nest layouts, and understand why the system behaves the way it does.

## Feature Overview

- **Virtual DOM renderer** – describe the UI with `h(type, props, ...children)` and let the reconciler apply minimal DOM mutations.
- **Components** – write stateless functions or extend `Component` for local state and lifecycle-style updates via `setState`.
- **Event delegation** – declare events with `onClick`, `onInput`, etc.; a single event manager handles wiring and cleanup.
- **State management** – `createStore` exposes predictable `getState`, `setState`, `dispatch`, and `connect` helpers for shared data.
- **Routing** – map URLs to components using `createRouter`, render matches with `createRouterView`, and navigate with `createLinkComponent`.

Remember to import everything from `src/index.js`:

```javascript
import {
  h,
  render,
  createApp,
  Component,
  createStore,
  connect,
  createRouter,
  createRouterView,
  createLinkComponent,
} from './src/index.js';
```

## Creating an Element

Use the `h` helper to describe DOM nodes. The first argument is the tag name (or a component), the second is a props object, followed by any number of children.

```javascript
const helloCard = h(
  'div',
  { className: 'card' },
  h('h2', {}, 'Hello there!'),
  h('p', {}, 'This element was produced with the virtual DOM helper.')
);

render(helloCard, document.querySelector('#app'));
```

When `render` runs, the framework turns the virtual tree into real DOM nodes inside `#app`.

## Nesting Elements

Children can be other calls to `h`, arrays, or component functions. This makes it easy to create reusable pieces.

```javascript
const Avatar = ({ name }) =>
  h(
    'div',
    { className: 'avatar' },
    h('span', { className: 'avatar__icon' }, name.charAt(0)),
    h('strong', {}, name)
  );

const TeamList = ({ members }) =>
  h(
    'section',
    { className: 'team' },
    h('h3', {}, 'Team members'),
    h(
      'div',
      { className: 'team__grid' },
      members.map((member) => h(Avatar, { key: member.id, name: member.name }))
    )
  );
```

Because children are arrays here, the renderer flattens them and keeps their order. Keys help the diffing algorithm understand which child corresponds to which DOM node during updates.

## Adding Attributes

Pass attributes through the props object. Use `className` for CSS classes, camelCase for DOM properties, and plain strings for HTML attributes.

```javascript
const banner = h('div', {
  id: 'welcome-banner',
  className: 'banner hero',
  role: 'status',
  'aria-live': 'polite',
  style: { padding: '12px', background: '#eef3ff' },
}, 'Welcome!');
```

The renderer decides whether to assign through properties or attributes, and it keeps styles in sync by patching individual values instead of replacing the whole `style` string.

## Creating an Event

Events are declared with `on<EventName>` props. Behind the scenes the event manager attaches a single listener to the mount root and dispatches to matching nodes, so you never call `addEventListener` directly.

```javascript
const ClickCounter = ({ count, onIncrement }) =>
  h(
    'button',
    {
      className: 'btn',
      onClick: () => onIncrement(count + 1),
    },
    `Clicked ${count} times`
  );
```

If you need to trigger the handler manually (for tests, for example), use `eventManager.trigger(domNode, 'click', detail)`.

## Handling Component State

Extend `Component` when you need local state or lifecycle-style behavior.

```javascript
class Toggle extends Component {
  initialState() {
    return { on: false };
  }

  handleToggle = () => {
    this.setState((state) => ({ on: !state.on }));
  };

  render() {
    return h(
      'button',
      { className: 'btn', onClick: this.handleToggle },
      this.state.on ? 'On' : 'Off'
    );
  }
}
```

`setState` merges your partial update and asks the renderer to diff the component again. Because the renderer batches through the root container, only the changed DOM nodes are touched.

## Working with the Global Store

The store keeps shared data in one place. Subscribe components with `connect`.

```javascript
const store = createStore({ count: 0 });

const actions = {
  increment: () => store.setState((state) => ({ count: state.count + 1 })),
};

const Counter = connect(
  store,
  (state) => ({ count: state.count }),
  () => actions
)(({ count, increment }) =>
  h(
    'button',
    { className: 'btn', onClick: increment },
    `Count: ${count}`
  )
);
```

Every time the store changes, connected components receive the latest slice and re-render if the mapped props changed.

## Routing Basics

Use the router to synchronize URLs with components.

```javascript
const router = createRouter({
  mode: 'history',
  routes: [
    { path: '/', component: Counter },
    { path: '/about', component: () => h('p', {}, 'About this app') },
  ],
});

const RouterView = createRouterView(router);
const Link = createLinkComponent(router);

const App = () =>
  h(
    'div',
    {},
    h('nav', {},
      h(Link, { to: '/' }, 'Home'),
      h(Link, { to: '/about' }, 'About')
    ),
    h(RouterView)
  );

router.start();
createApp(App).mount('#app');
```

Navigation is declarative: clicking a `<Link>` updates the URL, the router matches the new path, and `RouterView` re-renders with the appropriate component.

## Why It Works

1. **Virtual DOM diffing** – Each render call produces a lightweight tree. The renderer compares the new tree to the previous one, finds the minimal set of changes, and applies them to the real DOM. This keeps updates fast and predictable.
2. **Event delegation** – Instead of registering many listeners, the event manager keeps one listener per event type on the root container and walks up the DOM tree until it finds a node with a matching handler. That lowers memory usage and simplifies cleanup.
3. **Immutable-ish state** – The store freezes state snapshots and performs shallow comparisons. By discouraging mutation, it can quickly detect when re-renders are necessary.
4. **Component boundaries** – Components wrap both render logic and state transitions. When a component updates, the renderer knows exactly which subtree to reconcile.
5. **URL synchronization** – The router watches history or hash changes, parses the path, and notifies subscribers. Because route transitions also go through the virtual DOM, the UI stays consistent with navigation actions.

Together these ideas allow you to build interactive interfaces without manual DOM manipulation or ad-hoc event plumbing. Focus on describing the desired UI and the framework handles the rest.
