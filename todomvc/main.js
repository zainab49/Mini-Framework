// Import core primitives from the mini framework:
// - h: virtual DOM factory
// - Component: stateful class base
// - createStore/createActions/connect: state container + bindings
// - createRouter/createRouterView/createLinkComponent: client-side routing
// - createApp: mount helper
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

const FILTERS = {
  all: () => true,
  active: (todo) => !todo.completed,
  completed: (todo) => todo.completed,
};

// Store keeps todos + editing state; actions below mutate it.
const store = createStore({
  todos: [],
  editingId: null,
});

let nextId = 0;
let router;
let Link;
let RouterView;

// Action creators (wrapped with createActions) mutate store via setState.
const actions = createActions(store, {
  addTodo: (title) => (setState, getState) => {
    const trimmed = title.trim();
    if (!trimmed) return;

    const todo = {
      id: (nextId += 1),
      title: trimmed,
      completed: false,
    };

    setState((state) => ({
      todos: [...state.todos, todo],
    }));
  },
  toggleTodo: (id) => (setState) => {
    setState((state) => ({
      todos: state.todos.map((todo) =>
        todo.id === id ? { ...todo, completed: !todo.completed } : todo
      ),
    }));
  },
  toggleAll: (completed) => (setState) => {
    setState((state) => ({
      todos: state.todos.map((todo) => ({ ...todo, completed })),
    }));
  },
  removeTodo: (id) => (setState) => {
    setState((state) => ({
      todos: state.todos.filter((todo) => todo.id !== id),
    }));
  },
  clearCompleted: () => (setState) => {
    setState((state) => ({
      todos: state.todos.filter((todo) => !todo.completed),
    }));
  },
  startEditing: (id) => () => {
    store.setState({ editingId: id });
  },
  stopEditing: () => () => {
    store.setState({ editingId: null });
  },
  updateTodo: (id, title) => (setState) => {
    const trimmed = title.trim();
    if (!trimmed) {
      setState((state) => ({
        todos: state.todos.filter((todo) => todo.id !== id),
        editingId: null,
      }));
      return;
    }

    setState((state) => ({
      todos: state.todos.map((todo) =>
        todo.id === id ? { ...todo, title: trimmed } : todo
      ),
      editingId: null,
    }));
  },
});

// Component: controlled input that adds new todos on Enter.
class NewTodoInput extends Component {
  initialState() {
    return { text: '' };
  }

  handleInput = (event) => {
    this.setState({ text: event.target.value });
  };

  handleKeyDown = (event) => {
    if (event.key === 'Enter') {
      this.props.onSubmit(this.state.text);
      this.setState({ text: '' });
    }
  };

  render() {
    return h('input', {
      id: 'new-todo',
      className: 'new-todo',
      placeholder: 'What needs to be done?',
      value: this.state.text,
      autoFocus: true,
      onInput: this.handleInput,
      onKeyDown: this.handleKeyDown,
    });
  }
}

// Component: single todo row with toggle/edit/delete logic.
class TodoItem extends Component {
  initialState() {
    return { draft: this.props.todo.title };
  }

  handleToggle = () => {
    this.props.toggleTodo(this.props.todo.id);
  };

  handleDestroy = () => {
    this.props.removeTodo(this.props.todo.id);
  };

