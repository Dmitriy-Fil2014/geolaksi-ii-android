#!/usr/bin/env node
/** Одноразовый помощник: скачивает журнал упавшей сборки GitHub Actions. */
import { writeFile } from "node:fs/promises";

const token = (process.env.GITHUB_TOKEN || "").trim();
const owner = "Dmitriy-Fil2014";
const repo = "geolaksi-ii-android";
const headers = {
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "geolaksi-ii-logs",
};

const get = async (path) => {
  const response = await fetch(`https://api.github.com${path}`, { headers });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { ok: response.ok, status: response.status, json, text };
};

const runs = await get(`/repos/${owner}/${repo}/actions/runs?per_page=5`);
const run = (runs.json?.workflow_runs || [])[0];
if (!run) {
  console.error("Сборки не найдены");
  process.exit(0);
}
const jobs = await get(`/repos/${owner}/${repo}/actions/runs/${run.id}/jobs`);
const summary = {
  runId: run.id,
  runUrl: run.html_url,
  conclusion: run.conclusion,
  jobs: (jobs.json?.jobs || []).map((job) => ({
    id: job.id,
    name: job.name,
    conclusion: job.conclusion,
    steps: (job.steps || []).map((step) => ({ name: step.name, conclusion: step.conclusion })),
  })),
  logFiles: [],
};

for (const job of jobs.json?.jobs || []) {
  const response = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/actions/jobs/${job.id}/logs`,
    { headers, redirect: "follow" },
  );
  if (!response.ok) {
    summary.logFiles.push({ jobId: job.id, error: response.status });
    continue;
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const path = `/workspace/github-job-${job.id}.zip`;
  await writeFile(path, bytes);
  summary.logFiles.push({ jobId: job.id, path, bytes: bytes.length });
}

await writeFile("/workspace/.logs-status.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
