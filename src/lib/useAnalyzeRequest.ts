import { useEffect, useRef, useState } from "react";
import {
  fetchGithubBranchCommits,
  fetchGithubCommitFiles,
  fetchGithubRepoMeta,
  parseGithubRepoUrl,
} from "@/lib/github";
import { useGithubData } from "@/lib/useGithubData";
import type { PortalJobItem } from "@/types";

export type Granularity = "node" | "module";

/** GitHub returns at most this many branches, so a longer list may be incomplete. */
const BRANCH_LIST_LIMIT = 100;

function repoKeyOf(url: string): string | null {
  const parsed = parseGithubRepoUrl(url);
  return parsed && `${parsed.owner}/${parsed.repo}`.toLowerCase();
}

function toPaths(text: string): string[] {
  const paths = text.split("\n").map((s) => s.trim().replace(/\\/g, "/").replace(/^\/+/, ""));
  return [...new Set(paths.filter(Boolean))];
}

/** The analyze request being edited, with branches, commits, and files looked up on GitHub. */
export function useAnalyzeRequest(initial: { repoUrl: string; branch: string }) {
  const [repoUrl, setRepoUrlText] = useState(initial.repoUrl);
  const [branch, setBranchName] = useState(initial.branch);
  const [commitSha, setCommitShaText] = useState("");
  const [changedFilesText, setChangedFilesText] = useState("");
  const [granularity, setGranularity] = useState<Granularity>("node");
  const [refreshCount, setRefreshCount] = useState(0);
  /** The commit whose files still have to be filled in; a restored job keeps its own list. */
  const fillFilesFor = useRef<string | null>(null);

  const parsed = parseGithubRepoUrl(repoUrl);
  const repoKey = repoKeyOf(repoUrl);
  const branchName = branch.trim();
  const sha = commitSha.trim();
  const shaIsValid = /^[0-9a-fA-F]{6,64}$/.test(sha);

  const repo = useGithubData(repoKey, refreshCount, (options) =>
    fetchGithubRepoMeta(parsed!.owner, parsed!.repo, options)
  );
  const branchExists = repo.data?.branches.includes(branchName) ?? false;
  const commits = useGithubData(
    repoKey && branchExists ? `${repoKey}@${branchName}` : null,
    refreshCount,
    (options) => fetchGithubBranchCommits(parsed!.owner, parsed!.repo, branchName, options)
  );
  const files = useGithubData(
    repoKey && shaIsValid ? `${repoKey}#${sha}` : null,
    refreshCount,
    (options) => fetchGithubCommitFiles(parsed!.owner, parsed!.repo, sha, options)
  );

  // The API rejects a branch that does not exist, so an unknown one becomes the default.
  useEffect(() => {
    const meta = repo.data;
    if (!meta) return;
    setBranchName((prev) => {
      const name = prev.trim();
      const mayExist = meta.branches.includes(name) || meta.branches.length >= BRANCH_LIST_LIMIT;
      return name && mayExist ? prev : meta.defaultBranch;
    });
  }, [repo.data]);

  useEffect(() => {
    if (!files.data || fillFilesFor.current !== sha) return;
    fillFilesFor.current = null;
    setChangedFilesText(files.data.map((f) => f.filename).join("\n"));
  }, [files.data, sha]);

  function setCommitSha(next: string) {
    fillFilesFor.current = next.trim() || null;
    setCommitShaText(next);
    setChangedFilesText("");
  }

  function setBranch(next: string) {
    setBranchName(next);
    setCommitSha("");
  }

  function setRepoUrl(next: string) {
    setRepoUrlText(next);
    if (repoKeyOf(next) !== repoKey) setBranch("");
  }

  function restore(job: PortalJobItem) {
    fillFilesFor.current = null;
    setRepoUrlText(job.repo_url);
    setBranchName(job.branch);
    setCommitShaText(job.commit_sha ?? "");
    setChangedFilesText(job.changed_files.join("\n"));
    setGranularity(job.metadata?.doc_granularity === "module" ? "module" : "node");
  }

  const changedFiles = toPaths(changedFilesText);

  return {
    repoUrl,
    setRepoUrl,
    branch,
    setBranch,
    commitSha,
    setCommitSha,
    changedFiles,
    changedFilesText,
    setChangedFilesText,
    granularity,
    setGranularity,
    restore,
    repo,
    commits,
    files,
    refresh: () => setRefreshCount((n) => n + 1),
    /** An empty file list means the whole repository, so wait until the commit's files are in. */
    ready: shaIsValid ? !files.loading : !sha,
    commitShaInvalid: sha !== "" && !shaIsValid,
    body: {
      repo_url: repoUrl.trim(),
      branch: branchName || "main",
      commit_sha: sha || null,
      changed_files: changedFiles,
      granularity,
    },
  };
}

export type AnalyzeRequest = ReturnType<typeof useAnalyzeRequest>;
