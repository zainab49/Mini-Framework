import {
  h,
  createApp,
  Component,
  createStore,
  createActions,
  connect,
  createRouter,
  createRouterView,
  createLinkComponent,
} from '../src/index.js';

const store = createStore({
  count: 0,
  todos: [
    { id: 1, text: 'Read the documentation', done: false },
    { id: 2, text: 'Build something fun', done: true },
  ],
  filter: 'all',
});

const actions = createActions(store, {
  increment: (amount = 1) => (setState, getState) => {
    setState((state) => ({ count: state.count + amount }));
  },
  decrement: (amount = 1) => (setState, getState) => {
    setState((state) => ({ count: Math.max(0, state.count - amount) }));
  },
  addTodo: (text) => (setState, getState) => {
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    const next = {
      id: Date.now(),
      text: trimmed,
      done: false,
    };
    const current = getState();
    setState({
      todos: [...current.todos, next],
    });
  },
  toggleTodo: (id) => (setState, getState) => {
    setState((state) => ({
      todos: state.todos.map((todo) =>
        todo.id === id ? { ...todo, done: !todo.done } : todo
      ),
    }));
  },
  setFilter: (filter) => (setState) => {
    setState({ filter });
  },
  clearCompleted: () => (setState, getState) => {
    setState((state) => ({
      todos: state.todos.filter((todo) => !todo.done),
    }));
  },
});

const counterActions = {
  increment: actions.increment,
  decrement: actions.decrement,
};

const todoActions = {
  addTodo: actions.addTodo,
  toggleTodo: actions.toggleTodo,
  clearCompleted: actions.clearCompleted,
  setFilter: actions.setFilter,
};

const CounterView = ({ count, increment, decrement }) =>
  h(
    'section',
    { className: 'panel' },
    h('h2', { className: 'panel__title' }, 'Counter'),
    h(
      'div',
      { className: 'counter' },
      h(
        'button',
        { className: 'btn', onClick: () => decrement(1) },
        '-'
      ),
      h('span', { className: 'counter__value' }, count),
      h(
        'button',
        { className: 'btn primary', onClick: () => increment(1) },
        '+'
      )
    )
  );

class TodoForm extends Component {
  initialState() {
    return { text: '' };
  }

  handleInput = (event) => {
    this.setState({ text: event.target.value });
  };

  handleSubmit = (event) => {
    event.preventDefault();
    if (typeof this.props.addTodo === 'function') {
      this.props.addTodo(this.state.text);
      this.setState({ text: '' });
    }
  };

  render() {
    return h(
      'form',
      { className: 'todo-form', onSubmit: this.handleSubmit },
      h('input', {
        className: 'todo-form__input',
        type: 'text',
        placeholder: 'What needs to be done?',
        value: this.state.text,
        onInput: this.handleInput,
      }),
      h(
        'button',
        { type: 'submit', className: 'btn primary' },
        'Add'
      )
    );
  }
}

const filterTodos = (todos, filter) => {
  switch (filter) {
    case 'active':
      return todos.filter((todo) => !todo.done);
    case 'completed':
      return todos.filter((todo) => todo.done);
    default:
      return todos;
  }
};

const TodosView = ({
  todos,
  filter,
  addTodo,
  toggleTodo,
  clearCompleted,
  setFilter,
}) => {
  const visible = filterTodos(todos, filter);

  return h(
    'section',
    { className: 'panel' },
    h('h2', { className: 'panel__title' }, 'Tasks'),
    h(TodoForm, { addTodo }),
    h(
      'div',
      { className: 'todo-filters' },
      ['all', 'active', 'completed'].map((option) =>
        h(
          'button',
          {
            key: option,
            className: `btn filter ${filter === option ? 'active' : ''}`,
            onClick: () => setFilter(option),
          },
          option.toUpperCase()
        )
      )
    ),
    h(
      'ul',
      { className: 'todo-list' },
      visible.map((todo) =>
        h(
          'li',
          {
            key: todo.id,
            className: `todo-item ${todo.done ? 'done' : ''}`,
            onClick: () => toggleTodo(todo.id),
          },
          todo.text
        )
      )
    ),
    h(
      'button',
      { className: 'btn secondary', onClick: clearCompleted },
      'Clear completed'
    )
  );
};

const CounterPage = connect(
  store,
  (state) => ({ count: state.count }),
  () => counterActions
)(CounterView);

const TodosPage = connect(
  store,
  (state) => ({
    todos: state.todos,
    filter: state.filter,
  }),
  () => todoActions
)(TodosView);

const router = createRouter({
  mode: 'history',
  routes: [
    { path: '/', name: 'home', component: CounterPage },
    { path: '/todos', name: 'todos', component: TodosPage },
    {
      path: '*',
      name: 'not-found',
      component: () =>
        h(
          'section',
          { className: 'panel' },
          h('h2', { className: 'panel__title' }, 'Not found'),
          h('p', {}, 'Use the navigation links to pick a route.')
        ),
    },
  ],
});

const RouterView = createRouterView(router, {
  fallback: () => h('section', { className: 'panel' }, 'Loading...'),
});

const Link = createLinkComponent(router);

const Header = () =>
  h(
    'header',
    { className: 'header' },
    h('h1', { className: 'header__title' }, 'Mini Framework Demo'),
    h(
      'nav',
      { className: 'header__nav' },
      h(Link, { to: '/', className: 'nav__link' }, 'Counter'),
      h(Link, { to: '/todos', className: 'nav__link' }, 'Todos')
    )
  );

const App = () =>
  h(
    'div',
    { className: 'app-shell' },
    h(Header),
    h('main', { className: 'main' }, h(RouterView))
  );

router.start();

createApp(App).mount('#app');
