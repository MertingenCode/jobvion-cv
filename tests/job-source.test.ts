import { describe, expect, it, vi } from "vitest";
import { extractJobPosting, readJobLink } from "@/lib/application/job-source";

vi.mock("server-only", () => ({}));

describe("job posting source", () => {
  it("extracts only structured job text from a public listing", () => {
    const description = "<p>Work with the product team on TypeScript applications and coordinate testing &amp; releases.</p><p>SQL experience is preferred.</p>";
    const post = { "@type": "JobPosting", title: "Engineer", description, hiringOrganization: { name: "Example Studio" } };
    const html = '<script type="application/ld+json">' + JSON.stringify({ "@graph": [post] }) + "</script>";
    expect(extractJobPosting(html)).toContain("Engineer\n\nExample Studio\n\n");
    expect(extractJobPosting(html)).toContain("testing & releases.\nSQL");
    expect(extractJobPosting("<title>Login</title><p>Access this listing by signing in.</p>")).toBeNull();
  });

  it("does not fetch an unlisted host or non-HTTPS URL", async () => {
    await expect(readJobLink("https://example.com/job")).resolves.toBeNull();
    await expect(readJobLink("http://linkedin.com/jobs/")).resolves.toBeNull();
  });
});
