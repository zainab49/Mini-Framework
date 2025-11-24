import { h, createTextElement, TEXT_ELEMENT } from './vdom.js';
import { eventManager } from './events.js';

/* Renderer owns the virtual DOM diff: it normalizes VNodes, mounts components,
 * wires event props into the delegated event manager, and surgically updates
 * the real DOM via keyed reconciliation so updates stay fast and predictable. */
// Virtual DOM renderer responsible for diffing VNodes against the DOM.
const containerState = new WeakMap();

// Helpers to classify prop types.
const isEvent = (propName) => /^on[A-Z]/.test(propName);
const isStyle = (propName) => propName === 'style';
const isChildren = (propName) => propName === 'children';
const isKey = (propName) => propName === 'key';

// Decide if a prop should be assigned as a property instead of an attribute.
const shouldUseProperty = (dom, key, value) => key in dom && typeof value !== 'object';

// Normalize possibly null/singleton child collections into arrays.
const ensureArray = (value) => (Array.isArray(value) ? value : value ? [value] : []);

// Ensure null/boolean children become empty text nodes for consistent diffing.
const normalizeChild = (child) => {
  if (child === null || child === undefined || child === false || child === true) {
    return createTextElement('');
  }
  return child;
};

// Diff two VNodes and keep the parent DOM subtree up to date.
const reconcile = (parentDom, oldVNode, newVNode) => {
  if (!oldVNode) {
    const dom = createDom(newVNode, parentDom);
    parentDom.appendChild(dom);
    return dom;
  }

  if (!newVNode) {
    removeDom(oldVNode);
    return null;
  }

  if (shouldReplaceNode(oldVNode, newVNode)) {
    const dom = createDom(newVNode, parentDom);
    if (oldVNode.dom && oldVNode.dom.parentNode === parentDom) {
      parentDom.replaceChild(dom, oldVNode.dom);
    } else {
      parentDom.appendChild(dom);
    }
    removeDom(oldVNode);
    return dom;
  }

  if (typeof newVNode.type === 'function') {
    return updateComponent(parentDom, oldVNode, newVNode);
  }

  if (newVNode.type === TEXT_ELEMENT) {
    return updateTextNode(oldVNode, newVNode);
  }

  return updateElement(parentDom, oldVNode, newVNode);
};

// Decide if a DOM node needs to be fully replaced (type changed).
const shouldReplaceNode = (oldVNode, newVNode) => {
  if (oldVNode.type !== newVNode.type) return true;

  if (newVNode.type === TEXT_ELEMENT && oldVNode.props.nodeValue !== newVNode.props.nodeValue) {
    return true;
  }

  return false;
};

// Update an existing text node if its value changed.
const updateTextNode = (oldVNode, newVNode) => {
  const dom = (newVNode.dom = oldVNode.dom);
  if (oldVNode.props.nodeValue !== newVNode.props.nodeValue) {
    dom.nodeValue = newVNode.props.nodeValue;
  }
  return dom;
};

// Update a DOM element: sync props then reconcile its children.
const updateElement = (parentDom, oldVNode, newVNode) => {
  const dom = (newVNode.dom = oldVNode.dom);
  updateDomProperties(dom, oldVNode.props, newVNode.props);
  reconcileChildren(dom, oldVNode.props.children || [], newVNode.props.children || []);
  return dom;
};

