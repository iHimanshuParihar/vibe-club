import { redis } from '@devvit/web/server';
import { LIMITS } from '../../shared/constants/index';
import type { ModActionLog, ReportItem } from '../../shared/types/index';
import { redisKeys } from './redisKeys';

const isReportItem = (v: unknown): v is ReportItem =>
  typeof v === 'object' &&
  v !== null &&
  'reportId' in v &&
  'reason' in v &&
  'status' in v;

const isModActionLog = (v: unknown): v is ModActionLog =>
  typeof v === 'object' &&
  v !== null &&
  'actionId' in v &&
  'actionType' in v &&
  'moderatorId' in v;

export const saveReport = async (report: ReportItem): Promise<void> => {
  await redis.hSet(redisKeys.reportData(report.communityId), {
    [report.reportId]: JSON.stringify(report),
  });
  await redis.zAdd(redisKeys.reportsAll(report.communityId), {
    member: report.reportId,
    score: report.createdAt,
  });
  if (report.status === 'OPEN') {
    await redis.zAdd(redisKeys.reportsOpen(report.communityId), {
      member: report.reportId,
      score: report.createdAt,
    });
  } else {
    await redis.zRem(redisKeys.reportsOpen(report.communityId), [report.reportId]);
  }
};

export const getReportById = async (
  communityId: string,
  reportId: string
): Promise<ReportItem | null> => {
  const raw = await redis.hGet(redisKeys.reportData(communityId), reportId);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isReportItem(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export const listReports = async (
  communityId: string,
  statusFilter: 'OPEN' | 'ALL' = 'OPEN',
  limit = 50
): Promise<ReportItem[]> => {
  const key =
    statusFilter === 'OPEN'
      ? redisKeys.reportsOpen(communityId)
      : redisKeys.reportsAll(communityId);
  const rows = await redis.zRange(key, 0, Math.max(0, limit - 1), {
    by: 'rank',
    reverse: true,
  });
  if (rows.length === 0) return [];
  const rawList = await redis.hMGet(
    redisKeys.reportData(communityId),
    rows.map((r) => r.member)
  );
  const out: ReportItem[] = [];
  for (const raw of rawList) {
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isReportItem(parsed)) out.push(parsed);
    } catch {
      // skip corrupt record
    }
  }
  return out;
};

export const saveAuditLog = async (log: ModActionLog): Promise<void> => {
  const idxKey = redisKeys.auditLogsIndex(log.communityId);
  const dataKey = redisKeys.auditLogsData(log.communityId);
  await redis.hSet(dataKey, { [log.actionId]: JSON.stringify(log) });
  await redis.zAdd(idxKey, { member: log.actionId, score: log.createdAt });
  const total = await redis.zCard(idxKey);
  if (total > LIMITS.MAX_AUDIT_LOGS) {
    const stale = await redis.zRange(idxKey, 0, total - LIMITS.MAX_AUDIT_LOGS - 1, {
      by: 'rank',
    });
    if (stale.length > 0) {
      const ids = stale.map((s) => s.member);
      await redis.zRem(idxKey, ids);
      await redis.hDel(dataKey, ids);
    }
  }
};

export const listAuditLogs = async (
  communityId: string,
  limit = 50
): Promise<ModActionLog[]> => {
  const rows = await redis.zRange(
    redisKeys.auditLogsIndex(communityId),
    0,
    Math.max(0, limit - 1),
    { by: 'rank', reverse: true }
  );
  if (rows.length === 0) return [];
  const rawList = await redis.hMGet(
    redisKeys.auditLogsData(communityId),
    rows.map((r) => r.member)
  );
  const out: ModActionLog[] = [];
  for (const raw of rawList) {
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isModActionLog(parsed)) out.push(parsed);
    } catch {
      // skip corrupt record
    }
  }
  return out;
};
