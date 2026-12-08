import { appPreflight, withAppCors } from '../server/cors.js';
import { route } from '../server/deps.js';
import { handleSubscribe } from '../server/handlers.js';

export const POST = withAppCors(route(handleSubscribe, 'subscribe'));
// The iPhone app's browser asks first (server/cors.ts).
export const OPTIONS = appPreflight;
