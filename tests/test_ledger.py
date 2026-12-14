"""Diamond Ledger: trimming its public files, and matching headlines to games."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import ledger  # noqa: E402

NOW = 1_800_000_000


def game(pk, home, away, hours, p=0.6, done=False):
    from datetime import datetime, timezone
    t = datetime.fromtimestamp(NOW + hours * 3600, timezone.utc).isoformat()
    return {"game_pk": pk, "start_time": t, "completed": done, "home": home, "away": away,
            "prediction": {"home_probability": p, "home_runs": 24.04, "away_runs": 20.01}}


def story(title, board):
    return {"key": title, "title": title, "boards": [board]}


class LedgerTest(unittest.TestCase):
    def test_compact_keeps_upcoming_games_only(self):
        data = {"games": [game(1, "Pittsburgh Steelers", "Baltimore Ravens", 20),
                          game(2, "Dallas Cowboys", "New York Giants", -30, done=True),
                          game(3, "Denver Broncos", "Las Vegas Raiders", 24 * 9),
                          {"game_pk": 4, "start_time": None, "home": "A", "away": "B"}]}
        out = ledger.compact("nfl", data, "https://x.test/dl/", now=NOW)
        self.assertEqual([g["id"] for g in out], ["nfl:1"])
        g = out[0]
        self.assertEqual((g["hp"], g["hs"], g["as"]), (0.6, 24.0, 20.0))
        self.assertEqual(g["url"], "nfl.html?view=prices&game=1&market=moneyline&period=upcoming")

    def test_college_hoops_short_names_map_to_bs_teams(self):
        data = {"games": [game(401, "Penn St", "Pittsburgh", 10), game(402, "Kentucky", "Louisville", 12)]}
        cfg = {"ledger": {"base": "https://x.test/dl", "sports": ["cbb"],
                          "short_names": {"cbb": {"Penn St": "Penn State Nittany Lions", "Pittsburgh": "Pittsburgh Panthers"}}}}
        games, errs = ledger.fetch(cfg, lambda url: data, now=NOW)
        self.assertEqual(errs, [])
        self.assertEqual((games[0]["h"], games[0]["a"], games[0]["url"]), ("Penn State Nittany Lions", "Pittsburgh Panthers", "cbb.html"))
        hits = ledger.match([story("Pitt falls at Penn State in overtime", "College Basketball"),
                             story("Kentucky hosts Louisville in rivalry game", "College Basketball")],
                            games, {"College Basketball": ["cbb"]})
        self.assertEqual(hits, {"Pitt falls at Penn State in overtime": "cbb:401",
                                "Kentucky hosts Louisville in rivalry game": "cbb:402"})

    def test_fetch_survives_a_failing_sport(self):
        def get(url):
            if "nhl" in url:
                raise OSError("down")
            return {"games": [game(9, "Pittsburgh Steelers", "Cleveland Browns", 5)]} if "nfl" in url else {"games": []}
        games, errs = ledger.fetch({"ledger": {"base": "https://x.test/dl"}}, get, now=NOW)
        self.assertEqual([g["id"] for g in games], ["nfl:9"])
        self.assertEqual(len(errs), 1)
        self.assertEqual(ledger.fetch({"ledger": {"enabled": False, "base": "x"}}, get), ([], []))

    def test_match_needs_both_teams_and_the_right_sport(self):
        games = ledger.compact("nfl", {"games": [game(1, "Pittsburgh Steelers", "Baltimore Ravens", 20),
                                                  game(2, "Carolina Panthers", "Miami Dolphins", 20)]}, "", now=NOW)
        games += ledger.compact("cfb", {"games": [game(5, "Penn State Nittany Lions", "Pittsburgh Panthers", 30)]}, "", now=NOW)
        games += ledger.compact("nhl", {"games": [game(7, "Pittsburgh Penguins", "Florida Panthers", 10)]}, "", now=NOW)
        boards = {"Steelers": ["nfl"], "Penn State": ["cfb"], "Penguins": ["nhl"], "Betting & Odds": ["nfl", "cfb", "nhl"]}
        got = ledger.match([
            story("Steelers vs. Ravens: five things to watch", "Steelers"),
            story("Steelers sign a kicker", "Steelers"),
            story("Penn State and Pitt renew the Keystone Classic", "Penn State"),
            story("Penguins host Panthers in a Stanley Cup rematch", "Penguins"),
            story("Panthers beat the Dolphins", "Penguins"),            # right words, wrong board for the NFL game
            story("Ravens-Steelers line moves; Panthers-Dolphins total drops", "Betting & Odds"),  # round-up: skip
            story("Steelers vs. Ravens", "Pittsburgh"),                 # board with no sport
            story("Parlays: Steelers vs Ravens, Dolphins vs Penguins", "Betting & Odds"),  # a third team named
        ], games, boards)
        self.assertEqual(got, {"Steelers vs. Ravens: five things to watch": "nfl:1",
                               "Penn State and Pitt renew the Keystone Classic": "cfb:5",
                               "Penguins host Panthers in a Stanley Cup rematch": "nhl:7"})

    def test_aliases_skip_ambiguous_words(self):
        self.assertIn("ravens", ledger.aliases("Baltimore Ravens", "nfl"))
        self.assertIn("heat", ledger.aliases("Miami Heat", "nba"))
        self.assertNotIn("miami", ledger.aliases("Miami Hurricanes", "cfb"))
        self.assertNotIn("ohio", ledger.aliases("Ohio State Buckeyes", "cfb"))
        self.assertIn("penn state", ledger.aliases("Penn State Nittany Lions", "cfb"))


if __name__ == "__main__":
    unittest.main()
