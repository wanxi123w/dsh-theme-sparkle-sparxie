from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import hashlib,json,tarfile,subprocess
root=Path(__file__).resolve().parents[1]
plugin=root  # 仓库布局：包就在仓库根目录
dist=root/'dist'
dist.mkdir(exist_ok=True)
subprocess.run(['node',str(root/'tools/build.mjs')],check=True)
for f in ('index','client'):
    subprocess.run(['node','--check',str(plugin/f'lib/{f}.js')],check=True)
meta=json.loads((plugin/'package.json').read_text('utf8'))
version=meta['version']
base='dsh-theme-sparkle-sparxie-'+version
media=['白天.jpg','黑夜.jpg','sidebar-day.webp','sidebar-night.webp','opening.mp4','opening-poster.webp']
entries=['package.json','README.md','LICENSE','cordis.patch.yml','lib/index.js','lib/client.js']+['Background/'+x for x in media]
tgz,zipfile=dist/(base+'.tgz'),dist/(base+'.zip')
with tarfile.open(tgz,'w:gz',compresslevel=4,format=tarfile.PAX_FORMAT) as tar,ZipFile(zipfile,'w',ZIP_DEFLATED,compresslevel=4) as archive:
    for x in entries:
        path=plugin/x
        assert path.is_file() and not path.is_symlink()
        info=tar.gettarinfo(str(path),'package/'+x)
        info.mode=0o644
        info.uid=info.gid=0
        info.uname=info.gname=''
        with path.open('rb') as f:tar.addfile(info,f)
        archive.write(path,'theme-sparkle-sparxie/'+x)
with tarfile.open(tgz) as tar,ZipFile(zipfile) as archive:
    assert len(tar.getmembers())==len(entries)==len(archive.namelist())
    for x in entries:
        assert tar.extractfile('package/'+x).read()==(plugin/x).read_bytes()==archive.read('theme-sparkle-sparxie/'+x)
(dist/'安装说明.md').write_bytes((plugin/'README.md').read_bytes())
(dist/'SHA256SUMS.txt').write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.name+'\n' for p in (tgz,zipfile)),encoding='ascii')
print('OK',len(entries),tgz.stat().st_size,zipfile.stat().st_size)

