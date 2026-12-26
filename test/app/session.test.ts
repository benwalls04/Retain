import { beforeEach, describe, expect, it, vi } from "vitest";
import { noFilter } from "../../src/filters.ts";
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

describe("a filtered review", () => {
  const cs = { ...noFilter, tags: ["cs"] };
  const tagged = (id: string, strength = 0) =>
    makeCard(id, { tags: ["cs"], strength, lastReviewedAt: NOON - 3 * DAY });
  const left = () => session.getState().left;

  it("shows every match once, weakest first, counts down and ends", () => {
    session.setCards([tagged("strong", 3), older("other"), tagged("weak"), tagged("middle", 1)]);
    session.applyFilter(cs);
    const seen: unknown[] = [];
    while (current() !== null) {
      seen.push([current(), left()]);
      session.rate("forgot");
    }
    expect(seen).toEqual([["weak", 3], ["middle", 2], ["strong", 1]]);
    expect(session.getState()).toMatchObject({ left: 0, finished: true });
  });

  it("includes cards rated today, and all of them again when started again", () => {
    session.setCards([tagged("a"), tagged("b")]);
    rateAll();
    session.applyFilter(cs);
    expect(rateAll()).toEqual(["a", "b"]);
    session.applyFilter(cs);
    expect([rateAll(), send.mock.calls.length]).toEqual([["a", "b"], 1]);
  });

  it("follows changed cards without repeating a rated one", () => {
    session.setCards([tagged("a"), tagged("b", 1), tagged("c", 2)]);
    session.applyFilter(cs);
    session.rate("forgot");
    // b no longer matches but is on screen, c is gone, and d is new.
    session.setCards([{ ...tagged("a"), front: "edited" }, older("b"), tagged("d")]);
    expect([current(), left()]).toEqual(["b", 2]);
    expect(rateAll()).toEqual(["b", "d"]);
    session.setCards([tagged("a"), tagged("d"), tagged("e")]);
    expect([current(), left()]).toEqual(["e", 1]);
  });

  it("skips to the next card when the one on screen is gone", () => {
    session.setCards([tagged("a"), tagged("b", 1)]);
    session.applyFilter(cs);
    session.setCards([tagged("b", 1)]);
    expect([current(), left()]).toEqual(["b", 1]);
  });

  it("keeps its place when its tag is renamed, and ends when nothing is left to filter by", () => {
    session.setCards([older("other")]);
    const endless = current();
    session.setCards([older("other"), tagged("a"), tagged("b", 1), tagged("c", 2)]);
    session.applyFilter(cs);
    session.rate("got-it");
    const { run, turn } = session.getState();
    session.updateFilter((filter) => ({ ...filter, tags: ["code"] }));
    session.setCards(["b", "c", "a"].map((id) => ({ ...tagged(id, 1), tags: ["code"] })).concat(older("other")));
    expect(session.getState()).toMatchObject({ currentId: "b", left: 2, run, turn });
    session.updateFilter(() => noFilter);
    expect([current(), session.getState().left]).toEqual([endless, 0]);
  });

  it("can match nothing", () => {
    session.setCards([older("a")]);
    session.applyFilter(cs);
    expect(session.getState()).toMatchObject({ currentId: null, left: 0, finished: false });
  });

  it("goes on past 4 AM", () => {
    session.setCards([tagged("a"), tagged("b", 1)]);
    session.applyFilter(cs);
    session.rate("got-it");
    now += DAY;
    session.setCards([tagged("a"), tagged("b", 1)]);
    expect(rateAll()).toEqual(["b"]);
  });

  it("returns to the endless review's card for a new turn, and keeps alternating", () => {
    session.setCards([older("o1"), tagged("o2"), makeCard("n1"), makeCard("n2")]);
    expect(current()).toBe("n1");
    const { turn } = session.getState();
    session.applyFilter(cs);
    session.applyFilter({ ...noFilter, priorities: ["low"] });
    session.applyFilter(noFilter);
    expect(current()).toBe("n1");
    expect(session.getState().turn).toBeGreaterThan(turn);
    expect(rateAll()).toEqual(["n1", "o1", "n2", "o2"]);
  });

  it("returns to the next card when that one was rated, leaving out the others rated", () => {
    session.setCards([tagged("a"), tagged("b"), older("c")]);
    session.applyFilter(cs);
    rateAll();
    session.applyFilter(noFilter);
    expect(rateAll()).toEqual(["c"]);
  });

  it("keeps Go again, without showing the last card twice in a row", () => {
    session.setCards([tagged("a"), older("b")]);
    rateAll();
    session.goAgain();
    expect(current()).toBe("a");
    session.applyFilter(cs);
    session.rate("got-it");
    session.applyFilter(noFilter);
    expect(current()).toBe("b");
  });

  it("counts toward the goal and celebrates it", () => {
    session.setProgress({ day: "2026-12-23", goal: 2, reviewCount: 0, earlierStreak: 0 });
    session.setCards([tagged("a"), tagged("b")]);
    session.applyFilter(cs);
    rateAll();
    expect(session.getState()).toMatchObject({ celebration: 1, progress: { reviewCount: 2 } });
  });
});

