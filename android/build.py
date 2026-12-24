"""Offline build with a local Android SDK and JDK 17+. No repository operations."""
from pathlib import Path
import os,sys,shutil,subprocess,zipfile,secrets
os.chdir(Path(__file__).resolve().parent)
sdk=Path(os.environ.get("ANDROID_HOME","."))
bt=Path(os.environ.get("GRAFT_BT",sdk/"build-tools"/"35.0.0"))
jar=Path(os.environ.get("GRAFT_JAR",sdk/"platforms"/"android-35"/"android.jar"))
def run(*args):
    subprocess.run(list(map(str,args)),check=True)
b=Path("build")
b.mkdir(exist_ok=True)
# Use fresh compiler outputs for every build.
import tempfile
out=Path(tempfile.mkdtemp(dir=b)).relative_to(Path.cwd())
cl=out/"classes"
cl.mkdir()
run(bt/"aapt2","compile","--dir","res","-o",out/"res.zip")
shutil.copyfile(jar,out/"android.jar")
run(bt/"aapt2","link","-I",out/"android.jar","--manifest","AndroidManifest.xml","--java",out,"-o",out/"base.apk",out/"res.zip")
(out/"android.jar").unlink()
run("javac","-encoding","UTF-8","-source","8","-target","8","-Xlint:-options","-bootclasspath",str(jar)+os.pathsep+str(bt/"core-lambda-stubs.jar"),"-d",cl,*Path("src").glob("*.java"),*out.rglob("R.java"))
with zipfile.ZipFile(out/"app.jar","w") as z:
    for f in cl.rglob("*.class"): z.write(f,f.relative_to(cl))
run("java","-cp",bt/"lib"/"d8.jar","com.android.tools.r8.D8","--min-api","26","--lib",jar,"--output",out,out/"app.jar")
with zipfile.ZipFile(out/"base.apk","a") as z: z.write(out/"classes.dex","classes.dex",compress_type=zipfile.ZIP_DEFLATED)
run(bt/"zipalign","-p","4",out/"base.apk",out/"aligned.apk")
priv=Path(os.environ.get("GRAFT_SIGN_DIR","local-signing"))
if "GRAFT_SIGN_DIR" in os.environ and not all((priv/n).is_file() for n in ("lab.p12","password")):
    raise SystemExit("Existing signing files missing, refusing to generate a different key")
priv.mkdir(exist_ok=True)
key=priv/"lab.p12"
secret=priv/"password"
if not key.exists():
    secret.write_text(secrets.token_urlsafe(32),encoding="ascii")
    run("keytool","-genkeypair","-keystore",key,"-storepass:file",secret,"-alias","lab","-keyalg","RSA","-keysize","3072","-validity","3650","-dname","CN=Danmaku Graft Local Lab","-noprompt")
sign=["java","-jar",bt/"lib"/"apksigner.jar"]
apk=b/"Danmaku-Graft-Lab-0.3.0.apk"
run(*sign,"sign","--ks",key,"--ks-pass","file:"+str(secret),"--v4-signing-enabled","false","--out",apk,out/"aligned.apk")
run(*sign,"verify","--verbose","--print-certs",apk)
run(bt/"zipalign","-c","4",apk)
print(apk.absolute())

