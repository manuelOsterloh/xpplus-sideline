import assert from "node:assert/strict";
import test from "node:test";
import {
  createInvite,
  emptyProfileDirectory,
  invitedRosterPlayer,
  profileLink,
  readProfileHash,
  validPlayerProfile,
  validProfileDirectory,
} from "../shared/profiles";

const player = {
  number: "8",
  name: "René K. & Jr.",
  position: "WR",
  bio: "Slot receiver · #8",
};
test("the invite and response keep Unicode intact and omit unrelated URL or roster data", () => {
  const invite = createInvite("away");
  const base = "https://midfield.example/app/?previous=query#roster";
  const issue = new URL(
    profileLink(base, {
      kind: "invite",
      id: invite.id,
      teamName: "Köln & Bonn",
    }),
  );
  assert.equal(issue.search, "");
  assert.deepEqual(readProfileHash(issue.hash), {
    kind: "invite",
    id: invite.id,
    teamName: "Köln & Bonn",
  });
  const reply = new URL(
    profileLink(issue.href, { kind: "player", id: invite.id, player }),
  );
  assert.equal(reply.pathname, "/app/");
  assert.deepEqual(readProfileHash(reply.hash), {
    kind: "player",
    id: invite.id,
    player,
  });
  assert.equal(readProfileHash("#roster"), null);
});
test("only a matching pending invitation identifies the target team, with duplicate jersey protection", () => {
  const directory = emptyProfileDirectory();
  const invite = createInvite("away");
  directory.invites.push(invite);
  assert.ok(validProfileDirectory(directory));
  assert.deepEqual(
    invitedRosterPlayer(
      directory,
      [{ team: "home", number: "8" }],
      invite.id,
      player,
    ),
    { ...player, team: "away" },
  );
  assert.throws(
    () =>
      invitedRosterPlayer(
        directory,
        [{ team: "away", number: "08" }],
        invite.id,
        player,
      ),
    /Trikotnummer/,
  );
  assert.throws(
    () => invitedRosterPlayer(emptyProfileDirectory(), [], invite.id, player),
    /nicht offen/,
  );
  assert.equal(
    validProfileDirectory({ ...directory, invites: [invite, invite] }),
    false,
  );
});
test("malformed external profile links and invalid field lengths are rejected", () => {
  const id = createInvite("home").id;
  for (const bad of [
    { name: " " },
    { number: "-1" },
    { position: "<QB>" },
    { bio: "a".repeat(241) },
  ]) {
    const input = { ...player, ...bad };
    assert.equal(validPlayerProfile(input), false);
    assert.throws(() =>
      readProfileHash(
        new URL(
          profileLink("https://midfield.example/", {
            kind: "player",
            id,
            player: input,
          }),
        ).hash,
      ),
    );
  }
  assert.throws(() =>
    readProfileHash("#midfield-invite=nonsense&team=My+team"),
  );
});
