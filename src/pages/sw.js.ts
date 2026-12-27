import { u } from '../lib/site';
import { worker } from '../lib/worker';

export const GET = () => new Response(worker(u('/')), { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
