import { Component } from './component.js';
import { h } from './vdom.js';

/* Router parses paths, matches route tables, and exposes lightweight view/link
 * helpers. It keeps the URL in sync with virtual DOM renders, handling history
 * mode or hash-based navigation with minimal bookkeeping. */
// Client-side router utilities and components.
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// Remove leading/trailing slashes for consistent path handling.
const trimSlashes = (value = '') => value.replace(/^\/+/, '').replace(/\/+$/, '');

// Normalize arbitrary path strings into a rooted pathname.
const normalizePathname = (value = '/') => {
  const trimmed = trimSlashes(value);
  return trimmed ? `/${trimmed}` : '/';
};

// Normalize a base path to a leading-slash form.
const normalizeBase = (base = '/') => {
  if (!base) return '/';
  if (base === '/') return '/';
  return `/${trimSlashes(base)}`;
};

// Escape regexp special chars inside a path segment.
const escapeRegex = (value) => value.replace(/([.+?^=!:${}()[\]|/\\])/g, '\\$1');

// Convert a path pattern into a regexp matcher with named keys.
const compilePath = (path) => {
  if (!path || path === '/') {
    return { regex: /^\/?$/, keys: [] };
  }

  if (path === '*') {
    return { regex: /^.*$/, keys: ['wildcard'] };
  }

  const normalized = normalizePathname(path);
  const segments = normalized.split('/').filter(Boolean);
  const keys = [];

  let pattern = '';
  segments.forEach((segment) => {
    pattern += '/';
    if (segment.startsWith(':')) {
      keys.push(segment.slice(1));
      pattern += '([^/]+)';
    } else if (segment === '*') {
      keys.push('wildcard');
      pattern += '(.*)';
    } else {
      pattern += escapeRegex(segment);
    }
  });

  const allowTrailing = path.endsWith('*') ? '' : '/?';
  const regex = new RegExp(`^${pattern || '/'}${allowTrailing}$`);
  return { regex, keys };
};

// Turn a query string into a plain object (supports repeated keys).
const parseQuery = (queryString = '') => {
  const query = {};
  if (!queryString) return query;
  const searchParams = new URLSearchParams(queryString);
  searchParams.forEach((value, key) => {
    if (query[key] !== undefined) {
      if (!Array.isArray(query[key])) {
        query[key] = [query[key]];
      }
      query[key].push(value);
    } else {
      query[key] = value;
    }
  });
  return query;
};

// Convert a query object back into a query string.
const buildQueryString = (query = {}) => {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined || value === null) {
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item) => {
        params.append(key, item);
      });
    } else {
      params.append(key, value);
    }
  });
  const output = params.toString();
  return output;
};

