"""Contract checks for the supplied painted PBR GLB roster."""
import hashlib
import json
import struct
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ROSTER_PATH = ROOT / "src" / "data" / "cars" / "glb-roster.json"
PUBLIC = ROOT / "public"
REQUIRED_NODES = {
    "Car_Body",
    "Camera_Cockpit",
    "Camera_Hood",
    "Camera_Bumper",
    "Camera_Chase",
    "Camera_Broadcast",
}
ALLOWED_IMAGE_MIME = {"image/png", "image/jpeg"}
E09_SHA256 = "bf6d26bccdaaeb42c31320e94a11dabb68cf4d0beae2c0262fac74a48ae9bef1"
E09_BYTES = 9607584


def load_glb(path: Path):
    data = path.read_bytes()
    if data[:4] != b"glTF":
        raise AssertionError(f"{path} is not a GLB")
    json_len = struct.unpack_from("<I", data, 12)[0]
    gltf = json.loads(data[20 : 20 + json_len])
    return data, gltf


class PaintedGlbContractTest(unittest.TestCase):
    def test_supplied_painted_glb_contract(self):
        roster = json.loads(ROSTER_PATH.read_text())
        self.assertEqual(roster["count"], 77)
        self.assertEqual(len(roster["cars"]), 77)
        self.assertIn("painted PBR", roster["provenance"])
        folders = {"Formula": 0, "WEC": 0, "Rally": 0, "Stock": 0, "SuperGT": 0}

        for car in roster["cars"]:
            path = PUBLIC / car["url"]
            with self.subTest(car=car["id"]):
                data, gltf = load_glb(path)
                self.assertEqual(len(data), car["bytes"])
                self.assertEqual(hashlib.sha256(data).hexdigest(), car["sha256"])
                names = {node.get("name") for node in gltf.get("nodes", [])}
                self.assertTrue(REQUIRED_NODES.issubset(names), names)
                self.assertEqual(car["nodes"], len(gltf.get("nodes", [])))
                self.assertGreaterEqual(len(gltf.get("images", [])), 3)
                for image in gltf.get("images", []):
                    self.assertNotIn("uri", image)
                    mime = image.get("mimeType")
                    if car["id"] == "E09":
                        self.assertIn(mime, ALLOWED_IMAGE_MIME)
                    else:
                        self.assertEqual(mime, "image/png")
                if car["id"] == "E09":
                    self.assertEqual(car["sha256"], E09_SHA256)
                    self.assertEqual(car["bytes"], E09_BYTES)
                    self.assertEqual(len(data), E09_BYTES)
                    self.assertEqual(hashlib.sha256(data).hexdigest(), E09_SHA256)
                    self.assertEqual(car["triangles"], 72949)
                    self.assertEqual(car.get("vertices"), 97825)
                    self.assertEqual(len(gltf.get("meshes", [])), 147)
                    names = {node.get("name") for node in gltf.get("nodes", [])}
                    for token in ("WHEEL_LF", "WHEEL_RF", "WHEEL_LR", "WHEEL_RR", "DISC_LF", "DISC_RF", "DISC_LR", "DISC_RR"):
                        self.assertTrue(any(str(name).startswith(token) for name in names), token)
                    mimes = {image.get("mimeType") for image in gltf.get("images", [])}
                    self.assertIn("image/jpeg", mimes)
                    self.assertIn("image/png", mimes)
                for buffer in gltf.get("buffers", []):
                    self.assertNotIn("uri", buffer)
                cameras = {
                    node["name"]: node.get("translation", [0, 0, 0])
                    for node in gltf.get("nodes", [])
                    if str(node.get("name", "")).startswith("Camera_")
                }
                self.assertLess(cameras["Camera_Bumper"][2], cameras["Camera_Hood"][2])
                self.assertLess(cameras["Camera_Hood"][2], 0)
                self.assertGreater(cameras["Camera_Chase"][2], 0)
                folders[car["folder"]] += 1

        self.assertEqual(folders["Formula"], 11)
        self.assertEqual(folders["WEC"], 18)
        self.assertEqual(folders["Rally"], 19)
        self.assertEqual(folders["Stock"], 10)
        self.assertEqual(folders["SuperGT"], 19)


if __name__ == "__main__":
    unittest.main()
