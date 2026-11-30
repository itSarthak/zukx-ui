import { afterEach, expect, it, vi } from "vitest";
import {
  DraftSaver,
  type SavedDraft,
} from "@/features/canvas/persistence/draft-save";
import { postFixture } from "../fixtures/author-publishing";

afterEach(() => vi.useRealTimers());

const initial = { ...postFixture, blocks: [...postFixture.blocks] };
const edited = { ...initial, title: "My unsaved work" };
const latest = { ...initial, title: "Other tab", revision: 2 };

function transport() {
  return {
    load: vi.fn<() => Promise<SavedDraft>>().mockResolvedValue(latest),
    save: vi.fn().mockResolvedValue({ ...edited, revision: 2 }),
  };
}

it("waits 450 ms after the last edit and acknowledges only the submitted snapshot", async () => {
  vi.useFakeTimers();
  const api = transport();
  const save = new DraftSaver(initial, api);
  save.edit({ ...initial, title: "First edit" });
  await vi.advanceTimersByTimeAsync(200);
  save.edit(edited);
  await vi.advanceTimersByTimeAsync(449);
  expect(api.save).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(api.save).toHaveBeenCalledWith(
    1,
    "PATCH",
    expect.objectContaining({ metadata: { title: edited.title } }),
  );
  expect(save.state.status).toBe("saved");
  save.dispose();
});

it("reconciles a lost acknowledgment and only replaces newer content after consent", async () => {
  const api = transport();
  const save = new DraftSaver(initial, api);
  api.save.mockRejectedValueOnce(new TypeError("offline"));
  api.load.mockResolvedValueOnce({ ...edited, revision: 2 });
  save.edit(edited);
  expect(await save.flush()).toBe(true);
  expect(save.state.revision).toBe(2);
  api.save.mockRejectedValueOnce(412);
  api.load.mockResolvedValueOnce({ ...latest, revision: 3 });
  save.edit({ ...edited, title: "Keep mine" });
  expect(await save.flush()).toBe(false);
  expect(save.state.status).toBe("conflict");
  expect(save.state.draft.title).toBe("Keep mine");
  api.save.mockResolvedValueOnce({
    ...edited,
    title: "Keep mine",
    revision: 4,
  });
  expect(await save.keepLocal()).toBe(true);
  expect(api.save).toHaveBeenLastCalledWith(
    3,
    "PUT",
    expect.objectContaining({ title: "Keep mine" }),
  );
  save.dispose();
});

it("adopts newer work while clean and accepts the load-newer decision", async () => {
  const api = transport();
  const save = new DraftSaver(initial, api);
  await save.refresh();
  expect(save.state.draft.title).toBe("Other tab");
  save.edit(edited);
  api.load.mockResolvedValueOnce({ ...latest, title: "Latest", revision: 3 });
  await save.refresh();
  expect(save.state.status).toBe("conflict");
  expect(save.state.draft.title).toBe(edited.title);
  save.loadNewer();
  expect(save.state.draft.title).toBe("Latest");
  expect(api.save).not.toHaveBeenCalled();
  save.dispose();
});

it("keeps a failed edit for retry after a transient network interruption", async () => {
  const api = transport();
  api.save.mockRejectedValueOnce(new TypeError("offline"));
  api.load.mockRejectedValueOnce(new TypeError("offline"));
  const backup = vi.fn();
  const save = new DraftSaver(initial, api, backup);
  save.edit(edited);
  expect(await save.flush()).toBe(false);
  expect(save.state.status).toBe("failed");
  expect(backup).toHaveBeenLastCalledWith(
    expect.objectContaining({ draft: edited }),
  );
  expect(await save.flush()).toBe(true);
  expect(save.state.status).toBe("saved");
  expect(backup).toHaveBeenLastCalledWith(null);
  save.dispose();
});
