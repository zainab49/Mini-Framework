# Mini Framework Beginner Guide

Welcome! This guide walks you from an empty page to a small app so you can SEE and FEEL how the framework works. Follow the steps in order, copy the snippets, and you'll have something running quickly.

## 1. Before You Start
- **Prereqs:** Basic JavaScript + DOM knowledge, `npm install` already done.
- **Files we'll touch:** `index.html` with a `<div id="app"></div>`, `main.js` that will import the framework.
- **Import all helpers:**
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

## 2. Your First Render ("Hello, Mini Framework!")
```javascript
const helloCard = h(
  'div',
  { className: 'card' },
  h('h2', {}, 'Hello there!'),
  h('p', {}, 'This UI was created with the virtual DOM helper.')
);

render(helloCard, document.querySelector('#app'));
```
`h` creates a virtual node, and `render` turns it into real DOM inside `#app`.

## 3. Grouping UI with Components
Stateless function components return `h(...)` trees.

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

render(
  h(TeamList, {
    members: [
      { id: 1, name: 'Ada' },
      { id: 2, name: 'Grace' },
    ],
  }),
  document.querySelector('#app')
);
```
Arrays of children are flattened automatically; `key` helps the diffing algorithm keep the right DOM node paired to the right data.

## 4. Styling and Attributes
All attributes live in the second argument of `h(tag, props, ...children)`.

```javascript
const banner = h(
  'div',
  {
    id: 'welcome-banner',
    className: 'banner hero',
    role: 'status',
    'aria-live': 'polite',
    style: { padding: '12px', background: '#eef3ff' },
  },
  'Welcome!'
);
```
Use camelCase for DOM properties (`className`, `onClick`) and plain strings for HTML attributes.

## 5. Handling Events
Events use `on<EventName>` props.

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
The framework installs one delegated listener at the root; you never call `addEventListener`.

## 6. Local State with Class Components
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

createApp(Toggle).mount('#app');
```
`setState` schedules a re-render; only the changed DOM is updated.

## 7. Shared State with `createStore`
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
  h('button', { className: 'btn', onClick: increment }, `Count: ${count}`)
);

createApp(Counter).mount('#app');
```
`connect` subscribes to the store; only changed slices trigger renders.

## 8. Adding Routing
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
    h(
      'nav',
      {},
      h(Link, { to: '/' }, 'Home'),
      h(Link, { to: '/about' }, 'About')
    ),
    h(RouterView)
  );

router.start();
createApp(App).mount('#app');
```
`Link` updates the URL; `RouterView` renders whichever component matches the path.

## 9. How Everything Stays Fast
- **Virtual DOM diffing** compares new trees to previous ones for minimal DOM updates.
- **Event delegation** keeps one listener per event type and dispatches by walking the DOM tree.
- **Immutable-ish state** freezes snapshots and uses shallow comparisons to spot changes quickly.
- **Component boundaries** localize updates to a single subtree.
- **URL synchronization** binds router events to the virtual DOM so navigation stays in sync.

## 10. Next Steps
1. Build a tiny Todo list with a shared store.
2. Add routing for `/completed` vs `/all`.
3. Write your own effect helper (logging, analytics) using `Component`.

Keep experimenting! The framework does the bookkeeping so you can focus on describing the UI you want.

