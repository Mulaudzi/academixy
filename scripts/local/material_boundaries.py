"""Windows-only disposable school. No scanner emulation or external services."""
from contextlib import contextmanager
from pathlib import Path
from threading import Event, Thread
from urllib.request import Request, ProxyHandler, build_opener
from urllib.error import HTTPError
import hashlib
import io
import json
import subprocess
import wave


@contextmanager
def defender(queue):
    exe = Path("C:/ProgramData/Microsoft/Windows Defender/Platform/CurrentVersion/MpCmdRun.exe")
    assert exe.is_file() and queue.is_dir()
    stop = Event()
    def listen():
        while not stop.wait(.05):
            for marker in queue.glob("*/ready"):
                payload = marker.parent / "payload"
                if (marker.parent / "result").exists() or payload.is_symlink() or not payload.is_file():
                    continue
                if payload.resolve().parent.parent != queue.resolve():
                    continue
                try:
                    with payload.open("rb") as f:
                        digest = hashlib.file_digest(f,"sha256").hexdigest()
                    reply = subprocess.run([str(exe),"-Scan","-ScanType","3","-File",str(payload.resolve()),
                                            "-DisableRemediation"],capture_output=True, timeout=22)
                    clean = reply.returncode == 0 and b"found no threats" in reply.stdout.lower()
                    print("Defender",payload.stat().st_size,digest,"exit",reply.returncode,"clean",clean,flush=True)
                    verdict = "clean "+digest if clean else "blocked" if b"threats found" in reply.stdout.lower() else "error"
                    tmp=marker.parent/"answer"
                    tmp.write_text(verdict)
                    tmp.replace(marker.parent/"result")
                except (OSError,subprocess.TimeoutExpired):
                    print("Defender job failed closed",flush=True)
    worker=Thread(target=listen,daemon=True)
    worker.start()
    try:
        yield
    finally:
        stop.set()
        worker.join(25)


def check(base,fixture,headroom):
    assert base.startswith("http://127.0.0.1:")
    client=build_opener(ProxyHandler({}))
    tokens=fixture["tokens"]
    subject="FG00123456789"
    current=fixture["code"]
    prior="PR00123456789"
    count=0
    def request(course,role="assignedTeacher",*,fields=None,blob=None,status=200,open_id=None):
        nonlocal count
        headroom()
        url=f"{base}/api/academics/courses/{course}/materials?subject_code={subject}"
        if open_id: url+=f"&open={open_id}"
        headers={"Authorization":"Bearer "+tokens[role]}
        body=None
        if blob is not None:
            headers["Content-Type"]="multipart/form-data; boundary=material"
            body=b"".join(f'--material\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
                          for k,v in dict(action="upload",title="lesson.wav",visibility="visible",folder="notes").items())
            body+=b'--material\r\nContent-Disposition: form-data; name="file"; filename="lesson.wav"\r\nContent-Type: audio/wav\r\n\r\n'+blob+b'\r\n--material--\r\n'
        elif fields:
            body=json.dumps(fields).encode()
            headers["Content-Type"]="application/json"
        try:
            response=client.open(Request(url,data=body,headers=headers),timeout=45)
        except HTTPError as exc:
            response=exc
        with response:
            if response.status!=status:
                raise AssertionError((course,role,status,response.status,response.read(200)))
            count+=1
            if status!=200: return
            if open_id:
                assert response.headers.get_content_type()=="audio/x-wav"
                return hashlib.file_digest(response,"sha256").hexdigest()
            return json.load(response)["data"]

    data=io.BytesIO()
    limit=50*1024*1024
    with wave.open(data,"wb") as f:
        f.setparams((1,1,8000,0,"NONE","NONE"))
        f.writeframes(bytes([128])*(limit-44))
    blob=data.getvalue()
    assert len(blob)==limit
    digest=hashlib.sha256(blob).hexdigest()
    request(prior,blob=blob+b"x",status=422)
    assert not request(prior)["items"]
    request(prior,blob=blob)
    item=request(prior)["items"][0]
    assert int(item["bytes"])==limit and request(prior,open_id=item["id"])==digest
    print("50 MiB uploaded and verified. One excess byte rejected.",flush=True)
    copy=dict(action="copy",folder="notes",source_class=prior,id=item["id"])
    request(current,"learner",fields=copy,status=403)
    request(current,"otherTeacher",fields=copy,status=404)
    request(current,fields=dict(copy,source_class="YZ00123456789"),status=404)
    request(current,fields=copy)
    request(current,fields=copy,status=413)
    assert len(request(current)["items"])==1
    print("School quota reached exactly with metered fixture. Additional copy rejected.",flush=True)
    draft=request(current)["items"][0]
    assert not draft["visible_at"] and draft["id"]!=item["id"]
    assert not request(current,"learner")["items"]
    request(current,"learner",open_id=draft["id"],status=404)
    request(current,fields=dict(action="release",visibility="visible",id=draft["id"]))
    assert request(current,"learner",open_id=draft["id"])==digest
    assert request(prior,open_id=item["id"])==digest
    print("Semester 1 to 2 passed. Draft withheld, published bytes and original verified.",flush=True)
    return count
