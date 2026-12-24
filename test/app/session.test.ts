import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewSession, type SendReview } from "../../src/review/session.ts";
import { DAY, makeCard, NOON } from "./helpers.ts";

const older = (id: string) => makeCard(id, { lastReviewedAt: NOON - 3 * DAY });

let now: number;
let send: ReturnType<typeof vi.fn<SendReview>>;
let session: ReviewSession;

beforeEach(() => {
  now = NOON;
  send = vi.fn<SendReview>().mockResolvedValue();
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
    send.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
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
