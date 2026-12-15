"""Local loopback-only integration using a separately built nginx."""
from pathlib import Path
import subprocess,tempfile,socket,time,json
import urllib.request, urllib.error
import meter
here=Path(__file__).resolve().parent
import os
nginx=Path(os.environ['NGINX_BIN']).resolve()
repo=here.parents[1]
def config_test(folder,conf):
    f=folder/"nginx.conf"
    f.write_text('daemon off; master_process off; events {} http { access_log /dev/null combined;\n'+conf+'\n}')
    cmd=[str(nginx),"-p",str(folder)+"/","-c",str(f)]
    subprocess.run(cmd+["-t"],check=True)
    return cmd
with tempfile.TemporaryDirectory(dir=here) as tmp,socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as sock:
    base=Path(tmp)
    (base/"logs").mkdir()
    (base/"run").mkdir()
    orig=(repo/"nginx/default.conf").read_text()
    addition=orig[orig.index('# >>> LETSUM origin crawl meter'):orig.index('# <<< LETSUM origin crawl meter')]
    config_test(base,orig)
    print("PASS integrated nginx configuration")
    sock.bind(("127.0.0.1",0));sock.settimeout(1)
    port=sock.getsockname()[1]
    with socket.socket() as tcp:
        tcp.bind(("127.0.0.1",0))
        web=tcp.getsockname()[1]
    conf=addition.replace("172.17.0.1:18517","127.0.0.1:"+str(port)).replace("172[.]17","127[.]0")
    conf+=f"""server {{ listen 127.0.0.1:{web}; location /bad/ {{return 503;}} location / {{return 200 'test';}} }}"""
    command=config_test(base,conf)
    p=subprocess.Popen(command,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
    try:
        def fetch(path,ua,host='letsum.app',raw="66.249.66.1"):
            h={"User-Agent":ua,"Host":host,"CF-Ray":"1234567890abcdef-ICN","CF-Connecting-IP":raw,"referer":"https://example.org/hidden-token"}
            try:
                urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:"+str(web)+path,headers=h),timeout=2).read()
            except urllib.error.HTTPError:
                pass
        time.sleep(.3)
        assert p.poll() is None, p.stderr.read()
        for ua,role,path,code in [
            ("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)","bot","/font/k-example.html","200"),
            ("Google-InspectionTool/1.0","inspect","/logos/brands/abc/","200"),
            ("Googlebot-Image/1.0","media","/bad/x","503"),
            ("LETSUM-CrawlCheck/1","probe","/robots.txt","200"),
            ("LETSUM-Origin-Check/1","pulse","/ads.txt","200")
        ]:
            fetch(path+"?token=hidden-token",ua)
            print(role);body=sock.recv(2048)
            assert b"hidden-token" not in body and ua.encode() not in body
            items=meter.parse(body,time.time())
            assert (items[2],items[3],items[4],items[5],items[7],items[-1])==(role,"127.0.0.1",True,"66.249.66.1" if role in ("inspect","bot","media") else "-",code,path)
        fetch("/","User")
        fetch("/","Googlebot/2.1","type.letsum.app")
        fetch("/","notgooglebotter")
        try:sock.recv(2048);raise AssertionError("unexpected event")
        except socket.timeout:pass
        print("PASS loopback datagrams, classes, exclusions, dropped query/referrer and no IP for probe")
    finally:
        p.terminate()
        p.communicate(timeout=3)
