import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewSession, type SendReview } from "../../src/review/session.ts";
import { DAY, makeCard, NOON } from "./helpers.ts";

const older = (id: string) => makeCard(id, { lastReviewedAt: NOON - 3 * DAY });

let now: number;
let send: ReturnType<typeof vi.fn<SendReview>>;
let session: ReviewSession;

beforeEach(() => {
  now = NOON;
  send = vi.fn<SendReview>().mockResolvedValue(undefined);
  session = new ReviewSession(send, () => now++, () => 0);
});

const current = () => session.getState().currentId;

/** Rates every card until none are left, and returns them in order. */
const rateAll = () => {
  const seen: string[] = [];
  for (let id = current(); id !== null && seen.length < 20; id = current()) {
    seen.push(id);
    session.rate("got-it");
  }
  return seen;
};

describe("the stream", () => {
  it("starts with a new card, alternates, and shows each card once", () => {
    session.setCards([older("o1"), older("o2"), older("o3"), makeCard("n1"), makeCard("n2")]);
    expect(rateAll()).toEqual(["n1", "o1", "n2", "o2", "o3"]);
  });

  it("offers repeats after Go again until 4 AM", () => {
    session.setCards([older("a"), older("b")]);
    rateAll();
    session.goAgain();
    expect(current()).toBe("a");
    session.rate("got-it");
    expect(current()).toBe("b");

    now = new Date(2026, 11, 24, 4).getTime();
    session.rate("got-it");
    expect(rateAll()).toEqual(["a"]);
  });

  it("starts the new day normally when Go again is pressed on yesterday's screen", () => {
    session.setCards([older("a"), older("b")]);
    rateAll();
    now += DAY;
    session.goAgain();
    expect(rateAll()).toEqual(["a", "b"]);
  });

  it("brings cards back by itself on a new day", () => {
    const cards = [older("a")];
    session.setCards(cards);
    rateAll();
    session.setCards(cards);
    expect(current()).toBeNull();
    now += DAY;
    session.setCards(cards);
    expect(current()).toBe("a");
  });
});

describe("refreshed cards", () => {
  it("keep the current card, unless it is gone", () => {
    session.setCards([older("a"), older("b")]);
    session.setCards([makeCard("new"), older("b"), older("a")]);
    expect(session.getState()).toMatchObject({ currentId: "a", turn: 1 });
    session.setCards([older("b")]);
    expect(session.getState()).toMatchObject({ currentId: "b", turn: 2 });
  });

  it("don't bring back a rated card when they are older than its rating", () => {
    const cards = [older("a")];
    session.setCards(cards);
    session.rate("got-it");
    session.setCards(cards);
    expect(current()).toBeNull();
  });
});

describe("saving", () => {
  const sent = () => send.mock.calls.map(([id]) => id);

  it("sends the rating with its time and local day", () => {
    session.setCards([older("a")]);
    now = new Date(2026, 11, 24, 2).getTime();
    const reviewedAt = now;
    session.rate("forgot");
    expect(send).toHaveBeenCalledWith("a", { rating: "forgot", reviewedAt, day: "2026-12-23" });
  });

  it("sends one at a time, in order", async () => {
    let finish = () => {};
    send.mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve(undefined))),
    );
    session.setCards([older("a"), older("b")]);
    rateAll();
    expect(sent()).toEqual(["a"]);
    finish();
    await vi.waitFor(() => expect(sent()).toEqual(["a", "b"]));
  });

  it("keeps failed ratings and sends the same ones on another try", async () => {
    send.mockRejectedValueOnce(new Error("offline"));
    session.setCards([older("a"), older("b"), older("c")]);
    session.rate("got-it");
    await vi.waitFor(() => expect(session.getState().saveFailed).toBe(true));
    expect(current()).toBe("b");

    session.rate("got-it");
    expect(session.getState().saveFailed).toBe(false);
    await vi.waitFor(() => expect(sent()).toEqual(["a", "a", "b"]));
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
    await session.sendWaiting();
    expect(send).toHaveBeenCalledTimes(3);
  });
});

describe("the daily goal", () => {
  const day = "2026-12-23";
  const start = (reviewCount: number, goal = 3) =>
    session.setProgress({ day, goal, reviewCount, earlierStreak: 6 });
  const count = () => session.getState().progress?.reviewCount;
  const celebration = () => session.getState().celebration;

  beforeEach(() => {
    session.setCards(["a", "b", "c", "d"].map(older));
  });

  it("counts ratings before they are saved, and each only once after", async () => {
    let reviewCount = 0;
    let finish = () => {};
    send.mockImplementation(
      () => new Promise((resolve) => (finish = () => resolve(++reviewCount))),
    );
    start(0);
    session.rate("got-it");
    session.rate("forgot");
    expect(count()).toBe(2);
    finish();
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(count()).toBe(2);
    // Loaded after the second was stored, but before its answer arrived.
    start(2);
    expect(count()).toBe(2);
    finish();
    await vi.waitFor(() => expect(reviewCount).toBe(2));
    expect(count()).toBe(2);
    start(5);
    expect(count()).toBe(5);
  });

  it("keeps counting ratings that failed to save", async () => {
    send.mockRejectedValue(new Error("offline"));
    start(0);
    session.rate("got-it");
    await vi.waitFor(() => expect(session.getState().saveFailed).toBe(true));
    session.rate("got-it");
    expect(count()).toBe(2);
  });

  it("celebrates only the rating that reaches the goal, then goes on", () => {
    start(1);
    session.rate("got-it");
    expect(celebration()).toBeNull();
    session.rate("forgot");
    expect(celebration()).toBe(7);
    const next = current();
    session.endCelebration();
    expect([celebration(), current()]).toEqual([null, next]);
    session.rate("got-it");
    expect([celebration(), count()]).toEqual([null, 4]);
  });

  it("celebrates a raised goal again, but not a lowered one", () => {
    start(2);
    session.rate("got-it");
    session.endCelebration();
    start(2, 5);
    expect(count()).toBe(3);
    session.rate("got-it");
    expect(celebration()).toBeNull();
    session.rate("got-it");
    expect(celebration()).toBe(7);
    session.endCelebration();

    start(2, 1);
    expect(celebration()).toBeNull();
  });

  it("celebrates when the last card of the day reaches the goal", () => {
    start(0, 4);
    rateAll();
    expect([celebration(), current()]).toEqual([7, null]);
  });

  it("waits for ratings made before progress loaded, then counts and celebrates them", async () => {
    let finish = () => {};
    send.mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve(3))),
    );
    session.rate("got-it");
    // The load may or may not include the rating, so it can't be used yet.
    start(3);
    expect([count(), celebration()]).toEqual([undefined, null]);
    finish();
    await vi.waitFor(() => {
      start(3);
      expect([count(), celebration()]).toEqual([3, 7]);
    });
    session.endCelebration();
    start(3);
    expect(celebration()).toBeNull();
  });

  it("doesn't celebrate a goal that was met before the app opened", () => {
    start(5);
    expect(celebration()).toBeNull();
    session.rate("got-it");
    expect(celebration()).toBeNull();
  });

  it("leaves yesterday's progress alone after 4 AM", () => {
    start(2);
    now = new Date(2026, 11, 24, 4).getTime();
    session.rate("got-it");
    expect([celebration(), count()]).toEqual([null, 2]);
  });
});