// Sync DOM properties, attributes, and events for the given element.
const updateDomProperties = (dom, prevProps = {}, nextProps = {}) => {
  Object.keys(prevProps).forEach((name) => {
    if (isChildren(name) || isKey(name)) return;

    if (isEvent(name)) {
      const eventName = name.slice(2);
      if (!nextProps[name] || prevProps[name] !== nextProps[name]) {
        eventManager.unbind(dom, eventName);
      }
    } else if (isStyle(name)) {
      const prevStyle = prevProps.style || {};
      const nextStyle = nextProps.style || {};
      Object.keys(prevStyle).forEach((styleName) => {
        if (!(styleName in nextStyle)) {
          dom.style[styleName] = '';
        }
      });
    } else if (!(name in nextProps)) {
      if (name === 'value') {
        dom.value = '';
      } else if (name === 'checked') {
        dom.checked = false;
      } else {
        dom.removeAttribute(name);
      }
    }
  });

  Object.keys(nextProps).forEach((name) => {
    if (isChildren(name) || isKey(name)) return;
    const value = nextProps[name];

    if (isEvent(name) && typeof value === 'function') {
      const eventName = name.slice(2);
      eventManager.bind(dom, eventName, value);
    } else if (isStyle(name) && typeof value === 'object') {
      Object.assign(dom.style, value);
    } else if (name === 'className') {
      dom.setAttribute('class', value);
    } else if (name === 'value') {
      if (dom.value !== value) {
        dom.value = value == null ? '' : value;
      }
    } else if (name === 'checked') {
      dom.checked = Boolean(value);
    } else if (shouldUseProperty(dom, name, value)) {
      dom[name] = value == null ? '' : value;
    } else if (value === false || value === null || value === undefined) {
      dom.removeAttribute(name);
    } else {
      dom.setAttribute(name, value);
    }
  });
};

// Reconcile arrays of child VNodes with support for keyed diffing.
const reconcileChildren = (dom, oldChildren, newChildren) => {
  const oldChildrenArray = ensureArray(oldChildren);
  const newChildrenArray = ensureArray(newChildren).map(normalizeChild);

  const oldByKey = new Map();
  const oldWithoutKey = [];

  oldChildrenArray.forEach((child) => {
    const key = child.props?.key;
    if (key === null || key === undefined) {
      oldWithoutKey.push(child);
    } else {
      oldByKey.set(key, child);
    }
  });

  newChildrenArray.forEach((child, index) => {
    const key = child.props?.key;
    let match = null;
    if (key === null || key === undefined) {
      if (oldWithoutKey.length > 0) {
        match = oldWithoutKey.shift();
      }
    } else if (oldByKey.has(key)) {
      match = oldByKey.get(key);
      oldByKey.delete(key);
    }

    const childDom = reconcile(dom, match, child);
    const referenceNode = dom.childNodes[index];
    if (childDom && referenceNode !== childDom) {
      dom.insertBefore(childDom, referenceNode || null);
    }
  });

  oldByKey.forEach((child) => removeDom(child));
  oldWithoutKey.forEach((child) => removeDom(child));
};

// Remove a VNode subtree, disposing components along the way.
const removeDom = (vnode) => {
  if (!vnode) return;
  if (typeof vnode.type === 'function') {
    if (vnode.instance && typeof vnode.instance.dispose === 'function') {
      vnode.instance.dispose();
    }
    removeDom(vnode.child);
    return;
  }
  const dom = vnode.dom;
  if (dom && dom.parentNode) {
    dom.parentNode.removeChild(dom);
  }
};

// Create a DOM node from a VNode and recursively mount its children.
// Create a real DOM node from a VNode (elements, text, or components).
const createDom = (vnode, parentDom) => {
  if (typeof vnode.type === 'function') {
    return mountComponent(parentDom, vnode);
  }

  if (vnode.type === TEXT_ELEMENT) {
    const textNode = document.createTextNode(vnode.props.nodeValue);
    vnode.dom = textNode;
    return textNode;
  }

  const dom = document.createElement(vnode.type);
  vnode.dom = dom;
  updateDomProperties(dom, {}, vnode.props);

  (vnode.props.children || []).forEach((child) => {
    const childDom = createDom(child, dom);
    if (childDom) {
      dom.appendChild(childDom);
    }
  });

  return dom;
};

// Instantiate a class/function component and mount its rendered tree.
const mountComponent = (parentDom, vnode) => {
  const { type, props } = vnode;
  if (type.prototype && typeof type.prototype.render === 'function') {
    const instance = new type(props);
    vnode.instance = instance;
    instance.__internalVNode = vnode;
    instance.setUpdater(() => {
      const targetVNode = instance.__internalVNode || vnode;
      const container = findContainerForVNode(targetVNode);
      if (container) {
        rerender(container);
      }
    });
    const rendered = normalizeVNode(instance.render());
    vnode.child = rendered;
    linkParents(rendered, vnode, vnode.rootContainer);
    const dom = createDom(rendered, parentDom);
    vnode.dom = dom;
    return dom;
  }

  const rendered = normalizeVNode(type(props));
  vnode.child = rendered;
  linkParents(rendered, vnode, vnode.rootContainer);
  const dom = createDom(rendered, parentDom);
  vnode.dom = dom;
  return dom;
};

