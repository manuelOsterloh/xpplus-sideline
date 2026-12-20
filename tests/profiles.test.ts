import assert from "node:assert/strict";
import test from "node:test";
import {
  createInvite,
  emptyProfileDirectory,
  invitedRosterPlayer,
  profileLink,
  readProfileHash,
  readProfileReply,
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

test("pasting a response into an installed app requires an open invite for this team", () => {
  const away = createInvite("away");
  const home = createInvite("home");
  const directory = { teams: {}, invites: [away, home] };
  const base = "https://midfield.example/sideline/#roster";
  const reply = { kind: "player" as const, id: home.id, player };
  const link = profileLink(base, reply);
  assert.deepEqual(readProfileReply(" \n" + link + " ", base, directory, "home"), reply);
  assert.throws(() => readProfileReply(link, base, directory, "away"), /anderen Team/);
  assert.throws(() => readProfileReply(link, base, emptyProfileDirectory(), "home"), /nicht offen/);
  const issue = profileLink(base, { kind: "invite", id: away.id, teamName: "Visitor" });
  for (const bad of [issue, "#roster", "", link + "&number=0", link + "&midfield-invite=" + away.id,
    link.replace("/sideline/", "/wrong/"), link.replace("midfield.example", "other.example")])
    assert.throws(() => readProfileReply(bad, base, directory, "home"), /vollständigen Profillink/);
});
test("profile links reject ambiguous IDs and duplicated form fields", () => {
  const home = createInvite("home");
  const hash = new URL(profileLink("https://midfield.example/", { kind: "player", id: home.id, player })).hash;
  for (const suffix of ["&name=Doe", "&bio=", "&midfield-player=" + home.id, "&midfield-invite=" + home.id + "&team=DUS"])
    assert.throws(() => readProfileHash(hash + suffix), /ungültig/);
});
