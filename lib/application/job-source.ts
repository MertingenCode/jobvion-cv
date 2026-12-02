import "server-only";
import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { BlockList } from "node:net";

export const jobBoards = ["glassdoor.com", "monster.com", "ziprecruiter.com", "wellfound.com",
  "weworkremotely.com", "remoteok.com", "upwork.com", "fiverr.com", "linkedin.com", "kariyer.net"] as const;

const blocked = new BlockList();
for (const [network, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) blocked.addSubnet(network, bits);

function eligible(url: URL) {
  return url.protocol === "https:" && !url.port && !url.username && !url.password &&
    jobBoards.some((host) => url.hostname === host || url.hostname.endsWith("." + host));
}

const maxBytes = 1_048_576;
const jobDataKeys = new Set(["currentJobId", "jobId", "job", "jk", "v", "position", "jobListingId"]);

async function publicPage(url: URL, signal: AbortSignal, kind: "html" | "rss" | "json" = "html") {
  signal.throwIfAborted();
  const addresses = await new Promise<{ address: string }[]>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    void lookup(url.hostname, { all: true, family: 4 }).then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort));
  });
  if (!addresses.length || addresses.some(({ address }) => blocked.check(address))) throw new Error("Ineligible job host");
  signal.throwIfAborted();
  const accepted = { html: "text/html,application/xhtml+xml", rss: "application/rss+xml,application/xml,text/xml", json: "application/json" }[kind];
  const sizeLimit = kind === "rss" ? 3 * maxBytes : maxBytes;
  return new Promise<{ location?: string; html?: string }>((resolve, reject) => {
    const request = get(url, {
      signal, family: 4, agent: false,
      lookup: (_host, _options, done) => done(null, addresses[0].address, 4),
      headers: { accept: accepted, "accept-encoding": "identity", "user-agent": "Jobvion/1.0" },
    }, (response) => {
      const status = response.statusCode ?? 0;
      if ([301, 302, 303, 307, 308].includes(status)) {
        response.destroy();
        return resolve({ location: response.headers.location });
      }
      const contentType = response.headers["content-type"]?.split(";")[0];
      if (status !== 200 || !contentType || !accepted.split(",").includes(contentType) ||
          Number(response.headers["content-length"]) > sizeLimit) {
        response.destroy();
        return resolve({});
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > sizeLimit) response.destroy(new Error("Job page too large"));
        else chunks.push(chunk);
      });
      response.on("end", () => resolve({ html: Buffer.concat(chunks).toString("utf8") }));
      response.on("error", reject);
      response.on("aborted", reject);
    });
    request.on("error", reject);
  });
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function plain(value: string) {
  return value.replace(/<\/?(?:p|br|li|div|h[1-6])\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (full, entity: string) => {
      if (!entity.startsWith("#")) return entities[entity.toLowerCase()] ?? full;
      const hex = entity[1].toLowerCase() === "x";
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    }).replace(/[\t ]+/g, " ").replace(/\n[\n ]+/g, "\n").trim();
}

function joinPosting(title: string, employer: string, description: string) {
  const body = plain(description);
  return title.trim() && body.length >= 80
    ? [plain(title), plain(employer), body].filter(Boolean).join("\n\n").slice(0, 16000)
    : null;
}

export function extractJobPosting(html: string) {
  for (const script of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    let root: unknown;
    try { root = JSON.parse(script[1]); } catch { continue; }
    const pending = [root];
    for (let visited = 0; pending.length && visited < 1000; visited++) {
      const current = pending.pop();
      if (Array.isArray(current)) { for (const value of current.slice(0, 1000)) pending.push(value); continue; }
      if (!current || typeof current !== "object") continue;
      const item = current as Record<string, unknown>;
      if (item["@graph"]) pending.push(item["@graph"]);
      const types = Array.isArray(item["@type"]) ? item["@type"] : [item["@type"]];
      if (!types.some((type) => type === "JobPosting" || type === "https://schema.org/JobPosting")) continue;
      if (typeof item.title !== "string" || typeof item.description !== "string") continue;
      const company = item.hiringOrganization as { name?: unknown } | undefined;
      const posting = joinPosting(item.title, typeof company?.name === "string" ? company.name : "", item.description);
      if (posting) return posting;
    }
  }
  return null;
}

function kariyerPosting(html: string) {
  const marker = /<div\b[^>]*data-test="qualifications-and-job-description"[^>]*>/i.exec(html);
  const title = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1];
  if (!marker || !title) return null;
  const tail = html.slice(marker.index + marker[0].length);
  let depth = 1;
  for (const tag of tail.matchAll(/<\/?div\b[^>]*>/gi)) {
    depth += tag[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return joinPosting(title, "", tail.slice(0, tag.index));
  }
  return null;
}

function sameListing(link: string, requested: URL) {
  try {
    const url = new URL(plain(link));
    return url.hostname.replace(/^www\./, "") === requested.hostname.replace(/^www\./, "") &&
      url.pathname.replace(/\/$/, "") === requested.pathname.replace(/\/$/, "");
  } catch { return false; }
}

async function findInOfficialFeed(url: URL, signal: AbortSignal) {
  const host = url.hostname.replace(/^www\./, "");
  if (!url.pathname.startsWith("/remote-jobs/")) return null;
  if (host === "remoteok.com") {
    const feed = await publicPage(new URL("https://remoteok.com/api"), signal, "json");
    const jobs: unknown = feed.html && JSON.parse(feed.html);
    if (!Array.isArray(jobs)) return null;
    for (const job of jobs) {
      if (typeof job?.url === "string" && sameListing(job.url, url) &&
          typeof job.position === "string" && typeof job.description === "string") {
        return joinPosting(job.position, typeof job.company === "string" ? job.company : "", job.description);
      }
    }
  }
  if (host === "weworkremotely.com") {
    const feed = await publicPage(new URL("https://weworkremotely.com/remote-jobs.rss"), signal, "rss");
    const readTag = (item: string, tag: "link" | "title" | "description") =>
      (new RegExp("<" + tag + ">([\\s\\S]*?)</" + tag + ">", "i").exec(item)?.[1] ?? "")
        .replace(/^<!\[CDATA\[|\]\]>$/g, "");
    for (const [, item] of (feed.html ?? "").matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
      if (sameListing(readTag(item, "link"), url)) return joinPosting(readTag(item, "title"), "", plain(readTag(item, "description")));
    }
  }
  return null;
}

export async function readJobLink(value: string) {
  const url = new URL(value);
  const signal = AbortSignal.timeout(6500);
  if (!eligible(url)) return null;
  const posted = await findInOfficialFeed(url, signal).catch(() => null);
  if (posted) return posted;
  let current = url;
  for (let hop = 0; hop < 3; hop++) {
    if (!eligible(current)) return null;
    for (const key of [...current.searchParams.keys()]) {
      if (!jobDataKeys.has(key)) current.searchParams.delete(key);
    }
    const page = await publicPage(current, signal);
    if (page.html) return extractJobPosting(page.html) ??
      (current.hostname.replace(/^www\./, "") === "kariyer.net" && current.pathname.startsWith("/is-ilani/") ? kariyerPosting(page.html) : null);
    if (!page.location) return null;
    current = new URL(page.location, current);
  }
  return null;
}