// Update a component VNode by re-rendering and reconciling its child tree.
// Re-render an existing component instance and reconcile its subtree.
const updateComponent = (parentDom, oldVNode, newVNode) => {
  if (oldVNode.type.prototype && typeof oldVNode.type.prototype.render === 'function') {
    const instance = oldVNode.instance;
    instance.props = newVNode.props;
    newVNode.instance = instance;
    instance.__internalVNode = newVNode;

    const previousChild = oldVNode.child;
    const nextChild = normalizeVNode(instance.render());
    newVNode.child = nextChild;
    linkParents(nextChild, newVNode, newVNode.rootContainer);
    const childDom = reconcile(parentDom, previousChild, nextChild);
    newVNode.dom = childDom;
    return childDom;
  }

  const previousChild = oldVNode.child;
  const nextChild = normalizeVNode(newVNode.type(newVNode.props));
  newVNode.child = nextChild;
  linkParents(nextChild, newVNode, newVNode.rootContainer);
  const childDom = reconcile(parentDom, previousChild, nextChild);
  newVNode.dom = childDom;
  return childDom;
};

// Coerce primitives/arrays into proper VNode objects.
const normalizeVNode = (node) => {
  if (node && node.type) return node;
  if (node === null || node === undefined || node === false || node === true) {
    return createTextElement('');
  }
  if (typeof node === 'string' || typeof node === 'number') {
    return createTextElement(String(node));
  }
  if (Array.isArray(node)) {
    if (node.length === 0) {
      return createTextElement('');
    }
    if (node.length === 1) {
      return normalizeVNode(node[0]);
    }
    throw new Error('Components must return a single root node.');
  }
  return node;
};

// Walk up to find the root container for a VNode.
const findContainerForVNode = (vnode) => {
  let current = vnode;
  while (current && current.parent) {
    current = current.parent;
  }
  return current?.rootContainer || null;
};

// Re-render the last vnode into a container (used by setState).
const rerender = (container) => {
  const state = containerState.get(container);
  if (!state) return;
  render(state.vnode, container);
};

// Public render entry: mount or diff the given vnode into a container.
export const render = (vnode, container) => {
  if (!container) {
    throw new Error('Render target container is required.');
  }

  eventManager.setRoot(container);

  const previousState = containerState.get(container);

  if (!previousState) {
    const normalizedVNode = normalizeVNode(vnode);
    linkParents(normalizedVNode, null, container);
    const dom = createDom(normalizedVNode, container);
    container.innerHTML = '';
    container.appendChild(dom);
    containerState.set(container, { vnode: normalizedVNode });
    return dom;
  }

  const normalizedVNode = normalizeVNode(vnode);
  linkParents(normalizedVNode, null, container);
  const dom = reconcile(container, previousState.vnode, normalizedVNode);
  containerState.set(container, { vnode: normalizedVNode });
  return dom;
};

// Link parent/root metadata so children know their container during diffing.
const linkParents = (vnode, parent, rootContainer) => {
  if (!vnode) return;
  vnode.parent = parent;
  if (!parent) {
    vnode.rootContainer = rootContainer;
  } else {
    vnode.rootContainer = parent.rootContainer;
  }

  if (typeof vnode.type === 'function') {
    if (vnode.child) {
      linkParents(vnode.child, vnode, rootContainer);
    }
  } else if (vnode.props?.children) {
    vnode.props.children.forEach((child) => linkParents(child, vnode, rootContainer));
  }
};

// Small helper to mount a component into a selector or element.
export const createApp = (component) => {
  return {
    mount(target) {
      const container =
        typeof target === 'string' ? document.querySelector(target) : target;
      if (!container) {
        throw new Error(`Mount target "${target}" not found.`);
      }
      const vnode = h(component, {});
      render(vnode, container);
    },
    renderTo(container, props = {}) {
      const vnode = h(component, props);
      render(vnode, container);
    },
  };
};
