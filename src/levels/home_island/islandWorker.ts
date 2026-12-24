import { buildIsland } from './island/buildIsland.ts';

/** Web Worker entry: raises the island without holding up the page. */
self.onmessage = () => self.postMessage(buildIsland());
