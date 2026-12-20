"""配布する VSIX の版とプレリリース属性を、リポジトリの版と照合する。"""
import json
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

package = json.loads(Path("package.json").read_text(encoding="utf-8"))
version = package["version"]
vsix = Path(f"{package['name']}-{version}.vsix")
with ZipFile(vsix) as archive:
    manifest = ElementTree.fromstring(archive.read("extension.vsixmanifest"))

identity = manifest.find(".//{*}Metadata/{*}Identity")
if identity is None or identity.get("Version") != version:
    raise SystemExit(f"{vsix}: VSIX の版が {version} と一致しません")

properties = manifest.findall(".//{*}Property[@Id='Microsoft.VisualStudio.Code.PreRelease']")
actual = [prop.get("Value") for prop in properties]
expected = ["true"] if int(version.split(".")[1]) % 2 else []
if actual != expected:
    raise SystemExit(f"{vsix}: PreRelease が不一致です（期待値 {expected}、実際 {actual}）")
print(f"{vsix}: {'pre-release' if expected else 'release'} OK")
