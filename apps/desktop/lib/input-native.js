// The only file that loads the native hook. Importing it needs a desktop session: on Linux without a display it fails.
import { uIOhook } from 'uiohook-napi';
import { createHook } from './input-hook.js';

export const startInput = createHook(uIOhook);
