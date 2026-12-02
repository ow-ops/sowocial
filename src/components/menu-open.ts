import { createContext } from 'react';

// Tells a hover toolbar that one of its menus is open, so it stays up when the pointer moves into the menu.
export const MenuOpenContext = createContext<((open: boolean) => void) | null>(null);
