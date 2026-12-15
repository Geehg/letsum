"""Offline event, privacy, retention and classification checks."""
import tempfile,json,unittest
from pathlib import Path
from unittest.mock import patch
import datetime as dt
import meter as m

NOW=1797333000
WEB="172.17.0.42"
TUNNEL="172.17.0.45"
IP="66.249.66.1"
IP6="2001:4860:4801:1::4"
PAGES={"/font/a.html":"font","/logos/brands/example/":"logos","/mascots/brands/abc/":"mascots","/new.html":"catalog"}
PAYLOAD=json.dumps({"prefixes":[{"ipv4Prefix":"66.249.66.0/24"},{"ipv6Prefix":"2001:4860:4801:1::/64"}]})

def event(i=1,when=NOW,kind="bot",peer=TUNNEL,ray=1,v4=IP,v6="-",status=200,method="GET",path="/font/a.html"):
    return f"<190>Dec 15 17:22:01 lscrawl: LS1|{when}.123|{i:032x}|{kind}|{peer}|{ray}|{v4}|{v6}|{status}|0.012|{method}|{path}".encode()

class TestMeter(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent)
        self.addCleanup(tmp.cleanup)
        self.path=Path(tmp.name)
        patcher=patch.object(m,'ROOT',self.path)
        patcher.start();self.addCleanup(patcher.stop)
        self.meter=self.start(NOW)
        self.stats=lambda:self.meter.events(m.day(NOW))

    def start(self,now):
        meter=m.Meter(self.path,WEB,TUNNEL,PAGES,{path:m.day(NOW) for path in PAGES},now)
        meter.prefixes=m.parse_ranges(PAYLOAD);meter.loaded=now
        return meter

    def test_classes(self):
        cases=[{},dict(kind="inspect"),dict(kind="media"),dict(v4="127.0.0.1"),
               dict(v4="241.23.1.2",v6=IP6),dict(peer=m.BIND[0],v4=IP6),
               dict(v4="192.0.2.1",v6=IP6),dict(peer="172.17.0.3"),dict(ray=0)]
        for i,case in enumerate(cases):self.meter.consume(event(i,**case),WEB,NOW)
        row=self.stats()
        self.assertEqual({k:r["count"] for k,r in row["sources"].items()},
                         dict(inspection=1,media=1,googlebot=3,unconfirmed=4))
        self.assertEqual(row["sources"]["googlebot"]["peer"],{"tunnel":2,"gateway":1})
        self.assertEqual(row["first_200"],["/font/a.html"])

    def test_freshness(self):
        with patch.object(m,"networks",side_effect=TimeoutError):
            self.assertEqual(self.meter.refresh(NOW),NOW+900)
        now=NOW+86400
        self.meter.consume(event(1,now),WEB,now)
        self.assertIn("unconfirmed",self.meter.events(m.day(now))["sources"])
        with patch.object(m,"networks",return_value=m.parse_ranges(PAYLOAD)):
            self.assertEqual(self.meter.refresh(now),now+43200)
        self.meter.consume(event(2,now),WEB,now)
        self.assertIn("googlebot",self.meter.events(m.day(now))["sources"])

    def test_bad_networks(self):
        for network in ('0.0.0.0/0','10.0.0.0/24','66.249.66.1/24','bad'):
            with self.assertRaises(ValueError):
                m.parse_ranges(PAYLOAD.replace('66.249.66.0/24',network))

    def test_code_buckets(self):
        for i,code in enumerate([200,204,301,304,403,404,502]):
            self.meter.consume(event(i,status=code),WEB,NOW)
        self.assertEqual(self.stats()["sources"]["googlebot"]["groups"]["font"],
                         {"200":1,"2xx-other":1,"3xx":2,"4xx":2,"5xx":1})
        self.assertEqual(self.stats()["errors"]["/font/a.html"],{"403":1,"404":1,"502":1})

    def test_routing(self):
        for i,path in enumerate([*PAGES,"/sitemap.xml","/robots.txt","/uri.js","/unrecognised"]):
            self.meter.consume(event(i,path=path),WEB,NOW)
        self.assertEqual(len(self.stats()["first_200"]),3)
        self.assertEqual(self.stats()["sources"]["googlebot"]["groups"]["discovery"]["200"],2)

    def test_duplicate_or_invalid(self):
        self.meter.consume(event(),TUNNEL,NOW)
        self.meter.consume(event(when=NOW-32),WEB,NOW)
        self.meter.consume(b'invalid',WEB,NOW)
        self.meter.consume(event(path="/font/a.html?query=secret"),WEB,NOW)
        self.meter.consume(event(path="/admin/../font/a.html"),WEB,NOW)
        self.meter.consume(event(),WEB,NOW)
        self.meter.consume(event(),WEB,NOW)
        self.assertEqual(self.stats()["sources"]["googlebot"]["count"],1)
        self.assertEqual(self.meter.status["discarded"],4)

    def test_nopersist(self):
        for i,case in enumerate([{},dict(v4=IP6),dict(v4="badIP"),dict(path="/user_secret",status=403)]):
            self.meter.consume(event(i,**case),WEB,NOW)
        self.meter.save(NOW,True)
        self.assertEqual(m.status(NOW)["ranges_valid"],True)
        for p in self.path.glob("*"):
            raw=p.read_bytes()
            for text in [IP,IP6,WEB,TUNNEL,"badIP","user_secret",f"{1:032x}"]:
                self.assertNotIn(text.encode(),raw)

    def test_pulse_probe(self):
        self.meter.consume(event(1,kind="probe",path="/robots.txt",v4="-"),WEB,NOW)
        self.meter.consume(event(2,kind="pulse",path="/ads.txt",peer=m.BIND[0],ray=0,v4="-"),WEB,NOW)
        self.meter.save(NOW,True)
        self.assertEqual(self.stats()["sources"],{})
        self.assertTrue(m.status(NOW)["receiving"])
        self.assertFalse(m.status(NOW+365)["receiving"])
        self.assertEqual(m.status(NOW)["gateway_probe"],"tunnel")

    def test_durable(self):
        self.meter.consume(event(method='HEAD'),WEB,NOW)
        self.assertEqual(self.stats()["first_200"],[])
        self.meter.consume(event(2),WEB,NOW)
        self.meter.save(NOW,True)
        now=NOW+2*86400
        self.meter=self.start(now)
        self.meter.dates["/logos/brands/example/"]=m.day(NOW)+dt.timedelta(days=1)
        self.meter.consume(event(3,now),WEB,now)
        self.meter.consume(event(4,now,path="/logos/brands/example/"),WEB,now)
        self.meter.save(now,True)
        report=m.report(3,now)
        self.assertEqual(report["first_observed_delay_days_since_listing"],{1:1})
        self.assertEqual(report["days"][1]["status"],"no observation")
        self.assertEqual(report["days"][2]["first_observed_get_200"],1)
        self.assertEqual(report["unique_detail_get_200"],2)

if __name__=="__main__":unittest.main()
