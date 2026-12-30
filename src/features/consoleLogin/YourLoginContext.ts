import { createContext } from 'react';

/** Opens "Your Console Login" from the Console's top bar (only at the Console's own address). */
export const YourLoginContext = createContext<() => void>(() => undefined);
