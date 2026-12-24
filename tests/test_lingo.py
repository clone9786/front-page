import json
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "lessons.json").read_text(encoding="utf-8"))

JS = """
global.window = global; global.document = {head: {insertAdjacentHTML() {}}, addEventListener() {}, querySelector: () => null}; global.localStorage = {}; global.VERSION = "1";
require(process.argv[1]); const T = window.lingo._t, C = require(process.argv[2]); T.use(C);
const w = (l, en) => { for (let u = 0; u < 10; u++) for (let i = 0; i < 10; i++) { const x = T.word(C.langs.find(y => y.id === l), u, i); if (x.en === en) return x; } };
"""


def node(expr):
    r = subprocess.run(["node", "-e", JS + f"console.log(JSON.stringify({expr}))", str(ROOT / "lingo.js"), str(ROOT / "lessons.json")], capture_output=True, text=True)
    if r.returncode:
        raise AssertionError(r.stderr)
    return json.loads(r.stdout)


class Lessons(unittest.TestCase):
    def test_every_language_is_complete(self):
        n = len(DATA["langs"])
        self.assertEqual([x["n"] for x in DATA["langs"]], ["Italian", "Spanish", "Slovenian", "German", "Japanese", "French"])
        self.assertEqual(len(DATA["units"]), 10)
        for x in DATA["langs"]:
            self.assertEqual((len(x["stops"]), len(x["tips"])), (10, 10), x["n"])
        for u in DATA["units"]:
            self.assertEqual((len(u["w"]), len(u["s"])), (10, 3), u["t"])
            for row in u["w"] + u["s"]:
                self.assertEqual(len(row), n + 1, row)
                self.assertTrue(all(c.strip() for c in row), row)

    def test_words_are_not_repeated_within_a_language(self):
        for k, x in enumerate(DATA["langs"], 1):
            words = [w[k].split(" / ")[0] for u in DATA["units"] for w in u["w"]]
            self.assertEqual(len(set(words)), 100, x["n"])

    def test_japanese_always_shows_how_it_sounds(self):
        for u in DATA["units"]:
            for w in u["w"]:
                self.assertEqual(w[5].count("~"), 1, w)
            for s in u["s"]:
                w, r = s[5].split("~")
                self.assertEqual(len(w.split(" / ")[0].split()), len(r.split(" / ")[0].split()), s)


class Game(unittest.TestCase):
    def test_typing_forgives_accents_and_articles_but_not_a_wrong_article(self):
        self.assertEqual(node("""[T.typed("il caffe", w("it", "the coffee")), T.typed("Caffè", w("it", "the coffee")), T.typed("la caffè", w("it", "the coffee")), T.typed("ENTSCHULDIGUNG", w("de", "excuse me")),
          T.typed("strasse", w("de", "the street")), T.typed("das Straße", w("de", "the street")), T.typed("l'ecole", w("fr", "the friend")), T.typed("ami", w("fr", "the friend")), T.typed("", w("fr", "the friend"))]"""),
                         [True, True, False, True, True, False, False, True, False])

    def test_japanese_can_be_typed_by_sound(self):
        self.assertEqual(node("""[T.typed("arigato", w("ja", "thank you")), T.typed("arigatou", w("ja", "thank you")), T.typed("ありがとう", w("ja", "thank you")), T.typed("kuukou", w("ja", "the airport")), T.typed("ookii", w("ja", "big")), T.typed("chiisai", w("ja", "small")), T.typed("neko", w("ja", "the dog"))]"""),
                         [True, True, True, True, True, True, False])

    def test_other_right_answers_are_taken_and_never_offered_as_wrong(self):
        self.assertEqual(node("""[T.typed("buenas noches", w("es", "good evening")), T.typed("shichi", w("ja", "seven")), T.typed("okaasan", w("ja", "the mother")), T.typed("bonjour", w("fr", "hello")), T.typed("die Ticket", w("de", "the ticket"))]"""), [True, True, True, True, False])
        self.assertEqual(node("""(() => { const l = C.langs.find(x => x.id === "fr"), p = C.units[0].w.map((_, i) => T.word(l, 0, i)), s = new Set(); for (let n = 0; n < 200; n++) for (const en of ["hello", "good morning"]) T.others(l, p.find(x => x.en === en), p, Math.random).forEach(x => s.add(en + ">" + x.en)); return [s.has("hello>good morning"), s.has("good morning>hello"), s.size > 8]; })()"""), [False, False, True])

    def test_every_right_order_can_be_built_from_the_tiles(self):
        self.assertEqual(node("""C.langs.flatMap(l => C.units.flatMap((_, u) => [0, 1, 2].flatMap(n => { const q = T.build(l, u, n, Math.random); return T.ways(q.c).filter(w => { const h = q.tiles.map(t => t.w); return !w.every(t => { const i = h.indexOf(t.w); if (i < 0) return false; h.splice(i, 1); return true; }); }).map(w => l.id + ": " + w.map(x => x.w).join(" ")); })))"""), [])

    def test_sentences_accept_every_listed_order(self):
        self.assertEqual(node("""[T.right(["oggi", "lavoro"], "oggi lavoro / lavoro oggi"), T.right(["lavoro", "oggi"], "oggi lavoro / lavoro oggi"), T.right(["oggi"], "oggi lavoro"), T.ways("駅 は どこ~eki wa doko")[0].map(x => x.r)]"""), [True, True, False, ["eki", "wa", "doko"]])

    def test_every_lesson_can_be_won(self):
        # In every language and stop: each question has one right answer among four different ones, and each sentence can be built.
        self.assertEqual(node("""C.langs.flatMap(l => C.units.flatMap((_, u) => T.lesson(l, u, Math.random, true).flatMap(q => {
          if (q.o) return q.o.length === 4 && q.o.filter(o => o.ok).length === 1 && new Set(q.o.map(o => T.core(o.w))).size === 4 ? [] : [[l.id, u, q.k, q.w.en, q.o.length]];
          if (q.k === "build") { const have = q.tiles.map(t => t.w), way = T.ways(q.c)[0]; for (const t of way) { const i = have.indexOf(t.w); if (i < 0) return [[l.id, u, q.en]]; have.splice(i, 1); } }
          return []; })))"""), [])

    def test_a_lesson_covers_every_word(self):
        self.assertEqual(node("""T.lesson(C.langs[0], 3).reduce((s, q) => { (q.w ? [q.w] : q.l || []).forEach(w => s.add(w.i)); return s; }, new Set()).size"""), 10)

    def test_article_text_is_cut_at_a_sentence(self):
        self.assertEqual(node("""[T.trim("Torino è un comune italiano di 855 853 abitanti, capoluogo del Piemonte e della omonima città metropolitana. Fu la prima capitale."), T.cut("Lille, est une ville", "fr").filter(x => x.w).map(x => x.t)]"""),
                         ["Torino è un comune italiano di 855 853 abitanti, capoluogo del Piemonte e della omonima città metropolitana.", ["Lille", "est", "une", "ville"]])

    def test_no_streaks(self):
        self.assertNotRegex((ROOT / "lingo.js").read_text(encoding="utf-8").lower(), r"streak")
