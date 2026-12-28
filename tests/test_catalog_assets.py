"""Validate shipped GLB roster and playable track assets against catalog hashes."""
import hashlib
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


class CatalogAssetTest(unittest.TestCase):
    def test_glb_car_roster_files_match_hashes(self):
        roster = json.loads((ROOT / "src/data/cars/glb-roster.json").read_text())
        self.assertEqual(roster["count"], 77)
        self.assertEqual(len(roster["cars"]), 77)
        for car in roster["cars"]:
            path = PUBLIC / car["url"]
            with self.subTest(car=car["id"]):
                self.assertTrue(path.is_file(), car["url"])
                data = path.read_bytes()
                self.assertEqual(len(data), car["bytes"])
                self.assertEqual(hashlib.sha256(data).hexdigest(), car["sha256"])

    def test_formula_pack_glbs_match_public_catalog(self):
        pack = json.loads((ROOT / "src/data/tracks/formula-pack-catalog.json").read_text())
        public = {row["id"]: row for row in json.loads((PUBLIC / "models/tracks/catalog.json").read_text())}
        self.assertEqual(len(pack["tracks"]), 27)
        for track in pack["tracks"]:
            visual = PUBLIC / track["visualGlb"]
            collision = PUBLIC / track["collisionGlb"]
            with self.subTest(track=track["id"]):
                self.assertTrue(visual.is_file(), track["visualGlb"])
                self.assertTrue(collision.is_file(), track["collisionGlb"])
                self.assertEqual(sha256_file(visual), public[track["packId"]]["sha256"])

    def test_expansion_playable_glbs_match_public_catalog(self):
        pack = json.loads((ROOT / "src/data/tracks/expansion-02-catalog.json").read_text())
        public = {row["id"]: row for row in json.loads((PUBLIC / "models/tracks-expansion-02/Catalog.json").read_text())}
        circuits = [track for track in pack["tracks"] if track["kind"] == "circuit"]
        rally = [track for track in pack["tracks"] if track["kind"] == "rally"]
        available = [stage for stage in pack["rallyStages"] if stage["available"]]
        self.assertEqual(len(pack["tracks"]), 144)
        self.assertEqual(len(circuits), 59)
        self.assertEqual(len(rally), 85)
        self.assertEqual(len(available), 85)
        self.assertEqual(len(pack["rallyStages"]), 133)
        for track in pack["tracks"]:
            visual = PUBLIC / track["visualGlb"]
            collision = PUBLIC / track["collisionGlb"]
            with self.subTest(track=track["id"]):
                self.assertTrue(visual.is_file(), track["visualGlb"])
                self.assertTrue(collision.is_file(), track["collisionGlb"])
                self.assertEqual(sha256_file(visual), public[track["packId"]]["sha256"])


if __name__ == "__main__":
    unittest.main()
