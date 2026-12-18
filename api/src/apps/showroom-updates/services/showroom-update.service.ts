import type {
  ShowroomUpdate,
  ShowroomUpdateChange,
  ShowroomUpdateEvent,
  ShowroomUpdateSaveRequest,
} from '@swiftslip/shared/showroom-updates';
import { isHttpUrl } from '@swiftslip/shared/showroom-updates';
import {
  showroomUpdateRemarksMeta,
  showroomUpdateResponsibleMeta,
  showroomUpdateSheetDate,
  showroomUpdateStatusMeta,
  showroomUpdateVehicleMeta,
} from '@swiftslip/shared/showroom-updates';
import type { SessionUser } from '@swiftslip/shared/types';
import { ErrorResponse, ServiceResponse } from '../../../common/shared';
import { ActivityLogService } from '../../activity-log';
import { ShowroomUpdateRepository } from '../repositories';

/** What a cleared cell reads as in the audit line. */
const EMPTY = '—';

const MAP_LINK_TIMEOUT_MS = 6000;
const MAP_LINK_MAX_REDIRECTS = 5;
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

/** Only Google hosts are fetched, so an arbitrary URL cannot be probed. */
function isGoogleMapsHost(hostname: string, pathname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'maps.app.goo.gl') return true;
  if (host === 'goo.gl') return pathname.startsWith('/maps');
  if (host === 'maps.google.com' || host.startsWith('maps.google.')) {
    return true;
  }
  if (host === 'google.com' || host.endsWith('.google.com')) {
    return pathname === '/maps' || pathname.startsWith('/maps/');
  }
  return (
    /^(www\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host) &&
    (pathname === '/maps' || pathname.startsWith('/maps/'))
  );
}

function isGoogleMapsUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!isHttpUrl(trimmed)) return false;
  try {
    const url = new URL(trimmed);
    return isGoogleMapsHost(url.hostname, url.pathname);
  } catch {
    return false;
  }
}

/** A share link whose target is only known after following a redirect. */
function isShortGoogleMapsLink(value: string | null): value is string {
  if (!value) return false;
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    return (
      host === 'maps.app.goo.gl' ||
      (host === 'goo.gl' && url.pathname.startsWith('/maps'))
    );
  } catch {
    return false;
  }
}

/** True once a resolved Maps URL contains a pin (`@lat,lng`, `!3d!4d`, q=...). */
function hasGoogleMapsCoordinates(value: string): boolean {
  return (
    /@-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?/.test(value) ||
    /!3d-?\d+(?:\.\d+)?!4d-?\d+(?:\.\d+)?/i.test(value) ||
    /[?&](?:q|query|ll|center|destination|daddr)=-?\d+(?:\.\d+)?(?:,|%2C|\+| )-?\d+(?:\.\d+)?/i.test(
      value,
    )
  );
}

/**
 * Google sometimes sends datacenter clients through a consent interstitial
 * (`consent.google.com/...?continue=<maps url>`) before the Maps redirect.
 * Unwrap its `continue` target so the real Maps URL can be validated/followed.
 */
function unwrapGoogleRedirect(value: string): string {
  try {
    const url = new URL(value);
    if (url.hostname.toLowerCase() === 'consent.google.com') {
      const continued = url.searchParams.get('continue');
      if (continued) {
        const target = new URL(continued, 'https://www.google.com').toString();
        if (isGoogleMapsUrl(target)) return target;
      }
    }
  } catch {
    // Let the caller's URL validation report a malformed redirect.
  }
  return value;
}

/**
 * Follow a Google Maps short share link to its place URL, where the
 * coordinates live. Redirects may only stay on Google Maps hosts.
 *
 * The first redirect usually already contains the pin, so stop as soon as a
 * coordinate-bearing URL appears instead of fetching the full Maps page.
 */
