import { describe, expect, it, vi } from "vitest";
import { createWebsiteObserver, type ObservationTransport } from "./website-observation";

const publicAddress = "8.8.8.8";

function page(status: number, options: { location?: string; size?: number } = {}) {
  return {
    status,
    contentType: "text/html; charset=utf-8",
    ...(options.location && { location: options.location }),
    body: (async function* () {
      yield new Uint8Array(options.size ?? 20);
    })(),
    close: vi.fn(),
  };
}

describe("public website observation", () => {
  it.each([
    "ftp://www.example.com",
    "http:example.com",
    "http://127.0.0.1",
    "http://[::1]",
    "http://host.local",
  ])("denies unsupported destinations before DNS or socket access (%s)", async (url) => {
    const resolve = vi.fn();
    const get = vi.fn();
    expect(await createWebsiteObserver({ resolve, get })(url)).toEqual({
      status: "unavailable",
      reason: "unsafe_destination",
    });
    expect(resolve).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
  });

  it.each(["10.0.0.1", "127.0.0.1", "169.254.1.1", "192.0.2.1", "::1", "fe80::1"])(
    "denies a DNS answer containing a non-public address (%s)",
    async (privateAddress) => {
      const get = vi.fn();
      const observe = createWebsiteObserver({
        resolve: async () => [publicAddress, privateAddress],
        get,
      });
      expect(await observe("https://www.example.com/")).toMatchObject({
        status: "unavailable",
        reason: "unsafe_destination",
      });
      expect(get).not.toHaveBeenCalled();
    },
  );

  it("passes a validated numeric destination to the transport and validates each redirect", async () => {
    const redirected = page(302, { location: "https://other.example.com/store" });
    const resolve = vi
      .fn<ObservationTransport["resolve"]>()
      .mockResolvedValueOnce([publicAddress])
      .mockResolvedValueOnce(["10.0.0.1"]);
    const get = vi.fn<ObservationTransport["get"]>().mockResolvedValueOnce(redirected);
    const observe = createWebsiteObserver({ resolve, get });
    expect(await observe("https://www.example.com/?tracking=fixture")).toMatchObject({
      status: "unavailable",
      reason: "unsafe_destination",
    });
    expect(resolve.mock.calls.map(([host]) => host)).toEqual([
      "www.example.com",
      "other.example.com",
    ]);
    expect(get).toHaveBeenCalledExactlyOnceWith(
      new URL("https://www.example.com/"),
      publicAddress,
      expect.any(AbortSignal),
    );
    expect(redirected.close).toHaveBeenCalledOnce();
  });

  it("observes bounded HTML and distinct missing pages without storing body text", async () => {
    const html = page(200);
    const oversized = page(200, { size: 256 * 1024 + 1 });
    const get = vi
      .fn<ObservationTransport["get"]>()
      .mockResolvedValueOnce(html)
      .mockResolvedValueOnce(oversized)
      .mockResolvedValueOnce(page(404));
    const observe = createWebsiteObserver({ resolve: async () => [publicAddress], get });
    const url = "https://www.example.com/";
    expect(await observe(url)).toEqual({ status: "reachable", sourceUrl: url, httpStatus: 200 });
    expect(await observe(url)).toEqual({ status: "unavailable", reason: "response_too_large" });
    expect(await observe(url)).toEqual({ status: "broken", sourceUrl: url, httpStatus: 404 });
    expect(oversized.close).toHaveBeenCalledOnce();
  });

  it("limits redirect chains and reports network failures without inventing observations", async () => {
    const redirect = page(307, { location: "/other" });
    const get = vi.fn<ObservationTransport["get"]>().mockResolvedValue(redirect);
    const observe = createWebsiteObserver({ resolve: async () => [publicAddress], get });
    expect(await observe("https://www.example.com/")).toEqual({
      status: "unavailable",
      reason: "redirect_limit",
    });
    expect(get).toHaveBeenCalledTimes(4);
    get.mockRejectedValue(new Error("Transport failed"));
    expect(await observe("https://www.example.com/")).toEqual({
      status: "unavailable",
      reason: "transport_failure",
    });
  });

  it.each([
    [{ contentLength: "262145" }, "response_too_large"],
    [{ contentLength: "invalid" }, "unsupported_response"],
    [{ contentLength: "100" }, "unsupported_response"],
    [
      {
        contentLength: "0",
        body: (async function* () {
          yield new Uint8Array(0);
        })(),
      },
      "unsupported_response",
    ],
    [{ contentType: "application/json" }, "unsupported_response"],
    [{ contentEncoding: "gzip" }, "unsupported_response"],
  ])("returns a safe result for an unusable HTML response (%j)", async (override, reason) => {
    const response = { ...page(200), ...override };
    const observe = createWebsiteObserver({
      resolve: async () => [publicAddress],
      get: async () => response,
    });
    expect(await observe("https://www.example.com/")).toEqual({ status: "unavailable", reason });
    expect(response.close).toHaveBeenCalledOnce();
  });

  it("caps concurrent work and releases slots after a timed-out observation", async () => {
    const timeout = new AbortController();
    const timer = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
    try {
      const resolve = vi.fn<ObservationTransport["resolve"]>(
        async (_host, signal) =>
          new Promise((_, reject) =>
            signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
          ),
      );
      const get = vi.fn<ObservationTransport["get"]>().mockResolvedValue(page(200));
      const observe = createWebsiteObserver({ resolve, get });
      const first = observe("https://www.example.com/");
      const second = observe("https://www.example.com/");
      expect(await observe("https://www.example.com/")).toEqual({
        status: "unavailable",
        reason: "busy",
      });
      timeout.abort();
      expect(await Promise.all([first, second])).toEqual([
        { status: "unavailable", reason: "timeout" },
        { status: "unavailable", reason: "timeout" },
      ]);
      expect(get).not.toHaveBeenCalled();
      timer.mockReturnValue(new AbortController().signal);
      resolve.mockResolvedValueOnce([publicAddress]);
      expect(await observe("https://www.example.com/")).toMatchObject({ status: "reachable" });
    } finally {
      timer.mockRestore();
    }
  });
});
