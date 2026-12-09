#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { buildDockerRunArgs, findSensitiveFiles } from '../src/sandbox.mjs';

function printHelp() {
  console.log(`agent-sandbox v1.0.0 — Hardened non-root Docker sandbox for Claude Code, Codex CLI, DeepSeek Harness & OpenCode

Usage:
  agent-sandbox --dir ./my-project [--dry-run] [--hide-dotenv] [--no-network] [--base-url <url>]

Options:
  --dir <path>         Project directory to mount at /workspace (refuses /, $HOME, system dirs)
  --image <tag>        Docker image tag (default: modelseed/agent-sandbox:latest)
  --base-url <url>     API base URL forwarded as ANTHROPIC_BASE_URL & OPENAI_BASE_URL/v1
  --hide-dotenv        Shadow .env* files inside /workspace with /dev/null
  --no-network         Run container with --network=none (fully offline)
  --dry-run            Print the hardened docker run command without executing it
  --help               Show this help

Pair with scoped prepaid API keys (hard credit cap, zero runaway bills) & X-Modelseed-Privacy-Mask:
  https://modelseed.dev/trust/`);
}

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  printHelp();
  process.exit(0);
}

let workspaceDir = process.cwd();
let image = 'modelseed/agent-sandbox:latest';
let hideDotenv = false;
let noNetwork = false;
let dryRun = false;
let baseUrl = '';

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir') workspaceDir = args[++i] || workspaceDir;
  else if (args[i] === '--image') image = args[++i] || image;
  else if (args[i] === '--base-url') baseUrl = args[++i] || '';
  else if (args[i] === '--hide-dotenv') hideDotenv = true;
  else if (args[i] === '--no-network') noNetwork = true;
  else if (args[i] === '--dry-run') dryRun = true;
}

const env = { ...process.env };
if (baseUrl) {
  const clean = baseUrl.replace(/\/+$/, '');
  env.ANTHROPIC_BASE_URL = clean.replace(/\/v1$/, '');
  env.OPENAI_BASE_URL = /\/v1$/.test(clean) ? clean : `${clean}/v1`;
}

const risky = findSensitiveFiles(workspaceDir);
if (risky.length && !hideDotenv) {
  console.warn(`[agent-sandbox] Warning: sensitive files found in workspace: ${risky.join(', ')} (pass --hide-dotenv to mask .env* inside container)`);
}

const dockerArgs = buildDockerRunArgs({ workspaceDir, image, env, hideDotenv, noNetwork });
if (dryRun) {
  console.log('docker ' + dockerArgs.map(a => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' '));
  process.exit(0);
}

const r = spawnSync('docker', dockerArgs, { stdio: 'inherit' });
process.exit(r.status ?? 1);
