import type { SyncActionEntry, BulkSyncResponse, SyncActionResult } from './sync.types';
import { SyncModel } from './sync.model';
import { logger } from '@utils/logger';

/**
 * sync.service.ts
 *
 * Orchestrates the bulk sync process.
 *
 * STRATEGY:
 *   - Process ALL actions in parallel for maximum throughput.
 *   - Individual failures do NOT abort the batch (try-catch per action).
 *   - Returns a full report so the client knows which actions succeeded/failed.
 *
 * ORDERING:
 *   Sort actions by `createdAt` before processing to maintain chronological
 *   integrity (e.g., CREATE_CUSTOMER must complete before CREATE_ORDER that
 *   references the same customer).
 */
export class SyncService {
  /**
   * Process a batch of offline sync actions.
   */
  static async processBulk(actions: SyncActionEntry[]): Promise<BulkSyncResponse> {
    // Sort by createdAt ascending to maintain chronological order
    const sorted = [...actions].sort((a, b) => a.createdAt - b.createdAt);

    // Separate CREATE actions (must run first) from UPDATE actions
    const creates = sorted.filter((a) =>
      a.action.startsWith('CREATE_') || a.action.startsWith('ADD_')
    );
    const updates = sorted.filter((a) =>
      !a.action.startsWith('CREATE_') && !a.action.startsWith('ADD_')
    );

    // Phase 1: Process all CREATE/ADD actions sequentially (dependency safety)
    const createResults: SyncActionResult[] = [];
    for (const action of creates) {
      const result = await SyncModel.processAction(action);
      createResults.push(result);
      logger.info(`[Sync] ${result.status.toUpperCase()} ${result.action} (${result.clientId})`);
    }

    // Phase 2: Group UPDATE/PATCH actions by target record ID so mutations to
    // the same record execute chronologically while distinct records run in parallel.
    const groupedUpdates = new Map<string, SyncActionEntry[]>();
    for (const action of updates) {
      const targetId = String((action.payload as Record<string, unknown>)?.id ?? action.clientId);
      const list = groupedUpdates.get(targetId) ?? [];
      list.push(action);
      groupedUpdates.set(targetId, list);
    }

    const updateGroups = await Promise.all(
      Array.from(groupedUpdates.values()).map(async (group) => {
        const groupResults: SyncActionResult[] = [];
        for (const action of group) {
          const result = await SyncModel.processAction(action);
          groupResults.push(result);
          logger.info(`[Sync] ${result.status.toUpperCase()} ${result.action} (${result.clientId})`);
        }
        return groupResults;
      })
    );
    const updateResults = updateGroups.flat();

    const results = [...createResults, ...updateResults];

    const summary: BulkSyncResponse = {
      total:     results.length,
      succeeded: results.filter((r) => r.status === 'succeeded').length,
      skipped:   results.filter((r) => r.status === 'skipped').length,
      failed:    results.filter((r) => r.status === 'failed').length,
      results,
    };

    logger.info(
      `[Sync] Bulk sync complete — total: ${summary.total}, ` +
      `succeeded: ${summary.succeeded}, skipped: ${summary.skipped}, failed: ${summary.failed}`
    );

    return summary;
  }
}
