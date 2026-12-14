import os
import subprocess
import tempfile
import unittest
from collections import Counter
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import patch
from xml.etree import ElementTree

import generate as chart


class ActivityTests(unittest.TestCase):
    def test_calendar_boundaries_and_empty_periods(self):
        start = date(2026, 1, 5)  # Monday
        for last, unit, length in [
            (start, "Weekly", 1),
            (start + timedelta(weeks=14, days=-1), "Weekly", 14),
            (start + timedelta(weeks=14), "Monthly", 4),
            (date(2026, 12, 31), "Monthly", 12),
            (date(2027, 1, 1), "Quarterly", 5),
            (date(2029, 2, 1), "Quarterly", 13),
        ]:
            with self.subTest(last=last):
                daily = {start: Counter(added=2), last: Counter(removed=3)}
                actual, rows, _, _ = chart.periods(daily)
                self.assertEqual((actual, len(rows)), (unit, length))
                self.assertEqual(sum((c for _, c in rows), Counter()), sum(daily.values(), Counter()))
                if length > 2:
                    self.assertFalse(rows[1][1])
                ElementTree.fromstring(chart.render(daily))

    def test_joined_segments_and_square_edges(self):
        svg = chart.render({date(2026, 12, 14): Counter(added=100, removed=9)})
        rects = {r.get("class"): r for r in ElementTree.fromstring(svg).findall(".//{*}rect")}
        self.assertNotIn(' rx="', svg)
        removed = rects["removed"]
        self.assertEqual(int(removed.get("x")) + int(removed.get("width")),
                         int(rects["added"].get("x")))

    def test_noise_filters(self):
        for name in ("dist/output.js", "assets/material-file-icons/map.mjs", "logo.svg",
                     "vendor/a.rs", "README.md", "scripts/activity/generate.py", "bundle.min.js"):
            self.assertFalse(chart.eligible(name))
        self.assertEqual(chart.words([
            "/* License", " * Notice */", "// comment", "0, 100, 2, 03,",
            "data:image/svg+xml;base64,ignored", "value(); // comment",
        ], "a.js"), Counter(value=1))

    def test_patch_context_and_inner_deletions(self):
        source = """--- a/browser/a.js
+++ b/browser/a.js
@@ -1,2 +1,2 @@
 unchanged();
-const name = oldValue;
+const name = newValue;
--- /dev/null
+++ b/icon.svg
@@ -0,0 +1 @@
+<svg>ignored</svg>
"""
        expected = Counter(oldValue=-1, newValue=1)
        self.assertEqual(chart.patch_words(source), expected)
        self.assertEqual(chart.patch_words(source.replace("1,2", "999,2")), expected)

    def test_exact_author_and_moved_words(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(chart, "ROOT", Path(tmp)):
            chart.git("init", "-q")
            def commit(name, text, email=chart.AUTHOR):
                Path(tmp, name).write_text(text)
                chart.git("add", "-A")
                env = dict(os.environ, GIT_AUTHOR_EMAIL=email, GIT_AUTHOR_NAME="SilentScreamer67",
                           GIT_COMMITTER_EMAIL=chart.AUTHOR, GIT_COMMITTER_NAME="Test",
                           GIT_AUTHOR_DATE="2026-12-13T20:00:00Z")
                subprocess.run(["git", "-c", "commit.gpgsign=false", "commit", "-qm", "test"],
                               env=env, cwd=tmp, check=True)

            commit("a.js", "let x = 1;", "other-" + chart.AUTHOR)
            commit("a.js", "let x = 20;")
            Path(tmp, "a.js").unlink()
            commit("b.js", "let x=20; // moved")
            self.assertEqual(chart.history(), {
                date(2026, 12, 14): Counter(added=1, removed=1, chars_in=2, chars_out=1, commits=1)
            })
