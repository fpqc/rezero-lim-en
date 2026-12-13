"""Fetch build-only dependencies into the ignored project cache."""
import hashlib
import shutil
import time
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path('.release/android')
ROOT.mkdir(exist_ok=True, parents=True)
SDK = 'https://dl.google.com/android/repository/'
MAVEN = 'https://maven-central.storage-download.googleapis.com/maven2/'
tools = {
    'build-tools_r36_windows.zip': 'f16ccffd34de8790dede813a6c7d8e2c11a27b50',
    'platform-36_r02.zip': '2c1a80dd4d9f7d0e6dd336ec603d9b5c55a6f576',
}
jars = {
    'org/apache/commons/commons-compress/1.27.1/commons-compress-1.27.1.jar': '293d80f54b536b74095dcd7ea3cf0a29bbfc3402519281332495f4420d370d16',
    'commons-io/commons-io/2.18.0/commons-io-2.18.0.jar': 'f3ca0f8d63c40e23a56d54101c60d5edee136b42d84bfb85bc7963093109cf8b',
    'org/apache/commons/commons-lang3/3.17.0/commons-lang3-3.17.0.jar': '6ee731df5c8e5a2976a1ca023b6bb320ea8d3539fbe64c8a1d5cb765127c33b4',
    'commons-codec/commons-codec/1.17.1/commons-codec-1.17.1.jar': 'f9f6cb103f2ddc3c99a9d80ada2ae7bf0685111fd6bffccb72033d1da4e6ff23',
    'org/tukaani/xz/1.10/xz-1.10.jar': '95c63c1a55b22dd6453890a419cc1a640f790bbf7d8ae82db1e30aefefb08888',
}

def log(*args):
    print(time.strftime('%H:%M:%S'), *args, flush=True)

def fetch(url, sha):
    path = ROOT / url.split('/')[-1]
    if not path.exists():
        log('Downloading', path.name)
        tmp = path.with_suffix('.part')
        with urllib.request.urlopen(url, timeout=60) as src, tmp.open('wb') as dst:
            shutil.copyfileobj(src, dst, 1024*1024)
        tmp.replace(path)
    if hashlib.new('sha256' if len(sha)==64 else 'sha1',path.read_bytes()).hexdigest()!=sha:
        raise ValueError(path)
    log('Verified',path.name)
    return path

if __name__ == '__main__':
    for filename, sha in tools.items():
        with zipfile.ZipFile(fetch(SDK+filename, sha)) as sdk:
            sdk.extractall(ROOT / 'sdk')
    for jar, sha in jars.items():
        fetch(MAVEN+jar, sha)
