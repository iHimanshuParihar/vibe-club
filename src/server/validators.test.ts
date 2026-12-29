import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  communityChannel,
  roomChannel,
  sanitizeChannelSegment,
} from '../shared/constants/index';
import {
  sanitizePlainText,
  validateChatMessage,
  validateCreateEventInput,
  validateCreateRoomInput,
  validateReportInput,
} from '../shared/validators/index';

void describe('VIBE CLUB channel sanitization', () => {
  void it('only allows letters, numbers, and underscores for Devvit Realtime', () => {
    assert.equal(sanitizeChannelSegment('t5_abc-123:room'), 't5_abc_123_room');
    assert.match(communityChannel('t5_test-123'), /^[a-zA-Z0-9_]+$/);
    assert.match(roomChannel('room-abc:def'), /^[a-zA-Z0-9_]+$/);
  });
});

void describe('VIBE CLUB validators', () => {
  void it('sanitizes control characters and trims plain text', () => {
    assert.equal(sanitizePlainText('  hello\u0000 world  '), 'hello world');
  });

  void it('validates room creation bounds', () => {
    const valid = validateCreateRoomInput({
      title: 'Late Night Vibes',
      description: 'Chill hangout for everyone',
      category: 'Late Night Talks',
      visibility: 'COMMUNITY',
      maxParticipants: 40,
      slowModeSec: 5,
      rules: 'Be kind',
    });
    assert.equal(valid.ok, true);

    const tooShort = validateCreateRoomInput({
      title: 'hi',
      description: '',
      category: 'General',
    });
    assert.equal(tooShort.ok, false);

    const badCat = validateCreateRoomInput({
      title: 'Valid Title',
      description: '',
      category: 'Unknown',
    });
    assert.equal(badCat.ok, false);
  });

  void it('validates chat message length and empty content', () => {
    assert.equal(validateChatMessage({ content: '   ' }).ok, false);
    assert.equal(validateChatMessage({ content: 'x'.repeat(1001) }).ok, false);
    const ok = validateChatMessage({
      content: 'hey everyone!',
      clientNonce: 'n1',
    });
    assert.equal(ok.ok, true);
  });

  void it('validates event time windows', () => {
    const startAt = Date.now() + 3_600_000;
    const valid = validateCreateEventInput({
      title: 'Friday Quiz Night',
      description: 'Trivia battle',
      category: 'Entertainment',
      startAt,
      endAt: startAt + 3_600_000,
      maxAttendees: 50,
      createRoom: true,
    });
    assert.equal(valid.ok, true);

    const invalidRange = validateCreateEventInput({
      title: 'Too Short Event',
      description: '',
      category: 'General',
      startAt,
      endAt: startAt + 60_000,
      maxAttendees: 10,
    });
    assert.equal(invalidRange.ok, false);
  });

  void it('requires a target entity on reports', () => {
    assert.equal(
      validateReportInput({ reason: 'SPAM', details: 'spamming' }).ok,
      false
    );
    assert.equal(
      validateReportInput({
        roomId: 'room_1',
        reason: 'HARASSMENT',
        details: 'rude behavior',
      }).ok,
      true
    );
  });
});
