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

  setUpdater(updater) {
    this.__updater = updater;
  }

  setState(partial) {
    const patch =
      typeof partial === 'function' ? partial({ ...this.state }, this.props) : partial;

    if (patch && typeof patch === 'object') {
      this.state = { ...this.state, ...patch };
    }

    this.scheduleUpdate();
  }

  forceUpdate() {
    this.scheduleUpdate();
  }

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
