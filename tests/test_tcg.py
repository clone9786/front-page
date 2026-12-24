"""Pokémon cards (tcg.py): which sets count, which cards are the chase cards, and how prices are read."""
import pathlib
import shutil
import subprocess
import sys
import unittest

HERE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import tcg  # noqa: E402

B = tcg.BASE


def card(cid, name, usd=None, eur=None, avg7=None, avg30=None, pid=7):
    p = {}
    if usd is not None:
        p["tcgplayer"] = {"unit": "USD", "normal": {"marketPrice": usd / 10, "productId": 1},
                          "holofoil": {"marketPrice": usd, "productId": pid}}
    if eur is not None:
        p["cardmarket"] = {"trend": eur, "avg7": avg7, "avg30": avg30}
    return {"id": cid, "name": name, "localId": cid.split("-")[1], "rarity": "Special illustration rare",
            "image": "https://assets.tcgdex.net/en/me/me06/" + cid.split("-")[1], "pricing": p}


def fake_api():
    sets = [{"id": "sv10", "name": "Old"}, {"id": "B2a", "name": "Pocket set"}, {"id": "mep", "name": "Promos"},
            {"id": "me05", "name": "Pitch Black", "logo": "L5"}, {"id": "me06", "name": "Delta Reign", "logo": "L6"}]
    det = {
        "sv10": {"releaseDate": "2025-01-01", "cardCount": {"official": 2, "total": 2}, "cards": []},
        "me05": {"releaseDate": "2026-07-17", "serie": {"name": "Mega Evolution"}, "cardCount": {"official": 2, "total": 3},
                 "cards": [{"id": "me05-001", "localId": "001"}, {"id": "me05-002", "localId": "002"}, {"id": "me05-003", "localId": "003"}]},
        "me06": {"releaseDate": "2026-11-06", "serie": {"name": "Mega Evolution"}, "cardCount": {"official": 2, "total": 4},
                 "cards": [{"id": "me06-001", "localId": "001"}, {"id": "me06-002", "localId": "002"},
                           {"id": "me06-003", "localId": "003"}, {"id": "me06-004", "localId": "004"}]},
    }
    cards = {"me05-003": card("me05-003", "Gengar ex", 40), "me06-003": card("me06-003", "Raikou ex", 12, 10, 11, 10),
             "me06-004": card("me06-004", "Mega Rayquaza ex", 28.46, 22.45, 20.8, 20.7, pid=728060),
             "me06-001": card("me06-001", "Heracross", 0.1)}
    calls = []

    def get(url):
        calls.append(url)
        if url == B + "/sets":
            return sets
        if url.startswith(B + "/sets/"):
            return dict(det[url.rsplit("/", 1)[1]])
        return cards[url.rsplit("/", 1)[1]]
    return get, calls


class TestTcg(unittest.TestCase):
    def test_main_sets_only(self):
        self.assertTrue(tcg.main_set("me06"))
        self.assertTrue(tcg.main_set("me02.5"))
        self.assertFalse(tcg.main_set("B2a"))   # TCG Pocket
        self.assertFalse(tcg.main_set("A1"))
        self.assertFalse(tcg.main_set("mep"))   # promos
        self.assertFalse(tcg.main_set("svp"))

    def test_chase_cards_are_past_the_official_count(self):
        d = {"cardCount": {"official": 2}, "cards": [{"id": f"x-{i:03}", "localId": f"{i:03}"} for i in range(1, 6)]}
        self.assertEqual(tcg.chase_ids(d), ["x-003", "x-004", "x-005"])
        small = {"cardCount": {"official": 3}, "cards": [{"id": f"y-{i}", "localId": str(i)} for i in range(1, 4)]}
        self.assertEqual(tcg.chase_ids(small), ["y-1", "y-2", "y-3"])  # no secret rares: price the whole set

    def test_price_reading(self):
        usd, eur, chg, pid = tcg.card_price(card("me06-004", "R", 28.46, 22.45, 22.0, 20.0, pid=9))
        self.assertEqual((usd, eur, pid), (28.46, 22.45, 9))  # the highest variant, with its product id
        self.assertAlmostEqual(chg, 0.1)
        self.assertIsNone(tcg.slim_card({"id": "z-1", "pricing": {}}))  # unpriced cards are left out

    def test_fetch_newest_sets_with_ranked_chase(self):
        get, calls = fake_api()
        out = tcg.fetch(get, None, now=1_800_000_000)
        self.assertEqual([s["id"] for s in out["sets"]], ["me06", "me05", "sv10"])
        self.assertFalse([c for c in calls if "B2a" in c or "/mep" in c])
        top = out["sets"][0]
        self.assertEqual([c["n"] for c in top["chase"]], ["Mega Rayquaza ex", "Raikou ex"])
        self.assertEqual(top["chase"][0]["tp"], 728060)
        self.assertEqual(top["logo"], "L6")
        self.assertEqual(top["serie"], "Mega Evolution")

    def test_cache_and_failure(self):
        old = {"at": 1_800_000_000, "sets": [{"id": "me06"}]}
        get, calls = fake_api()
        self.assertIs(tcg.fetch(get, old, now=old["at"] + 3600), old)  # fresh enough: no requests
        self.assertEqual(calls, [])

        def down(url):
            raise OSError("down")
        self.assertIs(tcg.fetch(down, old, now=old["at"] + 86400), old)  # TCGdex down: keep the last copy
        self.assertIsNone(tcg.fetch(down, None))

    def test_page_parts(self):
        node = shutil.which("node")
        if node:
            r = subprocess.run([node, "--check", str(HERE / "tcg.js")], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        self.assertIn('loadJS("tcg.js"', html)
        self.assertIn('copy(os.path.join(fp.HERE, "tcg.js")', (HERE / "build.py").read_text(encoding="utf-8"))
        # The binder and wishlist ride in fpState, so the Sync link must merge them card by card.
        self.assertIn('for (const sec of ["binder", "wish", "ckept", "calls"])', (HERE / "static.js").read_text(encoding="utf-8"))
        js = (HERE / "tcg.js").read_text(encoding="utf-8")
        self.assertNotIn("tcgdex.net/v2/en/cards?", js.replace('API + "/cards?', ""))  # searches go through the API constant
        for k in ("fpState", "data-add", "data-wish", "data-tog", "exportFile", "importFile"):
            self.assertIn(k, js)


if __name__ == "__main__":
    unittest.main()
