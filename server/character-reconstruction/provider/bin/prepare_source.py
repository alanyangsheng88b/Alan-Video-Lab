"""Build a verified local TripoSR runtime with dormant GPU/background imports isolated.
No source reimplementation of the tokenizer, transformer, triplanes or decoder.
"""
from pathlib import Path
import hashlib
import shutil
import sys

SOURCE_SHA="f1791b778569546b2695c94f42934bcecefeed70e432c9c4eb69c597178640c5"

def tree_sha(src):
    h=hashlib.sha256()
    for f in sorted((src / "tsr").rglob("*.py")):
        h.update(f.relative_to(src).as_posix().encode())
        h.update(f.read_bytes())
    return h.hexdigest()

def patch(dest,filename,old,new):
    f=dest / "tsr" / filename
    text=f.read_text()
    if text.count(old)!=1:
        raise ValueError("Source mismatch: "+filename)
    f.write_text(text.replace(old,new))

def prepare(src,dest):
    if tree_sha(src)!=SOURCE_SHA: raise ValueError("Invalid TripoSR Python tree")
    dest.mkdir(parents=True,exist_ok=True)
    shutil.copytree(src/"tsr",dest/"tsr",dirs_exist_ok=True)
    shutil.copyfile(src/"LICENSE",dest/"LICENSE")
    patch(dest,"utils.py","import rembg\n","")
    patch(dest,"utils.py","        image = rembg.remove(","        import rembg\n        image = rembg.remove(")
    patch(dest,"models/isosurface.py","from torchmcubes import marching_cubes\n","")
    patch(dest,"models/isosurface.py","        self.mc_func: Callable = marching_cubes","        from torchmcubes import marching_cubes\n        self.mc_func: Callable = marching_cubes")
    patch(dest,"models/tokenizers/image.py",'''hf_hub_download(
                    repo_id=self.cfg.pretrained_model_name_or_path,
                    filename="config.json",
                )''','''self.cfg.pretrained_model_name_or_path''')
    print(tree_sha(dest))

if __name__=='__main__':
    prepare(Path(sys.argv[1]),Path(sys.argv[2]))
