#!/usr/bin/env python3
"""LETSUM original server events. IP and request identifiers never leave memory."""
import argparse
import collections
import datetime as dt
import fcntl
import ipaddress
import json
import os
from pathlib import Path
import re
import resource
import socket
import stat
import subprocess
import sys
import tempfile
import time
import urllib.request
import xml.etree.ElementTree as ET

BIND = ("172.17.0.1", 18517)
SITE = Path("/volume1/docker/letsum")
HOME = Path(__file__).resolve().parent
ROOT = HOME / "run"
GOOGLE = "https://developers.google.com/static/crawling/ipranges/common-crawlers.json"
KST = dt.timezone(dt.timedelta(hours=9))
VALID = re.compile(r"/[A-Za-z0-9._/-]{0,180}$")
DETAIL = re.compile(r"/(?:font/[A-Za-z0-9_-]+[.]html|(?:logos|mascots)/brands/[A-Za-z0-9_-]+/)$")
CODES = ("200", "2xx-other", "3xx", "4xx", "5xx")
GROUPS = ("googlebot", "media", "inspection", "unconfirmed")
FRESH = 86400
RETENTION = 100

def day(epoch):
    return dt.datetime.fromtimestamp(epoch, KST).date()

def read(path, fallback):
    if not path.exists():
        return fallback
    return json.loads(path.read_text(encoding="utf-8"))

def store(path, obj):
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as tmp:
        json.dump(obj, tmp, ensure_ascii=False, sort_keys=True, separators=(",",":"))
        tmp.flush()
        os.fsync(tmp.fileno())
    os.replace(tmp.name, path)

def folder(p):
    p.mkdir(mode=0o700, exist_ok=True)
    m = p.lstat()
    if not stat.S_ISDIR(m.st_mode) or m.st_uid != os.geteuid() or m.st_mode & 0o077:
        raise PermissionError

def docker_peer(name):
    result = subprocess.run(
        ["/usr/local/bin/docker", "--host", "unix:///var/run/docker.sock",
         "inspect","--type","container","--format","{{.Name}} {{.State.Running}} {{.NetworkSettings.Gateway}} {{.NetworkSettings.IPAddress}}", name],
        timeout=6, check=True, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        env={"PATH":"/usr/local/bin:/usr/bin:/bin","LC_ALL":"C"})
    values = result.stdout.decode().strip().split()
    if len(values)!=4 or values[:3]!=["/"+name,"true",BIND[0]] or ipaddress.ip_address(values[3]) not in ipaddress.ip_network("172.17.0.0/16"):
        raise RuntimeError("unexpected network")
    return values[3]

def peers():
    web, tunnel = docker_peer("letsum-web"), docker_peer("cloudflared")
    if len({web, tunnel, BIND[0]})!=3:
        raise RuntimeError("wrong topology")
    return web, tunnel

def parse_ranges(raw):
    ranges = []
    for p in json.loads(raw)["prefixes"]:
        net=ipaddress.ip_network(p.get("ipv4Prefix") or p["ipv6Prefix"])
        if not net.is_global or net.prefixlen < (12 if net.version==4 else 28):
            raise ValueError("unexpected network size")
        ranges.append(net)
    if {r.version for r in ranges}!={4,6} or not 2<=len(ranges)<=5000:
        raise ValueError("incomplete networks")
    return tuple(ranges)

def networks():
    with urllib.request.urlopen(GOOGLE, timeout=7) as r:
        if r.status != 200 or r.geturl()!=GOOGLE:
            raise ValueError("bad source")
        return parse_ranges(r.read(1<<20))

def client(v4, v6):
    address=ipaddress.ip_address(v4)
    # Cloudflare's Pseudo IPv4 "Overwrite Headers" mode.
    if address.version==4 and address in ipaddress.ip_network("240.0.0.0/4"):
        address=ipaddress.IPv6Address(v6)
    return address

def catalog():
    data=read(SITE / "tools/state/detail_first_listed.json",{})
    groups={}
    dates={}
    for tag in ET.parse(SITE / "html/sitemap.xml").findall("./{*}url/{*}loc"):
        if not tag.text or not tag.text.startswith("https://letsum.app/"):
            continue
        path=tag.text[len("https://letsum.app"):]
        if not VALID.fullmatch(path) or ".." in path or "//" in path:
            continue
        if DETAIL.fullmatch(path):
            groups[path] = path.split("/")[1]
            if path in data:
                dates[path]=dt.date.fromisoformat(data[path])
        else:
            groups[path]="catalog"
    if not groups:
        raise ValueError("empty sitemap")
    return groups, dates

