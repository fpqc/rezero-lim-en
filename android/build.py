"""Build and sign the Android APK with project-local SDK tools on Windows."""
import argparse
import hashlib
import os
import secrets
import subprocess
import sys
import tempfile
import time
import zipfile
from pathlib import Path

ROOT=Path('.release/android').resolve()
OUT=Path('.release/mobile').resolve()
PREVIEW=ROOT/'preview'
APK_NAME='ReZERO-LIM-Archive.apk'
TOOLS=ROOT/'sdk/android-16'
API=ROOT/'sdk/android-36/android.jar'
JAVA=Path(os.getenv('JAVA_HOME','C:/Program Files/Java/jdk-24'))/'bin'
def log(*args):
    print(time.strftime('%H:%M:%S'),*args,flush=True)

def run(*args, **kwargs):
    subprocess.run(list(map(str,args)),check=True,**kwargs)

def ensure_dex(reuse):
    # UI-only rebuilds can reuse bytecode only while every native input matches.
    stamp=ROOT/'dex.sha256'
    digest=hashlib.sha256()
    for source in [Path(__file__),*sorted(Path('android/src').glob('*.java')),*sorted(ROOT.glob('*.jar'))]:
        digest.update(source.name.encode())
        digest.update(hashlib.sha256(source.read_bytes()).digest())
    if reuse and (ROOT/'compiled.zip').is_file() and stamp.exists() and stamp.read_text()==digest.hexdigest():
        log('Reusing unchanged Android classes')
        return
    stamp.unlink(missing_ok=True)
    log('Compiling Android classes')
    libs=sorted(ROOT.glob('*.jar'))
    with tempfile.TemporaryDirectory(dir=ROOT) as folder:
        run(JAVA/'javac.exe','-encoding','UTF-8','-source','8','-target','8','-bootclasspath',str(API)+os.pathsep+str(TOOLS/'core-lambda-stubs.jar'),
            '-classpath',os.pathsep.join(map(str,libs)),'-d',folder,*Path('android/src').glob('*.java'))
        log('Generating dex')
        run(JAVA/'java.exe','-Xmx3g','-cp',TOOLS/'lib/d8.jar','com.android.tools.r8.D8',
            '--min-api','28','--release','--lib',API,'--output',ROOT/'compiled.zip',
            *Path(folder).rglob('*.class'),*libs)
    stamp.write_text(digest.hexdigest())

def sign(apk,out):
    keys=ROOT/'signing'
    keys.mkdir(exist_ok=True)
    key=keys/'release.p12'
    secret=keys/'password'
    if not secret.exists() and not key.exists():
        secret.write_text(secrets.token_urlsafe(32),encoding='ascii')
    env=dict(os.environ,REZELOS_SIGNING=secret.read_text(encoding='ascii'))
    if not key.exists():
        log('Creating local release signing identity')
        run(JAVA/'keytool.exe','-genkeypair','-alias','story','-keyalg','RSA','-keysize','3072',
            '-validity','10000','-keystore',key,'-storetype','PKCS12','-storepass:env','REZELOS_SIGNING',
            '-dname','CN=Rezelos Story Archive',env=env)
    signer=[JAVA/'java.exe','-jar',TOOLS/'lib/apksigner.jar']
    final=out/APK_NAME
    candidate=out/'candidate.apk'
    run(*signer,'sign','--ks',key,'--ks-pass','env:REZELOS_SIGNING','--v4-signing-enabled','false','--out',candidate,apk,env=env)
    run(*signer,'verify','--verbose',candidate)
    candidate.replace(final)
    log('Signed',final,final.stat().st_size)

def bundle(out):
    out.mkdir(parents=True,exist_ok=True)
    log('Refreshing English packs and game viewer')
    run(sys.executable,'-X','utf8','-u','localization/tools/localize.py','build')
    log('Linking resources and packing English data')
    aapt=TOOLS/'aapt2.exe'
    run(aapt,'compile','--dir','android/res','-o',ROOT/'resources.zip')
    apk=ROOT/'unsigned.apk'
    run(aapt,'link','-I',API,'--manifest','android/AndroidManifest.xml','-o',apk,ROOT/'resources.zip')
    with zipfile.ZipFile(apk,'a',compression=zipfile.ZIP_DEFLATED) as z:
        with zipfile.ZipFile(ROOT/'compiled.zip') as compiled:
            for path in compiled.namelist():
                if path.endswith('.dex'): z.writestr(path,compiled.read(path))
        for library in ROOT.glob('*.jar'):
            with zipfile.ZipFile(library) as archive:
                for note in ['META-INF/NOTICE.txt','META-INF/LICENSE.txt']:
                    if note in archive.namelist():
                        z.writestr('assets/notices/'+library.stem+'/'+Path(note).name,archive.read(note))
        # Keep the original full ZIP importable even when rebuilding with later movies.
        import gzip
        for kind in ('base','hd'):
            z.writestr('assets/'+kind+'.tsv',gzip.decompress(Path('desktop/inventory',kind+'.tsv.gz').read_bytes()))
        z.write('desktop/hotfix.pem','assets/hotfix.pem')
        public=Path('viewer/public')
        for source,base in [(Path('viewer/dist'),Path('viewer/dist')),(public/'locale-en',public)]:
            for p in sorted(source.rglob('*')):
                if p.is_file(): z.write(p,'assets/app/'+p.relative_to(base).as_posix())
        z.write(public/'asset-packs.json','assets/app/asset-packs.json')
        z.write(public/'game-captions-en.json','assets/app/game-captions-en.json')
    run(TOOLS/'zipalign.exe','-f','4',apk,ROOT/'aligned.apk')
    sign(ROOT/'aligned.apk',out)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--compile-only',action='store_true')
    parser.add_argument('--reuse-dex',action='store_true')
    parser.add_argument('--preview',action='store_true',help='Keep test builds separate from mobile release files')
    args=parser.parse_args()
    ensure_dex(args.reuse_dex)
    if not args.compile_only: bundle(PREVIEW if args.preview else OUT)
