import { reddit } from '@devvit/web/server';

export const createPost = async () => {
  return await reddit.submitCustomPost({
    title: 'VIBE CLUB — Find your people. Join the conversation.',
  });
};