describe("the missed cards", () => {
  const cs = { ...noFilter, tags: ["cs"] };
  const missedAgo = (id: string, days: number, tags: string[] = []) =>
    makeCard(id, { lastReviewedAt: NOON - days * DAY, tags });
  const known = (id: string, tags: string[] = []) =>
    makeCard(id, { lastReviewedAt: NOON - 3 * DAY, strength: 2, tags });
  const missed = () => session.getState().missed;

  it("go round until each is right, with a forgotten one at the back", () => {
    session.setCards([missedAgo("b", 2), known("k"), missedAgo("a", 5), makeCard("n")]);
    expect(missed()).toBe(2);
    session.showList("missed");
    const seen: unknown[] = [];
    for (const rating of ["forgot", "got-it", "forgot", "got-it"] as const) {
      seen.push([current(), missed()]);
      session.rate(rating);
    }
    expect(seen).toEqual([["a", 2], ["b", 2], ["a", 1], ["a", 1]]);
    expect([current(), missed()]).toEqual([null, 0]);
  });

  it("show the only one again for a new turn", () => {
    session.setCards([missedAgo("a", 1)]);
    session.showList("missed");
    const { turn } = session.getState();
    session.rate("forgot");
    expect(session.getState()).toMatchObject({ currentId: "a", turn: turn + 1 });
  });

  it("gain and lose cards rated in All, which still don't come back there", () => {
    session.setCards([known("a"), missedAgo("b", 1)]);
    session.rate("forgot");
    expect([current(), missed()]).toEqual(["b", 2]);
    session.rate("got-it");
    expect([current(), missed()]).toEqual([null, 1]);
    session.showList("missed");
    expect(current()).toBe("a");
  });

  it("keep the card on screen through a refresh, unless it was got right or is gone", () => {
    session.setCards([missedAgo("a", 3), missedAgo("b", 2), missedAgo("c", 1)]);
    session.showList("missed");
    session.setCards([missedAgo("older", 9), missedAgo("a", 3), missedAgo("b", 2)]);
    expect([current(), missed()]).toEqual(["a", 3]);
    session.setCards([known("a"), missedAgo("b", 2), missedAgo("c", 1)]);
    expect([current(), missed()]).toEqual(["b", 2]);
    session.setCards([known("a"), { ...missedAgo("b", 2), state: "archived" }, missedAgo("c", 1)]);
    expect([current(), missed()]).toEqual(["c", 1]);
  });

  it("return to All's card, and keep alternating", () => {
    session.setCards([known("o1"), makeCard("n1"), makeCard("n2"), missedAgo("m", 1)]);
    expect(current()).toBe("n1");
    session.showList("missed");
    session.rate("got-it");
    session.showList("all");
    expect(rateAll()).toEqual(["n1", "o1", "n2"]);
  });

  it("move All on when its card was rated or is gone", () => {
    const cards = [missedAgo("a", 1), known("b"), known("c")];
    session.setCards(cards);
    expect(current()).toBe("a");
    session.showList("missed");
    session.rate("forgot");
    session.showList("all");
    expect(current()).toBe("b");
    session.showList("missed");
    session.setCards(cards.filter(({ id }) => id !== "b"));
    session.showList("all");
    expect(rateAll()).toEqual(["c"]);
  });

  it("don't come up twice in a row in All after Go again", () => {
    session.setCards([known("a"), missedAgo("b", 1)]);
    rateAll();
    session.goAgain();
    session.rate("forgot");
    session.rate("forgot");
    session.showList("missed");
    // Both were just forgotten, a first. All was waiting with a.
    session.rate("forgot");
    session.showList("all");
    expect(current()).toBe("b");
  });

  it("count as done in a filtered review, which goes on where it was", () => {
    session.setCards([
      missedAgo("a", 3, ["cs"]),
      missedAgo("b", 2, ["cs"]),
      known("c", ["cs"]),
      missedAgo("other", 9),
    ]);
    session.applyFilter(cs);
    expect([current(), missed()]).toEqual(["a", 3]);
    session.showList("missed");
    session.rate("got-it");
    session.showList("all");
    expect([current(), session.getState().left]).toEqual(["a", 3]);
    session.showList("missed");
    session.rate("forgot");
    session.rate("forgot");
    session.showList("all");
    expect([current(), session.getState().left]).toEqual(["c", 1]);
    session.applyFilter(noFilter);
    expect(rateAll()).toEqual(["c"]);
  });

  it("don't count toward a filtered review they don't match", () => {
    session.setCards([missedAgo("a", 1)]);
    session.applyFilter(cs);
    session.showList("missed");
    session.rate("got-it");
    session.showList("all");
    expect(session.getState()).toMatchObject({ currentId: null, finished: false });
  });

  it("stay on screen when All's filter goes away with its tag", () => {
    session.setCards([known("endless"), missedAgo("a", 3, ["cs"]), missedAgo("b", 2)]);
    session.applyFilter(cs);
    session.showList("missed");
    const { turn } = session.getState();
    session.updateFilter(() => noFilter);
    expect(session.getState()).toMatchObject({ currentId: "a", turn, filter: noFilter });
    session.showList("all");
    expect(current()).toBe("endless");
  });

  it("count toward the goal and celebrate it", () => {
    session.setProgress({ day: "2026-12-23", goal: 2, reviewCount: 0, earlierStreak: 0 });
    session.setCards([missedAgo("a", 1)]);
    session.showList("missed");
    session.rate("forgot");
    session.rate("got-it");
    expect(session.getState()).toMatchObject({ celebration: 1, progress: { reviewCount: 2 } });
  });
});