  handleDoubleClick = (event) => {
    const target = event.target;
    if (target?.closest('.toggle') || target?.closest('.destroy')) {
      return;
    }

    const currentValue = this.props.todo.title;
    this.props.startEditing(this.props.todo.id);
    this.setState({ draft: currentValue });

    const focusTask = () => {
      const item = event.target?.closest('li');
      const input = item?.querySelector('.edit');
      if (input) {
        input.focus();
        const length = currentValue.length;
        if (typeof input.setSelectionRange === 'function') {
          input.setSelectionRange(length, length);
        }
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(focusTask);
    } else {
      setTimeout(focusTask, 0);
    }
  };

  handleInput = (event) => {
    this.setState({ draft: event.target.value });
  };

  handleKeyDown = (event) => {
    if (event.key === 'Enter') {
      this.props.updateTodo(this.props.todo.id, this.state.draft);
    } else if (event.key === 'Escape') {
      this.props.stopEditing();
      this.setState({ draft: this.props.todo.title });
    }
  };

  handleBlur = () => {
    if (this.props.editing) {
      this.props.updateTodo(this.props.todo.id, this.state.draft);
    }
  };

  render() {
    const { todo, editing } = this.props;
    const className = [
      todo.completed ? 'completed' : '',
      editing ? 'editing' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return h(
      'li',
      { className, onDblClick: this.handleDoubleClick },
      h(
        'div',
        { className: 'view' },
        h('input', {
          className: 'toggle',
          type: 'checkbox',
          checked: todo.completed,
          onChange: this.handleToggle,
        }),
        h('label', {}, todo.title),
        h('button', { className: 'destroy', onClick: this.handleDestroy })
      ),
      h('input', {
        className: 'edit',
        value: this.state.draft,
        autoFocus: editing,
        onInput: this.handleInput,
        onKeyDown: this.handleKeyDown,
        onBlur: this.handleBlur,
      })
    );
  }
}

// Functional component: renders the list of TodoItem components.
const TodoList = ({
  todos,
  editingId,
  toggleTodo,
  removeTodo,
  startEditing,
  stopEditing,
  updateTodo,
}) =>
  h(
    'ul',
    { id: 'todo-list', className: 'todo-list' },
    todos.map((todo) =>
      h(TodoItem, {
        key: todo.id,
        todo,
        editing: editingId === todo.id,
        toggleTodo,
        removeTodo,
        startEditing,
        stopEditing,
        updateTodo,
      })
    )
  );

// Functional component: footer with counts, filters, and clear button.
const TodoFooter = ({ remaining, hasCompleted, clearCompleted, filter, hidden }) =>
  h(
    'footer',
    { id: 'footer', className: 'footer', hidden },
    h(
      'span',
      { id: 'todo-count', className: 'todo-count' },
      h('strong', {}, String(remaining)),
      ` item${remaining === 1 ? '' : 's'} left`
    ),
    h(
      'ul',
      { id: 'filters', className: 'filters' },
      ['all', 'active', 'completed'].map((type) =>
        h(
          'li',
          { key: type },
          h(
            Link,
            {
              to: type === 'all' ? '/' : `/${type}`,
              className: filter === type ? 'selected' : '',
            },
            type.charAt(0).toUpperCase() + type.slice(1)
          )
        )
      )
    ),
    hasCompleted
      ? h(
          'button',
          {
            id: 'clear-completed',
            className: 'clear-completed',
            onClick: clearCompleted,
          },
          'Clear completed'
        )
      : null
  );

// Main view component: composes input, list, footer, and toggle-all.
const TodoAppView = ({
  todos,
  editingId,
  addTodo,
  toggleTodo,
  toggleAll,
  removeTodo,
  clearCompleted,
  startEditing,
  stopEditing,
  updateTodo,
  filter,
}) => {
  const hasTodos = todos.length > 0;
  const completedCount = todos.filter((todo) => todo.completed).length;
  const remaining = todos.length - completedCount;

  const visibleTodos = todos.filter(FILTERS[filter]);

  return h(
    'section',
    { id: 'todoapp', className: 'todoapp' },
    h(
      'header',
      { id: 'header', className: 'header' },
      h('h1', {}, 'todos'),
      h(NewTodoInput, { onSubmit: addTodo })
    ),
    hasTodos
      ? h(
          'section',
          { id: 'main', className: 'main' },
          h('input', {
            id: 'toggle-all',
            className: 'toggle-all',
            type: 'checkbox',
            checked: remaining === 0,
            onChange: (event) => toggleAll(event.target.checked),
          }),
          h('label', { htmlFor: 'toggle-all' }, 'Mark all as complete'),
          h(TodoList, {
            todos: visibleTodos,
            editingId,
            toggleTodo,
            removeTodo,
            startEditing,
            stopEditing,
            updateTodo,
          })
        )
      : null,
    h(TodoFooter, {
      remaining,
      hasCompleted: completedCount > 0,
      clearCompleted,
      filter,
      hidden: !hasTodos,
    })
  );
};

// Map store + router state into props for the connected app component.
const mapStateToProps = (state) => {
  const route = router?.getCurrent();
  let filter = 'all';
  if (route?.pathname === '/active') filter = 'active';
  if (route?.pathname === '/completed') filter = 'completed';
  return {
    todos: state.todos,
    editingId: state.editingId,
    filter,
  };
};

// Connect binds store state/actions into the TodoApp view component.
const TodoApp = connect(
  store,
  mapStateToProps,
  () => ({
    ...actions,
  })
)(TodoAppView);

// Router provides hash-based filters (/active, /completed).
router = createRouter({
  mode: 'hash',
  routes: [
    { path: '/', component: TodoApp },
    { path: '/active', component: TodoApp },
    { path: '/completed', component: TodoApp },
  ],
});

// Framework router helpers: view renders matched component; Link builds <a>.
RouterView = createRouterView(router);
Link = createLinkComponent(router);

// Root wraps router view so createApp can mount it.
const Root = () => h(RouterView);

router.start();
createApp(Root).mount('#app');