async function resolveGoogleMapsUrl(input: string): Promise<string> {
  const start = input.trim();
  if (!isGoogleMapsUrl(start)) {
    throw new ErrorResponse(
      'BAD_REQUEST',
      'Use a Google Maps link to load a map preview.',
    );
  }

  let current = start;
  for (let hop = 0; hop <= MAP_LINK_MAX_REDIRECTS; hop++) {
    if (current !== start && hasGoogleMapsCoordinates(current)) {
      return current;
    }

    let response: Response;
    try {
      response = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'user-agent': BROWSER_USER_AGENT,
          accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(MAP_LINK_TIMEOUT_MS),
      });
    } catch (error) {
      if (current !== start && !isShortGoogleMapsLink(current)) {
        return current;
      }
      throw new ErrorResponse(
        'SERVICE_UNAVAILABLE',
        'Could not reach Google Maps to expand that link right now.',
        [],
        error instanceof Error ? error : undefined,
      );
    }

    const location = response.headers.get('location');
    await response.body?.cancel().catch(() => undefined);
    if (response.status < 300 || response.status >= 400 || !location) {
      if (current !== start && !isShortGoogleMapsLink(current)) {
        return current;
      }
      if (response.status === 429) {
        throw new ErrorResponse(
          'SERVICE_UNAVAILABLE',
          'Google Maps is rate limiting link expansion right now. Try again shortly.',
        );
      }
      throw new ErrorResponse(
        'BAD_REQUEST',
        'That link does not resolve to a Google Maps place.',
      );
    }

    let next: string;
    try {
      next = unwrapGoogleRedirect(new URL(location, current).toString());
    } catch {
      throw new ErrorResponse(
        'BAD_REQUEST',
        'Google Maps returned an invalid redirect for that link.',
      );
    }
    if (!isGoogleMapsUrl(next)) {
      throw new ErrorResponse(
        'BAD_REQUEST',
        'That link does not resolve to a Google Maps place.',
      );
    }
    current = next;
  }

  if (!isShortGoogleMapsLink(current)) return current;
  throw new ErrorResponse(
    'BAD_REQUEST',
    'That Google Maps link redirected too many times.',
  );
}

/**
 * Resolve a short link for the `map_resolved_url` cache. Best effort: a save
 * still succeeds when Google is unreachable, and the first map open/later list
 * pass can fill the cache.
 */
async function resolveMapUrlForStorage(
  mapUrl: string | null,
): Promise<string | null> {
  if (!mapUrl || !isShortGoogleMapsLink(mapUrl)) return null;
  try {
    const resolved = await resolveGoogleMapsUrl(mapUrl);
    return isShortGoogleMapsLink(resolved) ? null : resolved;
  } catch {
    return null;
  }
}

function asText(value: string | null): string {
  return value?.trim() ? value : EMPTY;
}

/**
 * Only the fields that actually moved, with their display labels, so an edit
 * reads as "Status: OPEN → READY" instead of a JSON dump.
 */
function describeChanges(
  before: ShowroomUpdate,
  after: ShowroomUpdateSaveRequest,
): ShowroomUpdateChange[] {
  const changes: ShowroomUpdateChange[] = [];
  const add = (field: string, from: string, to: string) => {
    if (from !== to) changes.push({ field, from, to });
  };

  add(
    'Showroom name',
    asText(before.showroom_name),
    asText(after.showroomName),
  );
  add('Location', asText(before.location), asText(after.location));
  add('Map link', asText(before.map_url), asText(after.mapUrl));
  add('Map label', asText(before.map_label), asText(after.mapLabel));
  add(
    'Status',
    showroomUpdateStatusMeta(before.status)?.label ?? EMPTY,
    showroomUpdateStatusMeta(after.status)?.label ?? EMPTY,
  );
  add('Requirements', asText(before.requirements), asText(after.requirements));
  add(
    'Action required',
    asText(before.action_required),
    asText(after.actionRequired),
  );
  add(
    'Responsible person',
    showroomUpdateResponsibleMeta(before.responsible_person)?.label ?? EMPTY,
    showroomUpdateResponsibleMeta(after.responsiblePerson)?.label ?? EMPTY,
  );
  add(
    'Remarks',
    showroomUpdateRemarksMeta(before.remarks)?.label ?? EMPTY,
    showroomUpdateRemarksMeta(after.remarks)?.label ?? EMPTY,
  );
  add(
    'Date open',
    showroomUpdateSheetDate(before.open_date) || EMPTY,
    showroomUpdateSheetDate(after.openDate) || EMPTY,
  );
  add(
    'Vehicle',
    showroomUpdateVehicleMeta(before.vehicle)?.label ?? EMPTY,
    showroomUpdateVehicleMeta(after.vehicle)?.label ?? EMPTY,
  );

  return changes;
}

