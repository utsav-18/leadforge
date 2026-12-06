import { BlockList, isIP } from "node:net";

const nonPublic = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  nonPublic.addSubnet(network, prefix);
}

const maxRedirects = 3;
const maxBytes = 256 * 1024;
const maxConcurrent = 2;
const timeoutMs = 5000;
const redirectStatuses = new Set([301, 302, 303, 307, 308]);

type UnavailableReason =
  | "missing_url"
  | "unsafe_destination"
  | "redirect_limit"
  | "unsupported_response"
  | "response_too_large"
  | "transport_failure"
  | "timeout"
  | "busy";

export type WebsiteObservation =
  | { status: "reachable" | "broken"; sourceUrl: string; httpStatus: number }
  | { status: "unavailable"; reason: UnavailableReason };

type PageResponse = {
  status: number;
  location?: string;
  contentType?: string;
  contentEncoding?: string;
  contentLength?: string;
  body: AsyncIterable<Uint8Array>;
  close(): void;
};

export type ObservationTransport = {
  resolve(hostname: string, signal: AbortSignal): Promise<readonly string[]>;
  get(url: URL, address: string, signal: AbortSignal): Promise<PageResponse>;
};

function parsePublicUrl(input: string, base?: URL): URL | null {
  if (input.length > 2048 || /[\s\\]/u.test(input)) return null;
  if (!base && !/^https?:\/\//i.test(input)) return null;
  const url = URL.parse(input, base);
  if (
    !url ||
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password ||
    url.port ||
    url.hostname.length > 253 ||
    !url.hostname.includes(".") ||
    isIP(url.hostname) !== 0 ||
    !url.hostname.split(".").every((label) => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(label)) ||
    /\.(?:localhost|local|internal|invalid|test|example|onion|arpa)$/i.test(url.hostname)
  ) {
    return null;
  }
  url.hash = "";
  // Public observation needs neither tracking parameters nor query tokens.
  url.search = "";
  return url;
}

function unavailable(reason: UnavailableReason): WebsiteObservation {
  return { status: "unavailable", reason };
}

export function createWebsiteObserver(transport: ObservationTransport) {
  let active = 0;
  return async function observe(input: string | null): Promise<WebsiteObservation> {
    if (!input) return unavailable("missing_url");
    const initial = parsePublicUrl(input);
    if (!initial) return unavailable("unsafe_destination");
    let url: URL = initial;
    if (active >= maxConcurrent) return unavailable("busy");
    active++;
    const signal = AbortSignal.timeout(timeoutMs);

    try {
      for (let redirects = 0; redirects <= maxRedirects; redirects++) {
        signal.throwIfAborted();
        const addresses = await transport.resolve(url.hostname, signal);
        const [address] = addresses;
        if (!address || addresses.some((ip) => isIP(ip) !== 4 || nonPublic.check(ip))) {
          return unavailable("unsafe_destination");
        }
        // The transport must use this exact address for the connection and retain the URL host for TLS.
        const response = await transport.get(url, address, signal);
        try {
          signal.throwIfAborted();
          if (redirectStatuses.has(response.status)) {
            const next = response.location ? parsePublicUrl(response.location, url) : null;
            if (!next || (url.protocol === "https:" && next.protocol !== "https:")) {
              return unavailable("unsafe_destination");
            }
            if (redirects === maxRedirects) return unavailable("redirect_limit");
            url = next;
            continue;
          }

          const sourceUrl = url.href;
          const httpStatus = response.status;
          if (httpStatus === 404 || httpStatus === 410) {
            return { status: "broken", sourceUrl, httpStatus };
          }
          const type = response.contentType?.split(";")[0]?.trim().toLowerCase();
          if (
            httpStatus !== 200 ||
            (type !== "text/html" && type !== "application/xhtml+xml") ||
            (response.contentEncoding && response.contentEncoding.toLowerCase() !== "identity")
          ) {
            return unavailable("unsupported_response");
          }
          const length = response.contentLength;
          if (length !== undefined && !/^\d+$/.test(length)) {
            return unavailable("unsupported_response");
          }
          const expectedBytes = length === undefined ? undefined : Number(length);
          if (expectedBytes !== undefined && expectedBytes > maxBytes) {
            return unavailable("response_too_large");
          }
          let bytes = 0;
          for await (const chunk of response.body) {
            signal.throwIfAborted();
            bytes += chunk.byteLength;
            if (bytes > maxBytes) return unavailable("response_too_large");
          }
          signal.throwIfAborted();
          if (bytes === 0 || (expectedBytes !== undefined && bytes !== expectedBytes)) {
            return unavailable("unsupported_response");
          }
          return { status: "reachable", sourceUrl, httpStatus };
        } finally {
          response.close();
        }
      }
      return unavailable("redirect_limit");
    } catch {
      return unavailable(signal.aborted ? "timeout" : "transport_failure");
    } finally {
      active--;
    }
  };
}
