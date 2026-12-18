import { after } from 'node:test';
import { getConfig } from 'alemonjs';

// Standalone fixtures may initialize the process-level configuration outside
// createTestApp's scope. Release its file watcher when this test process ends.
after(() => getConfig().dispose());
