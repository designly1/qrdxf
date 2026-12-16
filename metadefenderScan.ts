import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const API_BASE = 'https://api.metadefender.com/v4';
const POLL_INTERVAL_MS = 5_000;
const POLL_TIMEOUT_MS = 15 * 60_000;

const SCAN_EXTENSIONS = new Set([
  '.exe',
  '.msi',
  '.dmg',
  '.deb',
  '.rpm',
  '.zip',
  '.appimage',
]);

type EngineResult = {
  threat_found?: string;
  scan_result_i?: number;
};

type ScanReport = {
  data_id?: string;
  scan_results?: {
    scan_all_result_i?: number;
    scan_all_result_a?: string;
    progress_percentage?: number;
    total_detected_avs?: number;
    total_avs?: number;
    scan_details?: Record<string, EngineResult>;
  };
  file_info?: {
    display_name?: string;
    sha256?: string;
  };
  error?: {
    code?: number;
    messages?: string[];
  };
};

function reportUrl(dataId: string): string {
  return `https://metadefender.opswat.com/results#/file/${dataId}/regular/overview`;
}

function apiKey(): string {
  const key = process.env.META_DEF_API_KEY;
  if (!key) {
    throw new Error(
      'META_DEF_API_KEY is not set. Add it in Infisical; npm run make and npm run publish inject it.',
    );
  }
  return key;
}

async function api(pathname: string, init?: RequestInit): Promise<ScanReport> {
  const response = await fetch(`${API_BASE}${pathname}`, {
    ...init,
    headers: {
      apikey: apiKey(),
      ...(init?.headers ?? {}),
    },
  });
  const body = (await response.json()) as ScanReport;
  if (!response.ok) {
    const detail = body.error?.messages?.join('; ') || response.statusText;
    const error = new Error(`MetaDefender ${pathname} failed (${response.status}): ${detail}`);
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return body;
}

async function lookupHash(sha256: string): Promise<ScanReport | undefined> {
  try {
    return await api(`/hash/${sha256}`);
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status === 404) {
      return undefined;
    }
    throw error;
  }
}

async function uploadFile(filePath: string): Promise<string> {
  const body = await readFile(filePath);
  const report = await api('/file', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      filename: path.basename(filePath),
    },
    body,
  });
  if (!report.data_id) {
    throw new Error(`MetaDefender upload of ${path.basename(filePath)} did not return a data_id`);
  }
  return report.data_id;
}

async function waitForReport(dataId: string): Promise<ScanReport> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  for (;;) {
    const report = await api(`/file/${dataId}`);
    const progress = report.scan_results?.progress_percentage ?? 0;
    if (progress >= 100) {
      return report;
    }
    if (Date.now() >= deadline) {
      throw new Error(`MetaDefender scan timed out for data_id ${dataId} at ${progress}%`);
    }
    await new Promise((resolve) => {
      setTimeout(resolve, POLL_INTERVAL_MS);
    });
  }
}

function detections(report: ScanReport): string[] {
  const details = report.scan_results?.scan_details ?? {};
  return Object.entries(details)
    .filter(([, engine]) => engine.threat_found)
    .map(([name, engine]) => `${name}: ${engine.threat_found}`);
}

async function scanFile(filePath: string): Promise<void> {
  const name = path.basename(filePath);
  const sha256 = createHash('sha256').update(await readFile(filePath)).digest('hex');
  console.log(`MetaDefender: scanning ${name} (${sha256})`);

  const existing = await lookupHash(sha256);
  const report = existing?.scan_results?.progress_percentage === 100
    ? existing
    : await waitForReport(existing?.data_id ?? await uploadFile(filePath));

  const results = report.scan_results;
  const verdict = results?.scan_all_result_a ?? 'unknown';
  const detected = results?.total_detected_avs ?? 0;
  const total = results?.total_avs ?? 0;
  const hits = detections(report);
  const link = report.data_id ? reportUrl(report.data_id) : '(no data_id)';

  console.log(`MetaDefender: ${name} — ${verdict} (${detected}/${total})`);
  console.log(`  ${link}`);
  hits.forEach((hit) => console.log(`  ${hit}`));

  // 253 is "Not Scanned. Rate Limit Exceeded" when the free-tier sandbox queue is full.
  // The antivirus verdict still stands when no engine reported a detection.
  const sandboxSkipped = results?.scan_all_result_i === 253 && detected === 0;
  if (sandboxSkipped) {
    console.log('  Sandbox was not scanned (rate limit). Antivirus verdict had no detections.');
  }

  if (results?.scan_all_result_i !== 0 && !sandboxSkipped) {
    const detail = hits.length > 0 ? `\n${hits.join('\n')}` : '';
    throw new Error(`MetaDefender did not return a clean result for ${name}: ${verdict}${detail}\n${link}`);
  }
}

export async function scanReleaseArtifacts(artifacts: string[]): Promise<void> {
  const targets = artifacts.filter((artifact) => SCAN_EXTENSIONS.has(path.extname(artifact).toLowerCase()));
  if (targets.length === 0) {
    return;
  }
  apiKey();
  for (const artifact of targets) {
    await scanFile(artifact);
  }
}
