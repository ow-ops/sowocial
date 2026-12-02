// The web side rail is not a tab bar, so pressing the current tab again is passed on from here.
const listeners = new Set<() => void>();

export const reselectTab = () => listeners.forEach((listener) => listener());

export function onTabReselect(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
