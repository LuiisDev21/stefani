import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { Playlist, Track } from "../../lib/types";
import { PlaylistPicker, updateMembership } from "./PlaylistPicker";

const mock = vi.hoisted(() => ({ write: vi.fn(), memberships: vi.fn(), refresh: vi.fn() }));
vi.mock("../../lib/api", () => ({
  api: { setTrackPlaylist: mock.write, trackPlaylistIDs: mock.memberships },
  errorMessage: (e: Error) => e.message,
}));
vi.mock("../../stores/appStore", () => ({
  useApp: (select: (s: unknown) => unknown) => select({refreshPlaylists: mock.refresh}),
}));

it("adds and removes multiple memberships without mutating the rollback snapshot", () => {
 const saved=new Set(["first"]);
 const changed=updateMembership(saved,"second",true);
 expect([...changed]).toEqual(["first", "second"]);
 expect([...updateMembership(changed,"first",false)]).toEqual(["second"]);
 expect([...saved]).toEqual(["first"]);
 expect([...updateMembership(changed,"second",true)]).toEqual(["first","second"]);
});

it("rolls back the pressed state after a failed optimistic write", async () => {
  mock.memberships.mockResolvedValue([]);
  let reject!: (e: Error) => void;
  mock.write.mockImplementation(() => new Promise<void>((_resolve, fail) => { reject = fail; }));
  render(<PlaylistPicker track={{ id:"song", title:"Song" } as Track}
    playlists={[{ id:"list", name:"Tarde", artwork:"", trackCount:0 } as Playlist]} onClose={() => undefined} />);
  const button = await screen.findByRole("button", { name: "Tarde" });
  expect(button).toHaveAttribute("aria-pressed","false");
  await userEvent.click(button);
  expect(button).toHaveAttribute("aria-pressed","true");
  reject(new Error("SQLite no disponible"));
  expect(await screen.findByText(/No se guardó el cambio/)).toBeInTheDocument();
  expect(button).toHaveAttribute("aria-pressed","false");
  expect(mock.refresh).not.toHaveBeenCalled();
});
