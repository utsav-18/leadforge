import { Resolver } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { createWebsiteObserver, type ObservationTransport } from "./website-observation";

export function configuredIntelligenceResolvers() {
  const servers = process.env.LEADFORGE_INTELLIGENCE_DNS_SERVERS?.split(",").map((s) => s.trim());
  return servers?.length && servers.every((server) => isIP(server) !== 0) ? servers : null;
}

const transport: ObservationTransport = {
  async resolve(hostname, signal) {
    signal.throwIfAborted();
    const resolver = new Resolver({ timeout: 1500, tries: 1 });
    const servers = configuredIntelligenceResolvers();
    if (!servers) throw new Error("Controlled Intelligence DNS is required");
    resolver.setServers(servers);
    const cancel = () => resolver.cancel();
    signal.addEventListener("abort", cancel, { once: true });
    try {
      return await resolver.resolve4(hostname);
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  },

  get(url, address, signal) {
    const request = url.protocol === "https:" ? httpsRequest : httpRequest;
    return new Promise((resolve, reject) => {
      request(
        {
          // A numeric destination keeps the connection from resolving the name again.
          hostname: address,
          servername: url.hostname,
          rejectUnauthorized: true,
          agent: false,
          method: "GET",
          path: url.pathname,
          signal,
          maxHeaderSize: 8192,
          headers: {
            Host: url.host,
            Accept: "text/html, application/xhtml+xml",
            "Accept-Encoding": "identity",
            "User-Agent": "LeadForge/1.0",
          },
        },
        (response) => {
          const {
            location,
            "content-type": contentType,
            "content-encoding": contentEncoding,
            "content-length": contentLength,
          } = response.headers;
          resolve({
            status: response.statusCode ?? 0,
            ...(location && { location }),
            ...(contentType && { contentType }),
            ...(contentEncoding && { contentEncoding }),
            ...(contentLength !== undefined && { contentLength }),
            body: response,
            close: () => response.destroy(),
          });
        },
      )
        .once("error", reject)
        .end();
    });
  },
};

// The verified worker will own this adapter. Requests must run behind its egress policy.
export const observePublicWebsite = createWebsiteObserver(transport);
