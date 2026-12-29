import type { ModActionLog, ModActionType, ReportItem } from '../../shared/types/index';
import { validateReportInput } from '../../shared/validators/index';
import type { AuthContext } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { checkRateLimit } from '../middleware/rateLimit';
import { getRawMessage } from '../repositories/ChatRepository';
import {
  getReportById,
  listAuditLogs,
  listReports,
  saveAuditLog,
  saveReport,
} from '../repositories/ModerationRepository';
import {
  addOrUpdateRoomMember,
  getRoomById,
  getRoomMember,
  removeRoomMember,
  setRoomBan,
} from '../repositories/RoomRepository';
import { pushNotification } from '../repositories/UserRepository';
import { makeId } from '../repositories/utils';
import { publishRoomEvent } from './RealtimeService';
import { hasModPower } from './RoomService';

const recordAudit = async (
  auth: AuthContext,
  roomId: string | null,
  actionType: ModActionType,
  targetUserId: string | null,
  targetUsername: string | null,
  reason: string
): Promise<ModActionLog> => {
  const log: ModActionLog = {
    actionId: makeId('mod'),
    communityId: auth.communityId,
    roomId,
    moderatorId: auth.redditUserId,
    moderatorUsername: auth.username,
    targetUserId,
    targetUsername,
    actionType,
    reason,
    createdAt: Date.now(),
  };
  await saveAuditLog(log);
  return log;
};

export const submitReport = async (
  auth: AuthContext,
  rawBody: unknown
): Promise<ReportItem> => {
  await checkRateLimit(auth.communityId, 'report', auth.redditUserId, 5, 60);
  const parsed = validateReportInput(rawBody);
  if (!parsed.ok) {
    throw new AppError('VALIDATION_ERROR', parsed.message, 400);
  }
  const input = parsed.value;

  let roomTitle: string | null = null;
  let reportedUsername: string | null = null;
  let messageExcerpt: string | null = null;

  if (input.roomId) {
    const room = await getRoomById(auth.communityId, input.roomId);
    if (room) roomTitle = room.title;
  }
  if (input.roomId && input.messageId) {
    const msg = await getRawMessage(auth.communityId, input.roomId, input.messageId);
    if (msg) {
      messageExcerpt = msg.content.slice(0, 180);
      reportedUsername = msg.username;
    }
  }
  if (input.roomId && input.reportedUserId && !reportedUsername) {
    const member = await getRoomMember(
      auth.communityId,
      input.roomId,
      input.reportedUserId
    );
    if (member) reportedUsername = member.username;
  }

  const report: ReportItem = {
    reportId: makeId('rpt'),
    communityId: auth.communityId,
    roomId: input.roomId,
    roomTitle,
    reporterId: auth.redditUserId,
    reporterUsername: auth.username,
    reportedUserId: input.reportedUserId,
    reportedUsername,
    messageId: input.messageId,
    messageExcerpt,
    reason: input.reason,
    details: input.details,
    status: 'OPEN',
    createdAt: Date.now(),
    reviewedAt: null,
    reviewedBy: null,
  };

  await saveReport(report);
  return report;
};

export const getModerationReports = async (
  auth: AuthContext,
  status: 'OPEN' | 'ALL' = 'OPEN'
): Promise<ReportItem[]> => {
  if (!auth.isSubredditMod) {
    throw new AppError(
      'FORBIDDEN',
      'Moderator access is required to review community reports.',
      403
    );
  }
  return listReports(auth.communityId, status, 60);
};

export const reviewReport = async (
  auth: AuthContext,
  reportId: string,
  resolution: 'RESOLVED' | 'DISMISSED'
): Promise<ReportItem> => {
  if (!auth.isSubredditMod) {
    throw new AppError('FORBIDDEN', 'Moderator access required.', 403);
  }
  const report = await getReportById(auth.communityId, reportId);
  if (!report) throw new AppError('REPORT_NOT_FOUND', 'Report not found.', 404);
  const updated: ReportItem = {
    ...report,
    status: resolution,
    reviewedAt: Date.now(),
    reviewedBy: auth.username,
  };
  await saveReport(updated);
  await recordAudit(
    auth,
    report.roomId,
    resolution === 'RESOLVED' ? 'REPORT_RESOLVED' : 'REPORT_DISMISSED',
    report.reportedUserId,
    report.reportedUsername,
    `Report ${reportId} marked ${resolution}`
  );
  return updated;
};

