import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const ALLOWED_ENV_KEYS = new Set([
  'ANTHROPIC_BASE_URL',
  'ANTHROPIC_AUTH_TOKEN',
  'ANTHROPIC_MODEL',
  'CLAUDE_CODE_SUBAGENT_MODEL',
  'OPENAI_BASE_URL',
  'OPENAI_API_KEY',
  'GEMINI_API_KEY',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
]);

export function assertSafeWorkspace(workspacePath, homeDir = os.homedir()) {
  const resolved = path.resolve(workspacePath);
  const parsed = path.parse(resolved);
  if (resolved === parsed.root) {
    throw new Error(`Refusing to mount filesystem root (${resolved}) into agent sandbox.`);
  }
  const resolvedHome = path.resolve(homeDir);
  if (resolved === resolvedHome) {
    throw new Error(`Refusing to mount home directory (${resolved}) directly — select a specific project folder.`);
  }
  const lower = resolved.toLowerCase();
  if (['/etc', '/usr', '/var', '/bin', '/sbin', 'c:\\windows', 'c:\\users'].includes(lower)) {
    throw new Error(`Refusing to mount system directory (${resolved}).`);
  }
  return resolved;
}

export function findSensitiveFiles(workspaceDir) {
  const riskyNames = ['.env', '.env.local', '.env.production', 'id_rsa', 'id_ed25519', '.npmrc', '.pypirc'];
  const found = [];
  if (!fs.existsSync(workspaceDir)) return found;
  for (const name of riskyNames) {
    const p = path.join(workspaceDir, name);
    if (fs.existsSync(p)) found.push(name);
  }
  return found;
}

export function buildDockerRunArgs({
  workspaceDir,
  image = 'modelseed/agent-sandbox:latest',
  env = {},
  hideDotenv = false,
  noNetwork = false,
  memory = '4g',
  cpus = '2',
  pidsLimit = '256',
  command = [],
  homeDir = os.homedir(),
}) {
  const safeDir = assertSafeWorkspace(workspaceDir, homeDir);
  const args = [
    'run',
    '--rm',
    '-it',
    '--read-only',
    '--user', '1001:1001',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges:true',
    '--pids-limit', String(pidsLimit),
    '--memory', String(memory),
    '--cpus', String(cpus),
    '--tmpfs', '/tmp:rw,noexec,nosuid,size=512m',
    '--tmpfs', '/home/agent/.codex:rw,nosuid,size=256m',
    '--tmpfs', '/home/agent/.claude:rw,nosuid,size=128m',
    '--tmpfs', '/home/agent/.cache:rw,nosuid,size=256m',
    '-v', `${safeDir}:/workspace:rw`,
    '-w', '/workspace',
  ];

  if (noNetwork) {
    args.push('--network=none');
  }

  if (hideDotenv) {
    for (const f of findSensitiveFiles(safeDir)) {
      if (f.startsWith('.env')) {
        args.push('-v', `/dev/null:/workspace/${f}:ro`);
      }
    }
  }

  // Strictly pass ONLY allowlisted LLM env vars (never leak AWS/SSH/host secrets)
  args.push('-e', 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1');
  args.push('-e', 'DISABLE_TELEMETRY=1');
  for (const [k, v] of Object.entries(env)) {
    if (ALLOWED_ENV_KEYS.has(k) && typeof v === 'string' && v.length > 0) {
      args.push('-e', `${k}=${v}`);
    }
  }

  args.push(image);
  if (command.length) {
    args.push('-lc', command.join(' '));
  }
  return args;
}
