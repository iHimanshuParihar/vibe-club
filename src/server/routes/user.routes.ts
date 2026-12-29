import { Hono } from 'hono';
import { resolveAuth } from '../middleware/auth';
import { AppError, handleError, ok } from '../middleware/errorHandler';
import {
  getNotifications,
  getPublicUser,
  getSocialActivity,
  markAllNotificationsRead,
} from '../repositories/UserRepository';
import {
  getCommunityInfo,
  getFollowingProfiles,
  getHomeFeed,
  getOrCreateCurrentUser,
  getPopularHosts,
  toggleFavorite,
  toggleFollowUser,
} from '../services/UserService';
import { listRooms } from '../services/RoomService';

export const userRoutes: Hono = new Hono();

userRoutes.get('/me', async (c) => {
  try {
    const auth = await resolveAuth();
    const user = await getOrCreateCurrentUser(auth);
    return ok(c, user);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.get('/community', async (c) => {
  try {
    const auth = await resolveAuth();
    const info = await getCommunityInfo(auth);
    return ok(c, info);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.get('/home', async (c) => {
  try {
    const auth = await resolveAuth();
    await getOrCreateCurrentUser(auth);
    const feed = await getHomeFeed(auth);
    return ok(c, feed);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.get('/activity', async (c) => {
  try {
    const auth = await resolveAuth();
    const activity = await getSocialActivity(auth.communityId, 20);
    return ok(c, activity);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.get('/hosts', async (c) => {
  try {
    const auth = await resolveAuth();
    const hosts = await getPopularHosts(auth, 8);
    return ok(c, hosts);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.get('/users/:userId', async (c) => {
  try {
    const auth = await resolveAuth();
    const userId = c.req.param('userId');
    const user = await getPublicUser(auth.communityId, userId, auth.redditUserId);
    if (!user) throw new AppError('USER_NOT_FOUND', 'User not found.', 404);
    return ok(c, user);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.post('/users/:userId/follow', async (c) => {
  try {
    const auth = await resolveAuth();
    const result = await toggleFollowUser(auth, c.req.param('userId'), true);
    return ok(c, result);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.delete('/users/:userId/follow', async (c) => {
  try {
    const auth = await resolveAuth();
    const result = await toggleFollowUser(auth, c.req.param('userId'), false);
    return ok(c, result);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.get('/me/following', async (c) => {
  try {
    const auth = await resolveAuth();
    const profiles = await getFollowingProfiles(auth);
    return ok(c, profiles);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.get('/me/history', async (c) => {
  try {
    const auth = await resolveAuth();
    const history = await listRooms(auth, { scope: 'history' });
    return ok(c, history.items);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.get('/me/favorites', async (c) => {
  try {
    const auth = await resolveAuth();
    const favorites = await listRooms(auth, { scope: 'favorites' });
    return ok(c, favorites.items);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.get('/me/hosted', async (c) => {
  try {
    const auth = await resolveAuth();
    const hosted = await listRooms(auth, { scope: 'hosted' });
    return ok(c, hosted.items);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.post('/me/favorites/:roomId', async (c) => {
  try {
    const auth = await resolveAuth();
    const result = await toggleFavorite(auth, c.req.param('roomId'), true);
    return ok(c, result);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.delete('/me/favorites/:roomId', async (c) => {
  try {
    const auth = await resolveAuth();
    const result = await toggleFavorite(auth, c.req.param('roomId'), false);
    return ok(c, result);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.get('/me/notifications', async (c) => {
  try {
    const auth = await resolveAuth();
    const items = await getNotifications(auth.communityId, auth.redditUserId);
    return ok(c, items);
  } catch (error) {
    return handleError(c, error);
  }
});

userRoutes.post('/me/notifications/read', async (c) => {
  try {
    const auth = await resolveAuth();
    await markAllNotificationsRead(auth.communityId, auth.redditUserId);
    return ok(c, { read: true });
  } catch (error) {
    return handleError(c, error);
  }
});
