import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort } from '@devvit/web/server';
import { userRoutes } from './routes/user.routes';
import { roomRoutes } from './routes/room.routes';
import { chatRoutes } from './routes/chat.routes';
import { eventRoutes } from './routes/event.routes';
import { gameRoutes } from './routes/game.routes';
import { moderationRoutes } from './routes/moderation.routes';
import { clanRoutes } from './routes/clan.routes';
import { rewardRoutes } from './routes/reward.routes';
import { menu } from './routes/menu';
import { triggers } from './routes/triggers';
import { schedulerRoutes } from './routes/scheduler';

const app = new Hono();
const api = new Hono();
const internal = new Hono();

api.route('/', userRoutes);
api.route('/', roomRoutes);
api.route('/', chatRoutes);
api.route('/', eventRoutes);
api.route('/', gameRoutes);
api.route('/', moderationRoutes);
api.route('/', clanRoutes);
api.route('/', rewardRoutes);

internal.route('/menu', menu);
internal.route('/triggers', triggers);
internal.route('/scheduler', schedulerRoutes);

app.route('/api', api);
app.route('/internal', internal);

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