// Split an href/hash into normalized pathname and query string pieces.
// Split a path/hash into pathname and query pieces.
const parseLocation = (input = '/') => {
  let raw = input;
  if (raw.startsWith('#')) {
    raw = raw.slice(1);
  }
  const [pathnamePart, queryPart = ''] = raw.split('?');
  const pathname = normalizePathname(pathnamePart || '/');
  const queryString = queryPart.replace(/^#/, '');
  return { pathname, queryString };
};

// Find the first route whose pattern matches a pathname.
const matchRoutes = (pathname, routes) => {
  for (const route of routes) {
    const { regex, keys } = route.matcher;
    const match = regex.exec(pathname);
    if (match) {
      const params = {};
      keys.forEach((key, index) => {
        params[key] = decodeURIComponent(match[index + 1] || '');
      });
      return { route, params };
    }
  }
  return null;
};

// Ignore clicks that should fall back to the browser (new tab, modifiers, etc).
const shouldHandleLink = (event) => {
  if (!event) return false;
  if (event.defaultPrevented) return false;
  if (event.button !== undefined && event.button !== 0) return false;
  if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return false;
  return true;
};

const normalizeRoute = (route) => {
  if (typeof route === 'string') {
    return {
      path: route,
      component: null,
    };
  }

  if (isObject(route) && typeof route.path === 'string') {
    return {
      name: route.name || null,
      path: route.path,
      component: route.component || null,
      onEnter: route.onEnter || null,
      onLeave: route.onLeave || null,
      action: route.action || null,
    };
  }

  throw new Error('Invalid route definition. Expected a string path or an object with a path property.');
};

const supportsHistory = () =>
  typeof window !== 'undefined' && !!(window.history && typeof window.history.pushState === 'function');

// Core router that tracks history state and notifies listeners on navigation.
class MiniRouter {
  // Build a router with route table, mode, and base path.
  constructor({ routes = [], mode = 'history', base = '/' } = {}) {
    this.base = normalizeBase(base);
    this.mode = mode === 'history' && supportsHistory() ? 'history' : 'hash';
    this.routes = [];
    this.listeners = new Set();
    this.current = null;
    this.started = false;
    this.pendingState = null;
    this.handleLocationChange = this.handleLocationChange.bind(this);

    routes.forEach((route) => this.add(route));
  }

  // Add a new route definition.
  add(route) {
    const normalized = normalizeRoute(route);
    normalized.matcher = compilePath(normalized.path);
    this.routes.push(normalized);
    return this;
  }

  // Begin listening to URL changes.
  start() {
    if (typeof window === 'undefined' || this.started) return this.current;
    this.started = true;
    const eventName = this.mode === 'history' ? 'popstate' : 'hashchange';
    window.addEventListener(eventName, this.handleLocationChange);
    return this.updateFromLocation({ silent: true });
  }

  // Stop listening to URL changes.
  stop() {
    if (typeof window === 'undefined' || !this.started) return;
    const eventName = this.mode === 'history' ? 'popstate' : 'hashchange';
    window.removeEventListener(eventName, this.handleLocationChange);
    this.started = false;
  }

  // Subscribe to navigation changes (returns unsubscribe).
  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    if (this.current) {
      listener(this.current);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  // Read the current matched context.
  getCurrent() {
    return this.current;
  }

  // Push a new location into history/hash.
  navigate(target, options = {}) {
    return this.changeLocation(target, { ...options, replace: false });
  }

  // Replace the current history entry.
  replace(target, options = {}) {
    return this.changeLocation(target, { ...options, replace: true });
  }

  // Go back one entry if possible.
  back() {
    if (typeof window !== 'undefined') {
      window.history.back();
    }
  }

  // Go forward one entry if possible.
  forward() {
    if (typeof window !== 'undefined') {
      window.history.forward();
    }
  }

  // Jump delta steps in history.
  go(delta) {
    if (typeof window !== 'undefined') {
      window.history.go(delta);
    }
  }

  // Resolve a target into a match context without navigation.
  resolve(target) {
    const normalizedTarget = this.normalizeTarget(target);
    const fullPath = `${normalizedTarget.pathname}${
      normalizedTarget.queryString ? `?${normalizedTarget.queryString}` : ''
    }`;
    return this.match(fullPath, normalizedTarget.state);
  }

  // Build an href string for a target respecting mode/base.
  toHref(target, options = {}) {
    const normalizedTarget = this.normalizeTarget(target, options);
    const path = this.applyBase(normalizedTarget.pathname);
    const search = normalizedTarget.queryString ? `?${normalizedTarget.queryString}` : '';
    if (this.mode === 'history') {
      return `${path}${search}`;
    }
    return `#${normalizedTarget.pathname}${search}`;
  }

  // Produce link props (href/onClick) for an anchor.
  link(target, options = {}) {
    const href = this.toHref(target, options);
    return {
      href,
      onClick: (event) => {
        if (!shouldHandleLink(event)) return;
        event.preventDefault();
        this.navigate(target, options);
      },
    };
  }

  // Core navigation handler (history or hash).
  changeLocation(target, options = {}) {
    const normalizedTarget = this.normalizeTarget(target, options);
    this.pendingState = normalizedTarget.state;

    if (typeof window === 'undefined') {
      const fullPath = `${normalizedTarget.pathname}${
        normalizedTarget.queryString ? `?${normalizedTarget.queryString}` : ''
      }`;
      return this.applyContext(this.match(fullPath, normalizedTarget.state), options.silent);
    }

    if (this.mode === 'history') {
      const fullPath = this.applyBase(normalizedTarget.pathname);
      const search = normalizedTarget.queryString ? `?${normalizedTarget.queryString}` : '';
      if (options.replace) {
        window.history.replaceState(normalizedTarget.state || {}, '', `${fullPath}${search}`);
      } else {
        window.history.pushState(normalizedTarget.state || {}, '', `${fullPath}${search}`);
      }
      return this.updateFromLocation({ state: normalizedTarget.state, silent: options.silent });
    }

    const hashPath = `${normalizedTarget.pathname}${
      normalizedTarget.queryString ? `?${normalizedTarget.queryString}` : ''
    }`;
    if (options.replace && typeof window.location.replace === 'function') {
      window.location.replace(`#${hashPath}`);
    } else {
      window.location.hash = `#${hashPath}`;
    }
    return this.updateFromLocation({ state: normalizedTarget.state, silent: options.silent });
  }

  // Popstate/hashchange handler.
  handleLocationChange(event) {
    const state = event?.state;
    this.updateFromLocation({ state });
  }

  // Read current URL and apply matching route.
  updateFromLocation({ state = null, silent = false } = {}) {
    if (typeof window === 'undefined') return null;
    const path = this.getLocationPath();
    const context = this.match(path, state);
    return this.applyContext(context, silent);
  }

  // Return the pathname+search based on mode/base.
  getLocationPath() {
    if (typeof window === 'undefined') return '/';
    if (this.mode === 'history') {
      const { pathname, search } = window.location;
      const stripped = this.stripBase(pathname);
      return `${stripped}${search || ''}`;
    }

    const hash = window.location.hash || '';
    return hash ? hash.slice(1) : '/';
  }

  // Compute the routing context for a path.
  match(path, state = null) {
    const { pathname, queryString } = parseLocation(path);
    const query = parseQuery(queryString);
    const matched = matchRoutes(pathname, this.routes);
    const fullPath = `${pathname}${queryString ? `?${queryString}` : ''}`;

    const context = {
      fullPath,
      pathname,
      query,
      params: matched?.params || {},
      route: matched?.route || null,
      component: matched?.route?.component || null,
      state: state ?? this.pendingState ?? null,
    };

    this.pendingState = null;

    if (context.route?.action) {
      context.route.action(context, this);
    }

    return context;
  }

  // Update current context, firing hooks/listeners.
  applyContext(context, silent = false) {
    if (!context) return null;
    const previous = this.current;
    const routeChanged = previous?.route !== context.route || previous?.fullPath !== context.fullPath;

    if (routeChanged && previous?.route?.onLeave) {
      previous.route.onLeave(previous, context);
    }

    this.current = context;

    if (routeChanged && context.route?.onEnter) {
      context.route.onEnter(context, previous);
    }

    if (!silent) {
      this.listeners.forEach((listener) => listener(context));
    }

    return context;
  }

  // Remove configured base from a pathname.
  stripBase(pathname) {
    const normalized = normalizePathname(pathname);
    if (this.base === '/' || !normalized.startsWith(this.base)) {
      return normalized;
    }
    const stripped = normalized.slice(this.base.length) || '/';
    return normalizePathname(stripped);
  }

  // Prefix a pathname with the configured base.
  applyBase(pathname) {
    if (this.base === '/') return pathname === '/' ? '/' : pathname;
    if (pathname === '/') return this.base;
    return `${this.base}${pathname}`;
  }

  // Normalize a navigation target into pathname/query/state.
  normalizeTarget(target, options = {}) {
    let baseTarget = target;
    if (typeof target === 'function') {
      baseTarget = target(this.current);
    }

    if (typeof baseTarget !== 'string' && !isObject(baseTarget)) {
      throw new Error('Router navigation target must be a string, object, or function returning either.');
    }

    const routeTarget = typeof baseTarget === 'string' ? { path: baseTarget } : baseTarget;
    const { pathname: rawPathname, queryString: rawQuery } = parseLocation(routeTarget.path || '/');
    const initialQuery = parseQuery(rawQuery);
    const mergedQuery = {
      ...initialQuery,
      ...(routeTarget.query || {}),
      ...(options.query || {}),
    };
    const queryString = buildQueryString(mergedQuery);

    return {
      pathname: rawPathname,
      queryString,
      state: routeTarget.state ?? options.state ?? null,
    };
  }
}

export const createRouter = (options = {}) => new MiniRouter(options);

// Bridge the router into the component tree and rerender on route changes.
export const createRouterView = (router, { fallback = null } = {}) => {
  if (!router) {
    throw new Error('createRouterView expects a router instance.');
  }

  return class RouterView extends Component {
    constructor(props) {
      super(props);
      this.unsubscribe = null;
      this.match = router.getCurrent() || null;
    }

    ensureSubscription() {
      if (this.unsubscribe) return;
      this.unsubscribe = router.subscribe((context) => {
        this.match = context;
        this.forceUpdate();
      });
    }

    render() {
      this.ensureSubscription();
      const context = this.match;
      if (!context || !context.route?.component) {
        return typeof fallback === 'function' ? fallback() : fallback;
      }

      const RouteComponent = context.route.component;
      return h(RouteComponent, {
        ...this.props,
        params: context.params,
        query: context.query,
        route: context.route,
        state: context.state,
        navigate: router.navigate.bind(router),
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

// Produce a lightweight anchor component wired up to router navigation.
export const createLinkComponent = (router) => {
  if (!router) {
    throw new Error('createLinkComponent expects a router instance.');
  }

  return (props = {}) => {
    const { to, children = [], replace = false, state = null, query = null, ...rest } = props;
    const normalizedChildren = Array.isArray(children) ? children : [children];
    const { href, onClick } = router.link(to, { replace, state, query });

    return h(
      'a',
      {
        ...rest,
        href,
        onClick,
      },
      ...normalizedChildren
    );
  };
};

export { MiniRouter as Router };
