"""Publish one ZIP containing the signed APK plus all original and HD runtime files."""
import argparse
import hashlib
import shutil
import zipfile
from pathlib import Path
from build import APK_NAME, log, OUT, PREVIEW, ROOT

NAME='Rezelos-v1.2-Full.zip'
src=ROOT/NAME

def checksum(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        for part in iter(lambda:f.read(2**20),b''):
            h.update(part)
    return h.hexdigest()

def main(out):
    apk=out/APK_NAME
    target=out/NAME
    tmp=out/'bundle.tmp'
    log('Preparing single-file distribution')
    with zipfile.ZipFile(apk) as app:
        if 'assets/app/qa.7z' in app.namelist():
            raise ValueError('Test APK')
        inventory={}
        for group in ('base','hd'):
            for line in app.read('assets/'+group+'.tsv').decode().splitlines():
                size,sha,key=line.split('\t')
                inventory[key]=int(size),sha
    with zipfile.ZipFile(src) as data:
        if set(data.namelist())!=set(inventory) or len(data.namelist())!=len(inventory):
            raise ValueError('Pack the full assets before building the release ZIP.')
    shutil.copyfile(src,tmp)
    with zipfile.ZipFile(tmp,'a',compression=zipfile.ZIP_STORED) as bundle:
        bundle.write(apk,apk.name)
        bundle.write('android/INSTALL.txt','INSTALL.txt')
    with zipfile.ZipFile(tmp) as bundle:
        assert bundle.read(apk.name)==apk.read_bytes()
        for n,(key,(size,sha)) in enumerate(inventory.items(),1):
            if bundle.getinfo(key).file_size!=size or hashlib.sha256(bundle.read(key)).hexdigest()!=sha:
                raise ValueError(key)
            if n%10000==0: log('Verified',n,'of',len(inventory))
    tmp.replace(target)
    log('Verified',len(inventory),'assets and embedded APK. Computing release checksums')
    (out/'SHA256SUMS.txt').write_text(''.join(f'{checksum(p)}  {p.name}\n' for p in [apk,target]),encoding='ascii')
    log('Ready',target,target.stat().st_size)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--preview',action='store_true',help='Use the preview APK and output directory')
    main(PREVIEW if parser.parse_args().preview else OUT)