def category(path,groups):
    if path in groups:
        return groups[path]
    if path in ("/robots.txt","/sitemap.xml","/sitemap-fonts.xml","/sitemap-recent.xml"):
        return "discovery"
    if path.endswith((".js",".css",".json",".webp",".png",".jpg",".gif",".svg",".woff2",".ttf",".jpeg",".ico")):
        return "resource"
    return "other"

def parse(packet,now):
    body=packet.decode("ascii").partition("lscrawl: LS1|")[2]
    t,reqid,kind,peer,ray,v4,v6,status,duration,method,path=body.split("|")
    if (not re.fullmatch(r"[0-9]{10}[.][0-9]{3}", t) or abs(now-float(t))>30
        or not re.fullmatch(r"[a-f0-9]{32}",reqid)
        or kind not in ("bot","media","inspect","pulse","probe") or ray not in ("0","1")
        or not re.fullmatch(r"[2-5][0-9]{2}",status)
        or not re.fullmatch(r"[0-9]{1,7}[.][0-9]{3}",duration)
        or method not in ("GET","HEAD") or not (path=="-" or VALID.fullmatch(path))
        or ".." in path or "//" in path):
        raise ValueError("bad event")
    return (float(t),reqid,kind,peer,ray=="1",v4,v6,status,round(float(duration)*1000),method,path)

def add(target,key,n=1):
    target[key]=target.get(key,0)+n

def counters(status):
    return status if status=="200" else "2xx-other" if status[0]=="2" else status[0]+"xx"

def empty(date):
    return {"day":str(date),"sources":{},"detail_200":{},"first_200":[],"errors":{},
            "published_after_start_days":[],"pulses":0,"minutes":0}

