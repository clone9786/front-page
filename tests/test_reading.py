"""The Reading Room (reading.py, read.js): books are cut honestly, art is never pottery, failures never sink a build."""
import json
import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import reading

HERE = Path(__file__).resolve().parent.parent
PARA = "The lamp went out and nobody in the room said a word about it for some time, which was unlike them."  # 20 words


def book(heads, paras=60, title="Dracula", toc=True):
    body = "\n\n".join(h + "\n\n" + "\n\n".join(f"{PARA} ({h.split()[-1]} {i})" for i in range(paras)) if not h.startswith("PART") else h for h in heads)
    contents = "CONTENTS\n\n" + "\n\n".join(heads) + "\n\n" if toc else ""
    return f"The Project Gutenberg eBook of {title}\n\nTitle: {title}\n\n*** START OF THE PROJECT GUTENBERG EBOOK {title.upper()} ***\n\n{title}\n\nby Somebody\n\n{contents}{body}\n\n*** END OF THE PROJECT GUTENBERG EBOOK ***\n\nlicense text"


class NovelTest(unittest.TestCase):
    def test_every_word_once_and_no_gutenberg_notes(self):
        parts = reading.installments(book([f"CHAPTER {r}" for r in ("I", "II", "III", "IV")], paras=250))
        text = [p for x in parts for p in x["p"]]
        self.assertEqual(len(text), 1000)
        self.assertEqual(len(set(text)), 1000)
        self.assertNotIn("license", " ".join(text))
        self.assertEqual(parts[0]["t"], "Chapter I, part 1 of 3")
        for x in parts:
            self.assertTrue(1000 < reading.words(x["p"]) < 3400, reading.words(x["p"]))

    def test_part_pages_name_their_chapters(self):
        parts = reading.installments(book(["PART I", "CHAPTER I", "CHAPTER II", "PART II", "CHAPTER I", "CHAPTER II"], paras=80))
        self.assertEqual([p["t"] for p in parts], ["Part I, Chapter I", "Part I, Chapter II", "Part II, Chapter I", "Part II, Chapter II"])

    def test_preface_after_the_contents_list(self):
        t = book(["PART I", "CHAPTER I", "CHAPTER II", "EPILOGUE"], paras=80).replace("EPILOGUE\n\nPART I", "EPILOGUE\n\nTRANSLATOR’S PREFACE\n\n" + "\n\n".join([PARA] * 50) + "\n\nPART I")
        self.assertEqual([p["t"] for p in reading.installments(t)][:2], ["Translator’s Preface", "Part I, Chapter I"])

    def test_chapter_name_under_its_number(self):
        parts = reading.installments(book(["PART ONE--The Old Buccaneer", "XII\nCouncil of War", "XIII\nThe Man of the Island", "PART TWO--The Sea Cook", "XIV\nI Go to Bristol"], paras=80))
        self.assertEqual([p["t"] for p in parts], ["Part One, Chapter XII: Council of War", "Part One, Chapter XIII: The Man of the Island", "Part Two, Chapter XIV: I Go to Bristol"])

    def test_plain_sentences_are_not_headings(self):
        for s in ("Part of the wall had fallen in the night", "Did", "Book in hand, he left", "Letter by letter she read it"):
            self.assertIsNone(reading.HEAD.match(s), s)
        for s in ("CHAPTER XII", "Chapter 1. Mr. Sherlock Holmes", "Letter 4", "VII", "PART ONE—The Old Buccaneer", "Epilogue"):
            self.assertTrue(reading.HEAD.match(s), s)

    def test_all_caps_titles_when_there_are_no_numbers(self):
        parts = reading.installments(book(["STORY OF THE DOOR", "SEARCH FOR MR. HYDE", "DR. JEKYLL WAS QUITE AT EASE"], paras=80))
        self.assertEqual([p["t"] for p in parts], ["Story of the Door", "Search for Mr. Hyde", "Dr. Jekyll Was Quite at Ease"])

    def test_fetched_once_a_few_per_build_and_the_right_book(self):
        asked = []

        def get(u):
            asked.append(u)
            return book([f"CHAPTER {r}" for r in ("I", "II", "III", "IV", "V", "VI")], paras=80)
        orig, reading.SHELF = reading.SHELF, reading.SHELF[:3]
        self.addCleanup(setattr, reading, "SHELF", orig)
        with tempfile.TemporaryDirectory() as d:
            shelf = reading.books(d, get, log=lambda *_: None)
            self.assertEqual([b["title"] for b in shelf], ["Dracula"])   # the others came back as the wrong book
            n = len(asked)
            self.assertLessEqual(n, reading.BOOKS_PER_BUILD * len(reading.GUTENBERG))
            reading.books(d, get, log=lambda *_: None)
            self.assertFalse([u for u in asked[n:] if "345" in u])


