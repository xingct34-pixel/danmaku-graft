"""Host-only test. No Android device, no key, no writes to the source tree."""
import os, subprocess, sys, tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
src = root / "src"
gson = os.environ["GSON_JAR"]
sdk = os.environ["GRAFT_JAR"]
with tempfile.TemporaryDirectory() as d:
    local = Path(d) / "Local.java"
    java = (src/"Local.java").read_text(encoding="utf-8")
    java = java.replace("import android.util.Json", "import com.google.gson.stream.Json")
    local.write_text(java, encoding="utf-8")
    cp = os.pathsep.join([d, gson, sdk])
    subprocess.run(["javac","-encoding","UTF-8","-cp",cp,"-d",d,
                    str(local),str(src/"Shelf.java"),str(root/"test"/"RelayCheck.java")],check=True)
    subprocess.run(["java","-cp",cp,"io.danmakugraft.overlaylab.RelayCheck",
                    sys.argv[1],sys.argv[2]],check=True)
