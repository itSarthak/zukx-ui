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
  api.load.mockResolvedValueOnce({ ...latest, title: "Latest", revision: 3 });
  await save.loadNewer();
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

it("keeps the latest debounce when an autosave was queued behind a slow save", async () => {
  vi.useFakeTimers();
  const api = transport();
  const first = Promise.withResolvers<SavedDraft>();
  api.save.mockReturnValueOnce(first.promise);
  const save = new DraftSaver(initial, api);
  save.edit(edited);
  await vi.advanceTimersByTimeAsync(450);
  save.edit({ ...edited, title: "Queued" });
  await vi.advanceTimersByTimeAsync(450);
  save.edit({ ...edited, title: "Most recent" });
  first.resolve({ ...edited, revision: 2 });
  await vi.advanceTimersByTimeAsync(449);
  expect(api.save).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(api.save).toHaveBeenLastCalledWith(
    2,
    "PATCH",
    expect.objectContaining({ metadata: { title: "Most recent" } }),
  );
  save.dispose();
});

it("retains local work if Load newer fails and fetches the current revision on retry", async () => {
  const api = transport();
  const backup = vi.fn();
  const save = new DraftSaver(initial, api, backup);
  save.edit(edited);
  await save.refresh();
  api.load.mockRejectedValueOnce(new Error("offline"));
  expect(await save.loadNewer()).toBe(false);
  expect(save.state.draft.title).toBe(edited.title);
  expect(backup).toHaveBeenLastCalledWith(
    expect.objectContaining({ draft: edited }),
  );
  api.load.mockResolvedValueOnce({
    ...latest,
    revision: 3,
    title: "Third revision",
  });
  expect(await save.loadNewer()).toBe(true);
  expect(save.state.draft.title).toBe("Third revision");
  expect(save.state.revision).toBe(3);
  expect(backup).toHaveBeenLastCalledWith(null);
  save.dispose();
});

it("retries failed saves with exponential backoff up to 4 total attempts and then stops", async () => {
  vi.useFakeTimers();
  const api = transport();
  api.save.mockRejectedValue(new TypeError("offline"));
  api.load.mockRejectedValue(new TypeError("offline"));
  const save = new DraftSaver(initial, api);

  save.edit(edited);
  await vi.advanceTimersByTimeAsync(450); // Attempt 1
  expect(api.save).toHaveBeenCalledTimes(1);
  expect(save.state.status).toBe("failed");
  expect(save.state.retryAttempt).toBe(1);
  expect(save.state.retryExhausted).toBe(false);

  await vi.advanceTimersByTimeAsync(1_000); // Attempt 2 (1s backoff)
  expect(api.save).toHaveBeenCalledTimes(2);
  expect(save.state.retryAttempt).toBe(2);
  expect(save.state.retryExhausted).toBe(false);

  await vi.advanceTimersByTimeAsync(2_000); // Attempt 3 (2s backoff)
  expect(api.save).toHaveBeenCalledTimes(3);
  expect(save.state.retryAttempt).toBe(3);
  expect(save.state.retryExhausted).toBe(false);

  await vi.advanceTimersByTimeAsync(4_000); // Attempt 4 (4s backoff)
  expect(api.save).toHaveBeenCalledTimes(4);
  expect(save.state.retryAttempt).toBe(4);
  expect(save.state.retryExhausted).toBe(true);

  // Must NOT keep retrying after 4 attempts
  await vi.advanceTimersByTimeAsync(30_000);
  expect(api.save).toHaveBeenCalledTimes(4);

  // Manual retry resets attempts and succeeds
  api.save.mockResolvedValueOnce({ ...edited, revision: 2 });
  expect(await save.flush()).toBe(true);
  expect(save.state.status).toBe("saved");
  expect(save.state.retryAttempt).toBe(0);
  expect(save.state.retryExhausted).toBe(false);
  save.dispose();
});