class DailyTest(unittest.TestCase):
    ART = {"type": "Painting", "description": "<p>" + "An Impressionist's words about it. " * 20 + "</p>", "images": {"web": {"url": "https://x/w.jpg"}},
           "creators": [{"role": "artist", "description": "Jo Doe (American, 1849-1916)"}]}

    def test_art_pool_leaves_out_pottery(self):
        rows = [dict(self.ART, id=1, title="A Street"), dict(self.ART, id=2, title="Vase with a Lid", type="Sculpture"), dict(self.ART, id=3, title="B", technique="glazed earthenware"),
                dict(self.ART, id=4, title="C", type="Ceramic"), dict(self.ART, id=5, title="D", images={}), dict(self.ART, id=6, title="E", description="Short.")]
        pool = reading.art_pool(lambda u: {"data": rows})
        self.assertEqual([a["id"] for a in pool], [1])
        self.assertNotIn("<", pool[0]["x"])
        self.assertEqual((pool[0]["artist"], pool[0]["style"], pool[0]["big"]), ("Jo Doe", "Impressionism", "https://x/w.jpg"))

    def test_everything_down_keeps_the_last_good_copy(self):
        def down(*_):
            raise OSError("down")
        old = {"poem": {"title": "Old", "lines": ["a"], "day": "2020-01-01"}}
        with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as out:
            os.makedirs(os.path.join(out, "data"))
            r, shelf = reading.fetch(old, d, down, down, down, log=lambda *_: None)
            self.assertEqual(reading.write(r, shelf, out), {"poem": old["poem"], "books": []})

    def test_long_read_holds_for_the_week(self):
        items = [{"ts": 2, "title": "Best of 2026", "url": "a", "body": "x" * 200}, {"ts": 1, "title": "The Lighthouse", "url": "b", "body": "y " * 100}]
        self.assertEqual(reading.longread(items, [])["url"], "b")
        self.assertIsNone(reading.longread(items, ["b"]))


class WiringTest(unittest.TestCase):
    def test_ships_and_syncs(self):
        read = lambda f: (HERE / f).read_text(encoding="utf-8")
        self.assertIn('"Reading Room", "read.js"', read("frontpage.html"))
        self.assertIn('"/read.js"', read("frontpage.py"))
        self.assertIn('"novel"', read("static.js"))
        self.assertEqual(read("moods.css").count("[data-mood=read] { --accent"), 2)
        self.assertIn("books/", read(".gitignore"))
        self.assertIn("Both sides written by Claude", read("read.js"))   # generated text says so

    @unittest.skipUnless(shutil.which("node"), "node not installed")
    def test_questions_and_italics(self):
        js = """global.window = {}; global.document = {head: {insertAdjacentHTML() {}}, addEventListener() {}, querySelector: () => null};
        global.localStorage = {}; global.DATA = {}; global.esc = s => s.replace(/</g, "&lt;"); require(process.argv[1]);
        const T = window.read._t; console.log(JSON.stringify([T.QUESTIONS.length, T.QUESTIONS.every(q => q.length === 5 && q[2].length === 2 && q[3].length === 2 && q[4].endsWith("/")), T.ital("a _b c_ <i>")]))"""
        out = json.loads(subprocess.run(["node", "-e", js, str(HERE / "read.js")], capture_output=True, text=True, check=True).stdout)
        self.assertTrue(out[0] >= 12 and out[1])
        self.assertEqual(out[2], "a <em>b c</em> &lt;i>")
