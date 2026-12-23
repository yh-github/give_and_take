// Slow because it plays many random games on every level. `npm test` plays the first 4: engine_differential.test.js.
import { describeEngineDifferential } from './helpers/engineDifferential.js';

describeEngineDifferential(12);
