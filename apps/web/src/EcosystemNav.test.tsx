// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EcosystemNav, ECOSYSTEM_POLL_MS } from "./EcosystemNav";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Dot = "up" | "down";
const body = (tanuki: Dot, kame: Dot) => ({ risu: "up", tanuki, kame });
const UP: Dot = "up";
const DOWN: Dot = "down";

const jsonResponse = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

let container: HTMLElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;

const serve = (routes: { status: () => Promise<Response>; links: () => Promise<Response> }) =>
  fetchMock.mockImplementation((url: string) =>
    url === "/api/ecosystem-links" ? routes.links() : routes.status(),
  );

async function mount() {
  await act(async () => {
    root.render(<EcosystemNav />);
  });
}

const link = (name: string) =>
  container.querySelector<HTMLElement>(`[data-ecosystem-app="${name}"]`)!;
const dot = (name: string) =>
  link(name).querySelector<HTMLElement>("[data-status]")!.getAttribute("data-status");

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("EcosystemNav", () => {
  it("links risu, tanuki and kame on the hana-server names, dotted by up/down from the shared {risu,tanuki,kame} shape", async () => {
    fetchMock.mockImplementation(async () => jsonResponse(body(UP, DOWN)));
    await mount();

    expect(link("risu").getAttribute("href")).toBe("/");
    expect(link("tanuki").getAttribute("href")).toBe("http://tanuki.hana-server");
    expect(link("kame").getAttribute("href")).toBe("http://kame.hana-server");
    expect(dot("tanuki")).toBe("up");
    expect(dot("kame")).toBe("down");
    expect(container.textContent).toContain("Risu");
  });

  it("shows unknown dots but still renders all links when the endpoint rejects", async () => {
    fetchMock.mockRejectedValue(new TypeError("network down"));
    await mount();

    expect(link("risu")).toBeTruthy();
    expect(link("tanuki")).toBeTruthy();
    expect(link("kame")).toBeTruthy();
    expect(dot("tanuki")).toBe("unknown");
    expect(dot("kame")).toBe("unknown");
  });

  it("shows unknown dots on a 500 or a malformed body", async () => {
    fetchMock.mockResolvedValueOnce(new Response("boom", { status: 500 }));
    await mount();
    expect(dot("tanuki")).toBe("unknown");

    await act(async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ nope: 1 }));
      await vi.advanceTimersByTimeAsync(ECOSYSTEM_POLL_MS);
    });
    expect(dot("kame")).toBe("unknown");
  });

  it("links the default hana-server names while the status is unknown", async () => {
    fetchMock.mockRejectedValue(new Error("down"));
    await mount();

    expect(link("tanuki").getAttribute("href")).toBe("http://tanuki.hana-server");
    expect(link("kame").getAttribute("href")).toBe("http://kame.hana-server");
  });

  it("renders the nav immediately, before the status request settles", async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    await mount();

    expect(link("risu")).toBeTruthy();
    expect(dot("tanuki")).toBe("unknown");
    expect(dot("kame")).toBe("unknown");
  });

  it("refreshes periodically and recovers from a failure", async () => {
    fetchMock.mockRejectedValueOnce(new Error("down"));
    await mount();
    expect(dot("tanuki")).toBe("unknown");

    fetchMock.mockImplementation(async () => jsonResponse(body(UP, DOWN)));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ECOSYSTEM_POLL_MS);
    });
    expect(dot("tanuki")).toBe("up");

    fetchMock.mockImplementation(async () => jsonResponse(body(DOWN, UP)));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ECOSYSTEM_POLL_MS);
    });
    expect(dot("tanuki")).toBe("down");
    expect(dot("kame")).toBe("up");
  });

  it("only ever calls the same-origin /api/ecosystem-status and /api/ecosystem-links", async () => {
    fetchMock.mockImplementation(async () => jsonResponse(body(UP, UP)));
    await mount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ECOSYSTEM_POLL_MS * 2);
    });

    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(3);
    for (const [url] of fetchMock.mock.calls)
      expect(["/api/ecosystem-status", "/api/ecosystem-links"]).toContain(url);
  });

  it("stops polling after unmount", async () => {
    fetchMock.mockImplementation(async () => jsonResponse(body(DOWN, DOWN)));
    await mount();
    await act(async () => root.unmount());
    const calls = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(ECOSYSTEM_POLL_MS * 3);
    expect(fetchMock.mock.calls.length).toBe(calls);
    root = createRoot(container);
  });

  it("links the configured browser URLs from /api/ecosystem-links (e.g. Tailscale host:port) while dots follow the status", async () => {
    serve({
      status: () => Promise.resolve(jsonResponse(body(UP, DOWN))),
      links: () =>
        Promise.resolve(
          jsonResponse({
            tanuki: "http://hana-server.taile9bee4.ts.net:8790",
            kame: "http://hana-server.taile9bee4.ts.net:8791",
          }),
        ),
    });
    await mount();

    expect(link("tanuki").getAttribute("href")).toBe("http://hana-server.taile9bee4.ts.net:8790");
    expect(link("kame").getAttribute("href")).toBe("http://hana-server.taile9bee4.ts.net:8791");
    expect(dot("tanuki")).toBe("up");
    expect(dot("kame")).toBe("down");
  });

  it("keeps the hana-server links when the links endpoint fails or returns junk, and dots still work", async () => {
    serve({
      status: () => Promise.resolve(jsonResponse(body(UP, UP))),
      links: () => Promise.resolve(jsonResponse({ tanuki: "javascript:alert(1)", kame: 5 })),
    });
    await mount();

    expect(link("tanuki").getAttribute("href")).toBe("http://tanuki.hana-server");
    expect(link("kame").getAttribute("href")).toBe("http://kame.hana-server");
    expect(dot("tanuki")).toBe("up");
  });
});
