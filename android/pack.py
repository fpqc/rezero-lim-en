"""Create the single offline ZIP and the trusted asset lists for the Android app."""
import argparse
import hashlib
import os
import subprocess
import time
import zipfile
import zlib
from pathlib import Path

WORK = Path('.release/android')
PUBLIC = Path('viewer/public')
OUT = Path('.release/mobile')
def log(*args):
    print(time.strftime('%H:%M:%S'), *args, flush=True)

def inventory(sevenzip):
    listing = subprocess.check_output([sevenzip, 'l', '-slt', '-ba', '-sccUTF-8',
        '.release/rezelos.7z.001', 'viewer/public/*']).decode('utf8').replace('\r','')
    for block in listing.split('\n\n'):
        row = dict(line.split(' = ',1) for line in block.splitlines() if ' = ' in line)
        if row.get('CRC'):
            yield row['Path'].replace(chr(92), '/').removeprefix('viewer/public/'), int(row['CRC'],16)

def package(sevenzip, hd):
    WORK.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    base = dict(inventory(sevenzip))
    movies = {'movie-hd/'+p.name:None for p in sorted((PUBLIC/'movie-hd').glob('*.mp4'))}
    movies['movie-hd/index.json'] = None
    if len(base)<50000 or len(movies)!=154:
        raise ValueError((len(base),len(movies)))
    path = WORK/'Rezelos-v1.2-Full.zip' if hd else OUT/'Rezelos-v1.2-Base.zip'
    temp = path.with_suffix('.part')
    with zipfile.ZipFile(temp,'w',allowZip64=True) as archive:
        for group,files in [('base',base),('hd',movies)]:
            log('Packing',group,len(files),'files')
            lines=[]
            size=0
            for i,(key,crc) in enumerate(sorted(files.items()),1):
                data=(PUBLIC/key).read_bytes()
                if crc is not None and zlib.crc32(data)!=crc:
                    raise ValueError('Not the pinned release file: '+key)
                lines.append(f'{len(data)}\t{hashlib.sha256(data).hexdigest()}\t{key}\n')
                if group=='base' or hd:
                    archive.writestr(key,data,compress_type=zipfile.ZIP_DEFLATED if key.endswith(('.json','.txt','.js')) else zipfile.ZIP_STORED,compresslevel=3)
                size+=len(data)
                if i%(2000 if group=='base' else 20)==0:
                    log(group,i,'of',len(files),size//1000000,'MB')
            (WORK/(group+'.tsv')).write_bytes(''.join(lines).encode())
            log('Verified',group,len(lines),size)
    temp.replace(path)
    log('Ready',path,path.stat().st_size)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sevenzip',default=os.getenv('ProgramFiles','C:/Program Files')+'/7-Zip/7z.exe')
    parser.add_argument('--base-only',action='store_true')
    args=parser.parse_args()
    package(args.sevenzip,not args.base_only)
