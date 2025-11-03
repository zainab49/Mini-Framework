// Centralized event delegation layer so we only bind one handler per event type.
let idCounter = 0;

const defaultRoot = () => {
  if (typeof document !== 'undefined') {
    return document.body || document.documentElement;
  }
  return null;
};

const toKey = (eventName) => eventName.toLowerCase();

export class EventManager {
  constructor(root = defaultRoot()) {
    this.root = root;
    this.boundEvents = new Map();
  }

  setRoot(root) {
    if (root === this.root) return;
    this.boundEvents.forEach(({ listener }, eventName) => {
      this.root?.removeEventListener(eventName, listener);
      root?.addEventListener(eventName, listener);
    });
    this.root = root;
  }

  bind(domNode, eventName, handler) {
    if (!domNode) return;
    const normalizedName = toKey(eventName);
    this.ensureGlobalListener(normalizedName);

    if (!domNode.__mfEventHandlers) {
      Object.defineProperty(domNode, '__mfEventHandlers', {
        value: Object.create(null),
        writable: false,
        enumerable: false,
      });
    }

    if (!domNode.__mfId) {
      Object.defineProperty(domNode, '__mfId', {
        value: `mf-${idCounter += 1}`,
        writable: false,
        enumerable: false,
      });
    }

    domNode.__mfEventHandlers[normalizedName] = handler;
  }

  unbind(domNode, eventName) {
    if (!domNode || !domNode.__mfEventHandlers) return;
    const normalizedName = toKey(eventName);
    delete domNode.__mfEventHandlers[normalizedName];
  }

  trigger(domNode, eventName, detail) {
    const normalizedName = toKey(eventName);
    const handler = domNode?.__mfEventHandlers?.[normalizedName];
    if (handler) {
      handler({ type: normalizedName, detail, target: domNode });
    }
  }

  ensureGlobalListener(eventName) {
    const normalizedName = toKey(eventName);
    if (this.boundEvents.has(normalizedName) || !this.root) return;

    const listener = (nativeEvent) => {
      let node = nativeEvent.target;
      while (node) {
        const handlers = node.__mfEventHandlers;
        if (handlers && handlers[normalizedName]) {
          handlers[normalizedName](nativeEvent);
          break;
        }
        if (node === this.root) break;
        node = node.parentNode;
      }
    };

    // Lazily attach a delegated listener that walks up to find matching handlers.
    this.root.addEventListener(normalizedName, listener);
    this.boundEvents.set(normalizedName, { listener });
  }
}

export const eventManager = new EventManager();