/** A row where nothing is set, so a new showroom's audit trail reads "— → …". */
const BLANK_ROW: ShowroomUpdate = {
  update_id: 0,
  sr_no: 0,
  showroom_name: '',
  location: '',
  status: null,
  requirements: null,
  action_required: null,
  responsible_person: null,
  remarks: null,
  open_date: null,
  vehicle: null,
  map_url: null,
  map_label: null,
  map_resolved_url: null,
  updated_by: null,
  updated_at: null,
};

function normalized(
  input: ShowroomUpdateSaveRequest,
): ShowroomUpdateSaveRequest {
  return {
    ...input,
    requirements: input.requirements?.trim() || null,
    actionRequired: input.actionRequired?.trim() || null,
    mapUrl: input.mapUrl?.trim() || null,
    mapLabel: input.mapLabel?.trim() || null,
  };
}

/**
 * The board's reads and its one write. Every method answers `ServiceResponse`
 * and never throws; the repository is the only place that speaks SQL.
 */
class ShowroomUpdateService {
  private readonly repository = new ShowroomUpdateRepository();

  async list(): Promise<ServiceResponse<ShowroomUpdate>> {
    try {
      const documents = await this.repository.findAll();
      // Existing short links are backfilled in the background, so the first
      // board load is not held up by outbound Google requests.
      void this.backfillMapLinks(documents).catch(() => undefined);
      return { success: true, documents };
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof ErrorResponse
            ? error
            : new ErrorResponse(
                'INTERNAL_SERVER_ERROR',
                (error as Error).message,
              ),
      };
    }
  }

  /**
   * Cache expanded targets for rows that already have a short map_url. Four
   * workers at a time keep the first pass quick without hammering Google.
   */
  private async backfillMapLinks(rows: ShowroomUpdate[]): Promise<void> {
    const queue = rows.filter(
      (row): row is ShowroomUpdate & { map_url: string } =>
        isShortGoogleMapsLink(row.map_url) && !row.map_resolved_url,
    );
    const worker = async () => {
      while (queue.length > 0) {
        const row = queue.shift();
        if (!row) continue;
        const resolved = await resolveMapUrlForStorage(row.map_url);
        if (!resolved) continue;
        try {
          await this.repository.updateResolvedMapUrl(
            row.update_id,
            row.map_url,
            resolved,
          );
        } catch {
          // A cache write failure must never break the board.
        }
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(4, queue.length) }, () => worker()),
    );
  }

  async history(
    updateId: number,
  ): Promise<ServiceResponse<ShowroomUpdateEvent>> {
    try {
      const documents = await this.repository.findEvents(updateId);
      return { success: true, documents };
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof ErrorResponse
            ? error
            : new ErrorResponse(
                'INTERNAL_SERVER_ERROR',
                (error as Error).message,
              ),
      };
    }
  }

  /** Expand a short Google Maps share link for the drawer's map preview. */
  async resolveMapLink(url: string): Promise<ServiceResponse<{ url: string }>> {
    try {
      const resolved = await resolveGoogleMapsUrl(url);
      return { success: true, document: { url: resolved } };
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof ErrorResponse
            ? error
            : new ErrorResponse(
                'INTERNAL_SERVER_ERROR',
                (error as Error).message,
              ),
      };
    }
  }

  async save(
    actor: SessionUser,
    updateId: number,
    input: ShowroomUpdateSaveRequest,
  ): Promise<ServiceResponse<ShowroomUpdate>> {
    try {
      const before = await this.repository.findById(updateId);
      if (!before) {
        throw new ErrorResponse(
          'NOT_FOUND_ERROR',
          'That showroom is no longer on the board.',
        );
      }

      // The seed's text carries trailing spaces in a couple of cells; trimming
      // here keeps the board and the export equal without rejecting the save.
      const clean = normalized(input);

      const changes = describeChanges(before, clean);
      if (changes.length === 0) {
        return { success: true, document: before };
      }

      // Only resolve when the link itself changed; editing status or notes
      // must not hit Google again. A changed link replaces the cached target.
      const resolvedMapUrl =
        clean.mapUrl === before.map_url
          ? before.map_resolved_url
          : await resolveMapUrlForStorage(clean.mapUrl);

      const document = await this.repository.save(
        updateId,
        clean,
        actor,
        changes,
        resolvedMapUrl,
      );

      await ActivityLogService.logBy(actor, {
        action: 'showroom_update.saved',
        target: `${before.showroom_name} (No. ${before.sr_no})`,
        detail: changes
          .map((change) => `${change.field}: ${change.from} → ${change.to}`)
          .join(' · '),
      });

      return { success: true, document };
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof ErrorResponse
            ? error
            : new ErrorResponse(
                'INTERNAL_SERVER_ERROR',
                (error as Error).message,
              ),
      };
    }
  }

  /**
   * Add a showroom. Every field except the name and location may be empty, so
   * a place can be put on the board before its papers arrive. The No. is the
   * repository's job; the audit line records the starting values.
   */
  async create(
    actor: SessionUser,
    input: ShowroomUpdateSaveRequest,
  ): Promise<ServiceResponse<ShowroomUpdate>> {
    try {
      const clean = normalized(input);
      const changes = describeChanges(BLANK_ROW, clean);
      const resolvedMapUrl = await resolveMapUrlForStorage(clean.mapUrl);
      const document = await this.repository.create(
        clean,
        actor,
        changes,
        resolvedMapUrl,
      );

      await ActivityLogService.logBy(actor, {
        action: 'showroom_update.created',
        target: `${document.showroom_name} (No. ${document.sr_no})`,
        detail: changes
          .map((change) => `${change.field}: ${change.from} → ${change.to}`)
          .join(' · '),
      });

      return { success: true, document };
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof ErrorResponse
            ? error
            : new ErrorResponse(
                'INTERNAL_SERVER_ERROR',
                (error as Error).message,
              ),
      };
    }
  }

  /**
   * Remove the ticked showrooms in one statement. Their history cascades; the
   * activity log keeps one line for the batch, like the board's other writes.
   */
  async removeMany(
    actor: SessionUser,
    ids: number[],
  ): Promise<ServiceResponse<{ deleted: number }>> {
    try {
      const removed = await this.repository.deleteMany(ids);
      if (removed.length > 0) {
        const names = removed.map(
          (row) => `${row.showroom_name} (No. ${row.sr_no})`,
        );
        await ActivityLogService.logBy(actor, {
          action: 'showroom_update.deleted',
          target: names.length === 1 ? names[0] : `${names.length} showrooms`,
          detail: names.join(' · '),
        });
      }
      return { success: true, document: { deleted: removed.length } };
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof ErrorResponse
            ? error
            : new ErrorResponse(
                'INTERNAL_SERVER_ERROR',
                (error as Error).message,
              ),
      };
    }
  }
}

export default new ShowroomUpdateService();
