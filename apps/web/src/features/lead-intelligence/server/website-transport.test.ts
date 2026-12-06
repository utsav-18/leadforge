import { Resolver } from "node:dns/promises";
import { EventEmitter } from "node:events";
import { request } from "node:https";
import { Readable } from "node:stream";
import { expect, it, vi } from "vitest";
import { observePublicWebsite } from "./website-transport";

vi.mock("node:https", () => ({ request: vi.fn() }));

it("connects to the validated IPv4 address while verifying the original TLS host", async () => {
  vi.stubEnv("LEADFORGE_INTELLIGENCE_DNS_SERVERS", "192.0.2.53");
  const dns = vi.spyOn(Resolver.prototype, "resolve4").mockResolvedValue(["8.8.8.8"]);
  const setServers = vi.spyOn(Resolver.prototype, "setServers").mockImplementation(() => {});
  const incoming = Object.assign(Readable.from([Buffer.from("<html>fixture</html>")]), {
    headers: { "content-type": "text/html" },
    statusCode: 200,
  });
  const outgoing = Object.assign(new EventEmitter(), {
    end: vi.fn(),
  });
  const https = vi.mocked(request);
  https.mockImplementationOnce((...args) => {
    const callback = args.find((arg) => typeof arg === "function");
    outgoing.end.mockImplementationOnce(() => callback?.(incoming as never));
    return outgoing as never;
  });
  try {
    expect(await observePublicWebsite("https://www.example.com/products?fixture=private")).toEqual({
      status: "reachable",
      sourceUrl: "https://www.example.com/products",
      httpStatus: 200,
    });
    expect(dns).toHaveBeenCalledExactlyOnceWith("www.example.com");
    expect(setServers).toHaveBeenCalledExactlyOnceWith(["192.0.2.53"]);
    expect(https).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        hostname: "8.8.8.8",
        servername: "www.example.com",
        rejectUnauthorized: true,
        agent: false,
        path: "/products",
        headers: {
          Host: "www.example.com",
          Accept: "text/html, application/xhtml+xml",
          "Accept-Encoding": "identity",
          "User-Agent": "LeadForge/1.0",
        },
      }),
      expect.any(Function),
    );
  } finally {
    dns.mockRestore();
    setServers.mockRestore();
    vi.unstubAllEnvs();
  }
});

it("fails closed without a controlled resolver", async () => {
  vi.stubEnv("LEADFORGE_INTELLIGENCE_DNS_SERVERS", "");
  try {
    await expect(observePublicWebsite("https://www.example.com/")).resolves.toEqual({
      status: "unavailable",
      reason: "transport_failure",
    });
  } finally {
    vi.unstubAllEnvs();
  }
});