export const getModerationLogs = async (
  auth: AuthContext
): Promise<ModActionLog[]> => {
  if (!auth.isSubredditMod) {
    throw new AppError('FORBIDDEN', 'Moderator access required.', 403);
  }
  return listAuditLogs(auth.communityId, 60);
};

const ensureModCanActOn = async (
  auth: AuthContext,
  roomId: string,
  targetUserId: string
) => {
  const room = await getRoomById(auth.communityId, roomId);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  const actor = await getRoomMember(auth.communityId, roomId, auth.redditUserId);
  if (!hasModPower(actor?.role, auth.isSubredditMod)) {
    throw new AppError('FORBIDDEN', 'You do not have moderation permissions.', 403);
  }
  if (targetUserId === room.hostId && !auth.isSubredditMod) {
    throw new AppError('FORBIDDEN', 'Cannot moderate the room host.', 403);
  }
  if (targetUserId === auth.redditUserId) {
    throw new AppError('INVALID_ACTION', 'You cannot moderate yourself.', 400);
  }
  return room;
};

export const muteRoomMember = async (
  auth: AuthContext,
  roomId: string,
  targetUserId: string,
  mute: boolean,
  durationMinutes = 10,
  reason = ''
): Promise<void> => {
  await ensureModCanActOn(auth, roomId, targetUserId);
  const target = await getRoomMember(auth.communityId, roomId, targetUserId);
  if (!target) throw new AppError('MEMBER_NOT_FOUND', 'Member not found.', 404);

  const muteExpiresAt = mute
    ? Date.now() + Math.max(1, Math.min(1440, durationMinutes)) * 60_000
    : null;
  await addOrUpdateRoomMember(auth.communityId, {
    ...target,
    isMuted: mute,
    muteExpiresAt,
  });
  await recordAudit(
    auth,
    roomId,
    mute ? 'MUTE' : 'UNMUTE',
    targetUserId,
    target.username,
    reason || (mute ? `Muted for ${durationMinutes}m` : 'Unmuted')
  );
  await publishRoomEvent(roomId, 'MEMBER_MUTED', targetUserId, {
    isMuted: mute,
    username: target.username,
  });
};

export const removeMemberFromRoom = async (
  auth: AuthContext,
  roomId: string,
  targetUserId: string,
  reason = ''
): Promise<void> => {
  await ensureModCanActOn(auth, roomId, targetUserId);
  const target = await getRoomMember(auth.communityId, roomId, targetUserId);
  await removeRoomMember(auth.communityId, roomId, targetUserId);
  await recordAudit(
    auth,
    roomId,
    'REMOVE',
    targetUserId,
    target?.username ?? null,
    reason || 'Removed from room'
  );
  await publishRoomEvent(roomId, 'MEMBER_REMOVED', targetUserId, {
    username: target?.username ?? null,
  });
};

export const banMemberFromRoom = async (
  auth: AuthContext,
  roomId: string,
  targetUserId: string,
  ban: boolean,
  reason = ''
): Promise<void> => {
  await ensureModCanActOn(auth, roomId, targetUserId);
  const target = await getRoomMember(auth.communityId, roomId, targetUserId);
  await setRoomBan(auth.communityId, roomId, targetUserId, ban ? (reason || 'Banned') : null);
  if (ban) {
    await removeRoomMember(auth.communityId, roomId, targetUserId);
    await pushNotification(auth.communityId, targetUserId, {
      type: 'MOD_ACTION',
      title: 'Removed from a room',
      body: reason || 'A moderator banned you from a room.',
      entityId: roomId,
    });
  }
  await recordAudit(
    auth,
    roomId,
    ban ? 'BAN' : 'UNBAN',
    targetUserId,
    target?.username ?? null,
    reason || (ban ? 'Banned from room' : 'Ban lifted')
  );
  if (ban) {
    await publishRoomEvent(roomId, 'MEMBER_REMOVED', targetUserId, {
      banned: true,
    });
  }
};
