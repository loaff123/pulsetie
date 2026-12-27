"""Run the same interaction tests on a staged project subpath and the published site."""
import argparse
import csv
import io
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import sys
import tempfile
from threading import Thread
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(Path(__file__).resolve().parent))
from release import WEB, ROOT, get


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


def check(browser,url,w,h,out):
    page=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<=390)
    page.set_default_timeout(10000)
    errors=[]
    seen=set()
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type in ('warning','error') else None)
    page.on('requestfailed',lambda r:errors.append(r.url) if r.failure!='net::ERR_ABORTED' else None)
    page.on('response',lambda r:seen.add(r.url) if r.ok or r.status==304 else errors.append(str(r.status)))
    L=page.locator

    def click(id):
        L('#'+id).click()

    def check_layout():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not page.evaluate("""[...document.querySelectorAll('button,select,input,textarea')].some(
        e=>e.offsetWidth>0 && !(e.textContent.trim() || e.labels?.length || e.getAttribute('aria-label')))""")
        assert L('#plot svg').get_attribute('aria-label')

    def download(id):
        with page.expect_download() as d:
            click(id)
        return d.value.path().read_text()

    def ready(title):
        expect(L('#title')).to_be_visible()
        expect(L('#title')).to_have_text(title)
        check_layout()

    def paste(p):
        L('#data').fill(json.dumps(p))
        click('run')

    def switch(key):
        L('#dataset').select_option(key)

    page.goto(url,wait_until='networkidle')
    for lang,title in [('en','8 matches · 0 shared'),('zh','8 对匹配 · 0 对共有')]:
        ready(title)
        assert L('html').get_attribute('lang').startswith(lang)
        page.evaluate('window.scrollTo(0,0)')
        page.screenshot(path=out/f'{lang}-{w}.png',full_page=True)
        L('#lang').press('Enter')
    L('#next').press('Enter')
    expect(L('#choice')).to_have_value('1')
    click('prev')
    L('#answers button').last.click()
    expect(L('#answer')).to_contain_text('#2')
    expect(L('#choice')).to_have_value('1')
    click('tableTitle')
    assert L('tbody tr').count()==9
    click('exactTitle')
    expect(L('#exact')).to_contain_text('317980045/161')
    assert json.loads(download('save'))==json.loads(get('examples/loop.json'))
    assert json.loads(download('report'))==json.loads(get('evidence/loop-result.json'))
    pairs=list(csv.DictReader(io.StringIO(download('csv'))))
    assert len(pairs)==16 and pairs[0]['a_index']=='4' and pairs[-1]['pattern']=='2'
    switch('irregular')
    ready('8 matches · 8 shared')
    switch('fork')
    ready('5 matches · 4 shared')
    switch('pipe')
    ready('83 matches · 83 shared')
    assert json.loads(download('report'))==json.loads(get('evidence/pipe-result.json'))
    click('edit')
    L('#data').fill('{"bad":')
    click('run')
    expect(L('#error')).to_contain_text('JSON')
    bad=dict(a=[2,1],b=[2],tol=0,ppm=0,query=1,offset=[0,0])
    paste(bad)
    expect(L('#error')).to_contain_text('increasing')
    first=[100*i for i in range(65)]
    huge=dict(a=[0,10000000],b=first+[10000000+x for x in first],
              offset=[0,6400],ppm=1000,tol=0,query=5)
    paste(huge)
    expect(L('#error')).to_contain_text('Too many')
    assert json.loads(L('#data').input_value())==huge
    expect(L('#work')).to_be_hidden()
    page.keyboard.press('Escape')
    assert json.loads(download('save'))==huge
    click('edit')
    L('#data').fill(json.dumps(dict(bad,a=[1])))
    click('paste')
    L('#left').fill('10\n30\n50')
    L('#right').fill('10\n50')
    click('run')
    expect(L('#error')).to_contain_text('clear')
    click('replace')
    L('#query').fill('44')
    click('run')
    ready('2 matches · 2 shared')
    expect(L('#event')).to_contain_text('0.000044')
    switch('loop')
    ready('8 matches · 0 shared')
    switch('custom')
    ready('2 matches · 2 shared')
    click('edit')
    paste(dict(bad,a=[0,86400000000],b=[0,86399999958],ppm=1))
    ready('2 matches · 2 shared')
    expect(L('#exact')).to_contain_text('-7/14400')
    page.reload(wait_until='networkidle')
    ready('8 matches · 0 shared')
    assert all(u.startswith(url) for u in seen)
    assert {url+x for x in ('style.css','samples.mjs','inspect.mjs','app.mjs','data.mjs')}<=seen
    assert not errors,errors
    print('PASS',w,h,'languages, layout, keys, hidden alias, columns, rejection, recovery, downloads',flush=True)
    page.close()


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('output',type=Path)
    ap.add_argument('--live',action='store_true')
    args=ap.parse_args()
    args.output.mkdir(parents=True,exist_ok=False)
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        if args.live:
            url='https://loaff123.github.io/pulsetie/'
        else:
            stage=Path(temp)/'pulsetie'
            stage.mkdir()
            for f in WEB:
                shutil.copyfile(ROOT/f,stage/f)
            srv=ThreadingHTTPServer(('127.0.0.1',0),lambda *a:Quiet(*a,directory=temp))
            Thread(target=srv.serve_forever,daemon=True).start()
            url=f'http://127.0.0.1:{srv.server_port}/pulsetie/'
        for f in WEB:
            if f!='.nojekyll':
                with urlopen(url+('' if f=='index.html' else f),timeout=25) as r:
                    assert r.read()==get(f),f
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        print(url,browser.version,flush=True)
        for w,h in [(1366,900),(390,844),(320,720),(768,1024)]:
            check(browser,url,w,h,args.output)
        browser.close()
        if not args.live:
            srv.shutdown()
            srv.server_close()


if __name__=='__main__':
    main()
