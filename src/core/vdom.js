// Virtual DOM primitives used by the mini framework to describe UI trees.
const TEXT_ELEMENT = 'TEXT_ELEMENT';

export const createTextElement = (text) => ({
  type: TEXT_ELEMENT,
  props: {
    nodeValue: text,
    children: [],
  },
  dom: null,
});

const isPrimitive = (value) =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';

// Flatten arbitrarily nested children while filtering invalid entries.
const flatten = (children, output = []) => {
  children.forEach((child) => {
    if (Array.isArray(child)) {
      flatten(child, output);
    } else if (child === true || child === false || child === null || child === undefined) {
      // ignore booleans/null/undefined; treat as empty slot
    } else if (isPrimitive(child)) {
      output.push(createTextElement(String(child)));
    } else {
      output.push(child);
    }
  });
  return output;
};

export const h = (type, props = {}, ...rawChildren) => {
  // Normalize child nodes to consistent VNode objects.
  const children = flatten(rawChildren);
  const normalizedProps = { ...props, children };

  if (props && props.key !== undefined) {
    normalizedProps.key = props.key;
  }

  return {
    type,
    props: normalizedProps,
    dom: null,
  };
};

export { TEXT_ELEMENT };
