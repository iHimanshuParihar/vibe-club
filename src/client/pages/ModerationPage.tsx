import { useCallback, useEffect, useState } from 'react';
import type {
  ModActionLog,
  ReportItem,
  ScenarioSubmission,
} from '../../shared/types/index';
import { gameApi, moderationApi } from '../services/api';
import { formatRelativeTime } from '../utils/format';
import { EmptyState, SkeletonCard } from '../components/common/UI';

type ModerationPageProps = {
  notify: (msg: string) => void;
};

export const ModerationPage = ({ notify }: ModerationPageProps) => {
  const [tab, setTab] = useState<'reports' | 'scenarios' | 'logs'>('reports');
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [scenarios, setScenarios] = useState<ScenarioSubmission[]>([]);
  const [logs, setLogs] = useState<ModActionLog[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, s, l] = await Promise.all([
        moderationApi.getReports('OPEN'),
        gameApi.listPendingScenarios(),
        moderationApi.getLogs(),
      ]);
      setReports(r);
      setScenarios(s);
      setLogs(l);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load mod queue');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReviewReport = async (
    reportId: string,
    status: 'RESOLVED' | 'DISMISSED'
  ) => {
    try {
      await moderationApi.reviewReport(reportId, status);
      setReports((prev) => prev.filter((r) => r.reportId !== reportId));
      notify(`Report ${status.toLowerCase()}`);
      const freshLogs = await moderationApi.getLogs();
      setLogs(freshLogs);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to review report');
    }
  };

  const handleReviewScenario = async (scenarioId: string, approve: boolean) => {
    try {
      await gameApi.reviewScenario(scenarioId, approve);
      setScenarios((prev) => prev.filter((s) => s.scenarioId !== scenarioId));
      notify(approve ? 'Scenario approved!' : 'Scenario rejected');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed');
    }
  };

  return (
    <div className="animate-vc-pop flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-white">
          🛡️ Moderation Center
        </h1>
        <p className="text-xs text-slate-400">
          Subreddit-mod only queue for reports, game scenario approvals, and audit logs.
        </p>
      </div>

      <div className="vc-glass inline-flex w-fit gap-1 rounded-2xl p-1">
        <button
          type="button"
          onClick={() => setTab('reports')}
          className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold ${
            tab === 'reports' ? 'bg-cyan-500 text-black' : 'text-slate-400 hover:text-white'
          }`}
        >
          Reports ({reports.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('scenarios')}
          className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold ${
            tab === 'scenarios' ? 'bg-cyan-500 text-black' : 'text-slate-400 hover:text-white'
          }`}
        >
          Scenarios ({scenarios.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('logs')}
          className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold ${
            tab === 'logs' ? 'bg-cyan-500 text-black' : 'text-slate-400 hover:text-white'
          }`}
        >
          Audit Log ({logs.length})
        </button>
      </div>

      {loading ? (
        <SkeletonCard className="h-36" />
      ) : tab === 'reports' ? (
        reports.length === 0 ? (
          <EmptyState
            emoji="✨"
            title="All clear!"
            subtitle="Zero open reports right now. Good vibes intact."
          />
        ) : (
          <div className="flex flex-col gap-3">
            {reports.map((r) => (
              <div key={r.reportId} className="vc-glass rounded-2xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                    {r.reason}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {formatRelativeTime(r.createdAt)}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-200">
                  Reported by <strong>u/{r.reporterUsername}</strong>
                  {r.reportedUsername ? ` against u/${r.reportedUsername}` : ''}
                  {r.roomTitle ? ` in "${r.roomTitle}"` : ''}
                </p>
                {r.messageExcerpt ? (
                  <p className="mt-2 rounded-xl bg-black/30 p-2.5 text-xs italic text-slate-300">
                    “{r.messageExcerpt}”
                  </p>
                ) : null}
                {r.details ? (
                  <p className="mt-1.5 text-xs text-slate-400">{r.details}</p>
                ) : null}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void handleReviewReport(r.reportId, 'RESOLVED');
                    }}
                    className="cursor-pointer rounded-full bg-emerald-500/25 px-4 py-1.5 text-xs font-bold text-emerald-200"
                  >
                    Resolve
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleReviewReport(r.reportId, 'DISMISSED');
                    }}
                    className="cursor-pointer rounded-full bg-white/10 px-4 py-1.5 text-xs font-bold text-slate-300"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'scenarios' ? (
        scenarios.length === 0 ? (
          <EmptyState
            emoji="🚩"
            title="No pending scenarios"
            subtitle="Community Red/Green Flag submissions will appear here for review."
          />
        ) : (
          <div className="flex flex-col gap-3">
            {scenarios.map((s) => (
              <div key={s.scenarioId} className="vc-glass rounded-2xl p-4">
                <p className="text-sm font-bold text-white">“{s.text}”</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Submitted by u/{s.authorUsername} · {formatRelativeTime(s.createdAt)}
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void handleReviewScenario(s.scenarioId, true);
                    }}
                    className="cursor-pointer rounded-full bg-emerald-500/25 px-4 py-1.5 text-xs font-bold text-emerald-200"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleReviewScenario(s.scenarioId, false);
                    }}
                    className="cursor-pointer rounded-full bg-rose-500/20 px-4 py-1.5 text-xs font-bold text-rose-300"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : logs.length === 0 ? (
        <EmptyState emoji="📜" title="No audit logs yet" subtitle="Moderation actions will be recorded here automatically." />
      ) : (
        <div className="vc-glass flex flex-col divide-y divide-white/6 rounded-3xl">
          {logs.map((l) => (
            <div key={l.actionId} className="flex items-center justify-between gap-3 p-3.5 text-xs">
              <div>
                <p className="font-bold text-white">
                  {l.actionType.replace(/_/g, ' ')}{' '}
                  <span className="font-normal text-slate-400">
                    by u/{l.moderatorUsername}
                    {l.targetUsername ? ` → u/${l.targetUsername}` : ''}
                  </span>
                </p>
                <p className="text-[11px] text-slate-400">{l.reason}</p>
              </div>
              <span className="shrink-0 text-[10px] text-slate-500">
                {formatRelativeTime(l.createdAt)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
