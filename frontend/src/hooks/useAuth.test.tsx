import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { AuthProvider, useAuth } from "@/hooks/useAuth";

vi.mock("@/lib/liveStore", () => ({ liveStore: { connect: vi.fn(), disconnect: vi.fn() } }));

function SessionControls() {
  const { me, meta, logout, enterDemo } = useAuth();
  return (
    <>
      <p>{me ? me.user.username : "Signed out"}</p>
      <p>{meta?.public_demo_mode ? "Public demo" : "Private installation"}</p>
      {me ? <button onClick={() => void logout()}>Sign out</button> : <button onClick={() => void enterDemo()}>Explore public demo</button>}
    </>
  );
}

afterEach(() => vi.unstubAllGlobals());

it("signs out without losing demo metadata and clears the previous session's data", async () => {
  const guest = { user: { id: 1, username: "demo-visitor", role: "viewer" }, csrf_token: "guest-csrf", demo_mode: true };
  const meta = { name: "Netrix", version: "0.1.0", demo_mode: true, public_demo_mode: true, setup_required: false };
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const path = new URL(String(input), "http://localhost").pathname;
    if (path === "/api/v1/auth/logout") return new Response(null, { status: 204 });
    const body = path === "/api/v1/meta" ? meta : guest;
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  }));

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["overview"], { kpis: [] });
  render(<QueryClientProvider client={client}><AuthProvider><SessionControls /></AuthProvider></QueryClientProvider>);
  await screen.findByText("demo-visitor");
  await screen.findByText("Public demo");

  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(screen.getByText("Signed out")).toBeInTheDocument());
  expect(screen.getByText("Public demo")).toBeInTheDocument();
  expect(client.getQueryData(["overview"])).toBeUndefined();

  fireEvent.click(screen.getByRole("button", { name: "Explore public demo" }));
  await screen.findByText("demo-visitor");
});
