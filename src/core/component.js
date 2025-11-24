/* Component is the tiny base class for stateful UI: it tracks props/state,
 * exposes setState/forceUpdate hooks that notify the renderer via an injected
 * updater, and gives subclassers a predictable lifecycle entry point through
 * initialState and dispose. */
// Base class for stateful components rendered by the framework.
export class Component {
  constructor(props = {}) {
    this.props = props;
    const initial = this.initialState();
    this.state = initial && typeof initial === 'object' ? { ...initial } : {};
    this.__updater = null;
  }

  // Subclasses can override to define starting state.
  initialState() {
    return {};
  }

  // Injected by the renderer so setState can trigger a rerender.
  setUpdater(updater) {
    this.__updater = updater;
  }

  // Merge partial state (or updater fn) then schedule a render.
  setState(partial) {
    const patch =
      typeof partial === 'function' ? partial({ ...this.state }, this.props) : partial;

    if (patch && typeof patch === 'object') {
      this.state = { ...this.state, ...patch };
    }

    this.scheduleUpdate();
  }

  // Force a render without changing state.
  forceUpdate() {
    this.scheduleUpdate();
  }

  // Ask the renderer to queue a rerender if possible.
  scheduleUpdate() {
    if (typeof this.__updater === 'function') {
      this.__updater();
    }
  }

  dispose() {
    // Subclasses can override to perform cleanup.
  }

  render() {
    throw new Error('Component subclasses must implement render().');
  }
}

// Wrap a plain object definition in a Component subclass.
export const createComponent = (definition) => {
  if (!definition || typeof definition.render !== 'function') {
    throw new Error('createComponent expects an object with a render(props, state, setState) function.');
  }

  // Wrap a definition object in a Component subclass to share lifecycle/state helpers.
  return class extends Component {
    initialState() {
      if (typeof definition.initialState === 'function') {
        return definition.initialState(this.props);
      }
      return super.initialState();
    }

    render() {
      return definition.render(this.props, this.state, this.setState.bind(this));
    }
  };
};