class Meter:
    def __init__(self,root,web,tunnel,groups,dates,now):
        self.root,self.web,self.tunnel=root,web,tunnel
        self.groups,self.dates=groups,dates
        self.prefixes=()
        self.loaded=0
        self.recent=collections.OrderedDict()
        self.history=read(root/"seen.json",{"start":int(now),"first":{}})
        self.observations={}
        self.status={"started":int(now),"last_pulse":0,"last_probe":0,
                     "last_googlebot":0,"discarded":0,"gateway_probe":"none",
                     "range_refresh":"pending","catalog":"ok"}
        self.dirty=False

    def refresh(self,now):
        try:
            self.prefixes=networks()
            self.loaded=int(now)
            self.status["range_refresh"]="ok"
            return now+43200
        except Exception:
            self.status["range_refresh"]="retry"
            return now+900

    def events(self,date):
        if date not in self.observations:
            self.observations[date]=read(self.root/(str(date)+".json"),empty(date))
        return self.observations[date]

    def consume(self,packet,address,now):
        if address!=self.web or len(packet)>1024:
            return
        try:
            t,rid,kind,peer,ray,v4,v6,status,ms,method,path=parse(packet,now)
        except (ValueError,UnicodeError):
            add(self.status,"discarded")
            return
        while self.recent and (len(self.recent)>4096 or next(iter(self.recent.values()))<now-70):
            self.recent.popitem(last=False)
        if rid in self.recent:
            return
        self.recent[rid]=now
        date=day(t)
        obs=self.events(date)
        route="tunnel" if peer==self.tunnel else "gateway" if peer==BIND[0] else "unknown"
        if kind=="pulse":
            if path=="/ads.txt" and peer==BIND[0] and not ray and status=="200" and method=="GET":
                self.status["last_pulse"]=int(t)
                add(obs,"pulses")
                self.dirty=True
            return
        if kind=="probe":
            if ray and path=="/robots.txt" and method=="GET":
                self.status.update(last_probe=int(t),gateway_probe=route)
                self.dirty=True
            return
        valid=False
        if ray and route!="unknown" and 0<=now-self.loaded<FRESH:
            try:
                addr=client(v4,v6)
                valid=any(addr in n for n in self.prefixes)
            except ValueError:
                pass
        group={"bot":"googlebot","media":"media","inspect":"inspection"}[kind] if valid else "unconfirmed"
        row=obs["sources"].setdefault(group,{"codes":{},"groups":{},"peer":{},"ms":0,"count":0,"methods":{}})
        code=counters(status)
        page=category(path,self.groups)
        add(row["codes"],code)
        add(row["groups"].setdefault(page,{}),code)
        add(row["peer"],route)
        add(row["methods"],method)
        add(row,"ms",ms)
        add(row,"count")
        self.dirty=True
        if group!="googlebot":
            return
        self.status["last_googlebot"]=int(t)
        if status[0] in "45":
            add(obs["errors"].setdefault(path if path in self.groups else "other",{}),status)
        if page not in {"font","logos","mascots"} or status!="200" or method!="GET":
            return
        add(obs["detail_200"],path)
        if path not in self.history["first"]:
            self.history["first"][path]=str(date)
            obs["first_200"].append(path)
            listed=self.dates.get(path)
            if listed is not None and day(self.history["start"]) < listed <= date:
                obs["published_after_start_days"].append((date-listed).days)

    def save(self,now,minute=False):
        date=day(now)
        if minute:
            row=self.events(date)
            minute_id=int(now//60)
            if row.get('minute_id')!=minute_id:
                row['minute_id']=minute_id
                add(row,'minutes')
                self.dirty=True
        if self.dirty or not (self.root/"seen.json").exists():
            for d,row in list(self.observations.items()):
                store(self.root/(str(d)+".json"),row)
                if d<date:
                    del self.observations[d]
            if len(self.history["first"])!=self.history.get("total"):
                self.history["total"]=len(self.history["first"])
                store(self.root/"seen.json",self.history)
            self.dirty=False
        self.status.update(tick=int(now),range_count=len(self.prefixes),ranges_at=self.loaded,
                           pages=len(self.groups),dated=len(self.dates))
        store(self.root/"status.json",self.status)

def status(now):
    data=read(ROOT/"status.json",{})
    data["active"]=0<=now-data.get("tick",0)<160
    data["ranges_valid"]=0<=now-data.get("ranges_at",0)<FRESH and bool(data.get("range_count"))
    data["receiving"]=0<=now-data.get("last_pulse",0)<360
    return data

def report(n,now):
    rows=[]
    days=collections.Counter()
    reached=set()
    for offset in reversed(range(n)):
        date=day(now)-dt.timedelta(days=offset)
        record=read(ROOT/(str(date)+".json"),None)
        if not record:
            rows.append({"day":str(date),"status":"no observation"})
            continue
        item={"day":str(date),"pulses":record["pulses"],"minutes":record["minutes"],
              "unique_detail_get_200":len(record["detail_200"]),"first_observed_get_200":len(record["first_200"]),
              "first_examples":record["first_200"][:8],"errors":list(record["errors"].items())[:12],
              "sources":record["sources"]}
        days.update(record["published_after_start_days"])
        reached.update(record["detail_200"])
        rows.append(item)
    return {"timezone":"Asia/Seoul","service":status(now),"days":rows,
            "first_observed_delay_days_since_listing":dict(days),
            "unique_detail_get_200":len(reached)}

def serve():
    with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as sock:
        sock.bind(BIND)
        sock.settimeout(2)
        meter=Meter(ROOT,*peers(),*catalog(),time.time())
        now=time.time()
        meter.save(now)
        refresh=meter.refresh(now)
        meter.save(time.time(),True)
        flush=now+15
        next_minute=now+60
        next_catalog=now+900
        next_purge=now
        while not (HOME/"DISABLED").exists():
            try:
                payload,sender=sock.recvfrom(2048)
                meter.consume(payload,sender[0],time.time())
                del payload,sender
            except socket.timeout:
                pass
            now=time.time()
            if now>=refresh:
                refresh=meter.refresh(now)
            if now>=next_catalog:
                try:
                    meter.groups,meter.dates=catalog()
                    meter.status["catalog"]="ok"
                except Exception:
                    meter.status["catalog"]="retry"
                next_catalog=now+900
            if now>=next_purge:
                for p in ROOT.glob("????-??-??.json"):
                    if re.fullmatch(r"\d{4}-\d{2}-\d{2}.json",p.name) and p.stem<str(day(now)-dt.timedelta(days=RETENTION)):
                        p.unlink()
                next_purge=now+86400
            if now>=next_minute or (meter.dirty and now>=flush):
                meter.save(now,now>=next_minute)
                flush=now+15
                if now>=next_minute:
                    next_minute=now+60
        meter.save(time.time())

def main():
    parser=argparse.ArgumentParser()
    sub=parser.add_mutually_exclusive_group(required=True)
    for flag in ("preflight","running","run","status","report"):
        sub.add_argument("--"+flag,action="store_true")
    parser.add_argument("--days",type=int,default=7,choices=range(1,RETENTION+1))
    opts=parser.parse_args()
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE,(0,0))
    if opts.preflight:
        peers()
        groups,dates=catalog()
        print(json.dumps({"peers":"ok","pages":len(groups),"dated":len(dates),"ranges":len(networks())}))
        return 0
    if opts.report or opts.status:
        print(json.dumps(report(opts.days,time.time()) if opts.report else status(time.time()),ensure_ascii=False))
        return 0
    folder(ROOT)
    with (ROOT/"lock").open("a") as lock:
        try:
            fcntl.flock(lock.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            return 0 if opts.running else 3
        if opts.running:
            return 1
        serve()
    return 0

if __name__=="__main__":
    try:
        sys.exit(main())
    except Exception as err:
        # Do not log received data, raw IPs, request headers or exceptions containing them.
        print("meter unavailable: "+type(err).__name__,file=sys.stderr)
        sys.exit(2)
