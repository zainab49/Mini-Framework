import { Component } from './component.js';
import { h } from './vdom.js';

// Tiny reactive state container with connect-style bindings.
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

const freezeState = (state) => Object.freeze({ ...state });

const shallowEqual = (a, b) => {
  if (a === b) return true;
  if (!isObject(a) || !isObject(b)) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) => Object.is(a[key], b[key]));
};

const resolveNextState = (update, state, { replace = false } = {}) => {
  if (typeof update === 'function') {
    const result = update(state);
    return result === undefined ? state : result;
  }

  if (replace) {
    return update;
  }

  if (isObject(update)) {
    return { ...state, ...update };
  }

  return state;
};

// Create a store with immutable state snapshots and subscription support.
export const createStore = (initialState = {}, reducer) => {
  let state = freezeState(initialState);
  const listeners = new Set();

  const notify = () => {
    listeners.forEach((listener) => listener(state));
  };

  const setState = (update, options = {}) => {
    const nextState = resolveNextState(update, state, options);
    if (nextState === undefined) {
      return state;
    }

    if (!isObject(nextState)) {
      throw new Error('Store state must be a plain object.');
    }

    if (!shallowEqual(nextState, state)) {
      state = freezeState(nextState);
      notify();
    }

    return state;
  };

  const dispatch = (action) => {
    if (typeof action === 'function') {
      return action(dispatch, getState);
    }

    if (typeof reducer === 'function') {
      const nextState = reducer(state, action);
      return setState(nextState, { replace: true });
    }

    if (isObject(action)) {
      return setState(action);
    }

    throw new Error('Dispatch expects a function action, a reducer, or a partial state object.');
  };

  const getState = () => state;

  const subscribe = (listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    getState,
    setState,
    dispatch,
    subscribe,
  };
};

// Wrap action creators so they can access setState/getState/dispatch.
export const createActions = (store, actions = {}) => {
  const bound = {};

  Object.keys(actions).forEach((key) => {
    const creator = actions[key];
    if (typeof creator !== 'function') return;

    bound[key] = (...args) => {
      const result = creator(...args);
      if (typeof result === 'function') {
        return result(store.setState, store.getState, store.dispatch);
      }
      if (isObject(result)) {
        return store.dispatch(result);
      }
      return result;
    };
  });

  return bound;
};

// Higher-order component that maps store state/action creators into props.
export const connect =
  (store, mapStateToProps = (state) => state, mapActionsToProps) =>
  (WrappedComponent) => {
    if (typeof WrappedComponent !== 'function') {
      throw new Error('connect expects a component function or class.');
    }

    return class StoreConnector extends Component {
      constructor(props) {
        super(props);
        this.unsubscribe = null;
        this.mapped = mapStateToProps(store.getState(), props);
        this.boundActions =
          typeof mapActionsToProps === 'function'
            ? mapActionsToProps({
                dispatch: store.dispatch,
                setState: store.setState,
                getState: store.getState,
              })
            : {};
      }

      subscribeIfNeeded() {
        if (this.unsubscribe) return;
        this.unsubscribe = store.subscribe((nextState) => {
          const mapped = mapStateToProps(nextState, this.props);
          if (!shallowEqual(mapped, this.mapped)) {
            this.mapped = mapped;
            this.forceUpdate();
          }
        });
      }

      render() {
        this.subscribeIfNeeded();
        const nextMapped = mapStateToProps(store.getState(), this.props);
        if (!shallowEqual(nextMapped, this.mapped)) {
          this.mapped = nextMapped;
        }

        return h(WrappedComponent, {
          ...this.props,
          ...this.mapped,
          ...this.boundActions,
          store,
        });
      }

      dispose() {
        if (this.unsubscribe) {
          this.unsubscribe();
          this.unsubscribe = null;
        }
      }
    };
  };

// Convenience wrapper that returns a connected functional component factory.
export const bindComponentToStore = (store, component, mapStateToProps, mapActionsToProps) => {
  const connectorFactory = connect(store, mapStateToProps, mapActionsToProps);
  const Connected = connectorFactory(component);
  return (props) => h(Connected, props);
};
