#!/usr/bin/env python3
"""Refreshes the PAK_ECO_DB data files that a script may fetch by itself: World Bank, IMF and Pakistan Bureau of Statistics.
   python3 refresh.py DATA_DIR [worldbank] [neighbours] [prices] [imf] [rates]
The Pakistan Stock Exchange is left out on purpose: its terms forbid automated collection and republishing.
Writes only files whose content changed and prints one line for each source. A source that fails leaves its files as they were."""
import sys, re, io, time, json, subprocess, tempfile, os, traceback
from datetime import datetime, timedelta, timezone
from pathlib import Path
import pandas as pd, requests
D = Path(sys.argv[1]); only = sys.argv[2:]
NOW = datetime.now(timezone(timedelta(hours=5)))
H = requests.Session(); H.headers['User-Agent'] = 'Mozilla/5.0 (compatible; economic-research-script)'
changed, notes = [], []

def get(u, **k):
    for n in range(3):
        try:
            r = H.get(u, timeout=60, **k)
            if r.status_code == 200: return r
            if 400 <= r.status_code < 500 and r.status_code != 429: break
        except requests.RequestException: pass
        time.sleep(3 * (n + 1))
def rd(n): return pd.read_csv(D / f'{n}.csv')
def out(d, n):
    t = d.to_csv(index=False); p = D / f'{n}.csv'
    if not p.exists() or p.read_text() != t: p.write_text(t); changed.append(n)
CACHE = {}
def load(codes):
    """Many World Bank series in one request."""
    codes = sorted(set(codes))
    for i in range(0, len(codes), 20):
        part = codes[i:i + 20]; page = pages = 1
        while page <= pages:
            r = get('https://api.worldbank.org/v2/country/PAK/indicator/' + ';'.join(part), params={'source': 2, 'format': 'json', 'per_page': 2000, 'page': page})
            j = r.json() if r else []
            if len(j) < 2: raise ValueError('World Bank did not answer')
            pages = j[0]['pages']; page += 1
            for x in j[1] or []:
                if x['value'] is not None: CACHE.setdefault(x['indicator']['id'], {})[int(x['date'])] = x['value']
def wb(code): return CACHE.get(code, {})

def worldbank():
    load(re.findall(r"'([A-Z]{2}\.[A-Z0-9.]+)'", Path(__file__).read_text()))
    m = dict(gdp_growth='NY.GDP.MKTP.KD.ZG', cpi='FP.CPI.TOTL.ZG', gdp_usd_bn='NY.GDP.MKTP.CD', agriculture='NV.AGR.TOTL.ZS', industry='NV.IND.TOTL.ZS',
             services='NV.SRV.TOTL.ZS', exports='NE.EXP.GNFS.ZS', imports='NE.IMP.GNFS.ZS', investment='NE.GDI.TOTL.ZS', remittances_usd_bn='BX.TRF.PWKR.CD.DT')
    s = {k: wb(c) for k, c in m.items()}
    assert all(len(v) > 20 for v in s.values()), 'World Bank answered with gaps'
    out(pd.DataFrame([{'year': y, 'gdp_growth': round(v, 2)} for y, v in sorted(s['gdp_growth'].items())]), 'growth_long')
    rows = []
    for y in sorted(y for y in s['gdp_growth'] if y >= 2000 and all(y in v for v in s.values())):
        r = {'year': y}
        for k, v in s.items(): r[k] = round(v[y] / 1e9, 2) if k.endswith('_bn') else round(v[y], 3 if k in ('gdp_growth', 'cpi') else 2)
        r['remittances_pct_gdp'] = round(100 * s['remittances_usd_bn'][y] / s['gdp_usd_bn'][y], 2); rows.append(r)
    out(pd.DataFrame(rows), 'macro_annual')
    c = dict(broad_money='FM.LBL.BMNY.GD.ZS', money_growth='FM.LBL.BMNY.ZG', private_credit='FS.AST.PRVT.GD.ZS', government_credit='FS.AST.CGOV.GD.ZS',
             bad_loans='FB.AST.NPER.ZS', reserve_months='FI.RES.TOTL.MO', gdp_rs_bn='NY.GDP.MKTP.CN', education='SE.XPD.TOTL.GD.ZS', health='SH.XPD.GHED.GD.ZS', military='MS.MIL.XPND.GD.ZS')
    s = {k: wb(v) for k, v in c.items()}
    assert len(s['broad_money']) > 40 and len(s['gdp_rs_bn']) > 40, 'World Bank answered with gaps'
    f = lambda k, y: '' if y not in s[k] else round(s[k][y] / 1e9, 1) if k == 'gdp_rs_bn' else round(s[k][y], 2)
    out(pd.DataFrame([{'year': y, **{k: f(k, y) for k in c}} for y in range(1970, max(s['gdp_rs_bn']) + 1)]), 'money_yearly')
    c = dict(market_value_pct='CM.MKT.LCAP.GD.ZS', index_change='CM.MKT.INDX.ZG', current_account_usd_bn='BN.CAB.XOKA.CD', fdi_usd_bn='BX.KLT.DINV.CD.WD', shares_usd_bn='BX.PEF.TOTL.CD.WD', external_debt_usd_bn='DT.DOD.DECT.CD',
             factory_growth='NV.IND.MANF.KD.ZG', internet='IT.NET.USER.ZS', mobile='IT.CEL.SETS.P2', it_exports_usd_bn='BX.GSR.CCIS.CD')
    s2 = {k: wb(v) for k, v in c.items()}
    assert all(len(v) > 10 for v in s2.values()), [k for k, v in s2.items() if len(v) <= 10]
    f = lambda k, y: '' if y not in s2[k] else round(s2[k][y] / (1e9 if k.endswith('_bn') else 1), 2)
    out(pd.DataFrame([{'year': y, **{k: f(k, y) for k in c}} for y in range(1990, max(s['gdp_rs_bn']) + 1)]), 'world_bank_more')
    codes = {'people': {'Life expectancy': 'SP.DYN.LE00.IN', 'Children dying before age five': 'SH.DYN.MORT', 'Mothers dying in childbirth': 'SH.STA.MMRT', 'Births attended by skilled staff': 'SH.STA.BRTC.ZS',
        'Children under five who are stunted': 'SH.STA.STNT.ZS', 'People who are undernourished': 'SN.ITK.DEFC.ZS', 'Literacy, ages 15 to 24': 'SE.ADT.1524.LT.ZS', 'Finish lower secondary school': 'SE.SEC.CMPT.LO.ZS',
        'Women’s workforce rate as a share of men’s': 'SL.TLF.CACT.FM.ZS', 'People with electricity': 'EG.ELC.ACCS.ZS', 'People with clean cooking fuel': 'EG.CFT.ACCS.ZS',
        'People with basic drinking water': 'SH.H2O.BASW.ZS', 'People with basic sanitation': 'SH.STA.BASS.ZS', 'People using the internet': 'IT.NET.USER.ZS'},
      'more_measures': {'Population': 'SP.POP.TOTL', 'People living in towns and cities': 'SP.URB.TOTL.IN.ZS', 'Townspeople living in slums': 'EN.POP.SLUM.UR.ZS', 'Births per woman': 'SP.DYN.TFRT.IN',
        'Adults with a bank or mobile money account': 'FX.OWN.TOTL.ZS', 'Women with a bank or mobile money account': 'FX.OWN.TOTL.FE.ZS', 'Fresh water used, against what is available': 'ER.H2O.FWST.ZS',
        'Fresh water per person': 'ER.H2O.INTR.PC', 'Land under forest': 'AG.LND.FRST.ZS', 'Grain harvest': 'AG.YLD.CREL.KG', 'Fertiliser use': 'AG.CON.FERT.ZS',
        'Research spending': 'GB.XPD.RSDV.GD.ZS', 'Military spending': 'MS.MIL.XPND.GD.ZS', 'Air passengers': 'IS.AIR.PSGR', 'Rail travel': 'IS.RRS.PASG.KM'}}
    for n, cc in codes.items():
        d = rd(n).set_index('measure', drop=False).astype({'first_value': float, 'latest_value': float})
        for name, code in cc.items():
            v = wb(code); q = 1e6 if name in ('Population', 'Air passengers') else 1e3 if name == 'Rail travel' else 1; dp = 1 if n == 'people' else 2
            fy, ly = int(d.loc[name, 'first_year']), int(d.loc[name, 'latest_year'])
            # both ends come from the same edition, so a revision cannot fake a change
            if v and fy in v and max(v) >= ly:
                d.loc[name, ['first_value', 'latest_year', 'latest_value']] = [round(v[fy] / q, dp), max(v), round(v[max(v)] / q, dp)]
        d['latest_year'] = d.latest_year.astype(int); out(d, n)
    notes.append(f"World Bank: series to {max(s['gdp_rs_bn'])}")

def neighbours():
    """Investment as a share of GDP in four countries."""
    n = {'PAK': 'pakistan', 'IND': 'india', 'BGD': 'bangladesh', 'LKA': 'sri_lanka'}
    r = get('https://api.worldbank.org/v2/country/' + ';'.join(n) + '/indicator/NE.GDI.TOTL.ZS', params={'format': 'json', 'date': f'2000:{NOW.year}', 'per_page': 500}); t = {}
    for x in r.json()[1]:
        if x['value'] is not None: t.setdefault(int(x['date']), {})[n[x['countryiso3code']]] = round(x['value'], 1)
    assert len(t) > 20 and all('pakistan' in v for v in t.values()), 'World Bank answered with gaps'
    out(pd.DataFrame([{'year': y, **{k: t[y].get(k, '') for k in n.values()}} for y in sorted(t)]), 'neighbour_investment')

def prices():
    for back in range(0, 4):
        d = (NOW.replace(day=1) - timedelta(days=1 + 0)).replace(day=1)
        for _ in range(back): d = (d - timedelta(days=1)).replace(day=1)
        r = get(f"https://www.pbs.gov.pk/wp-content/uploads/2020/07/Monthly-Review-{d.strftime('%B%Y')}.pdf")
        if r and r.content[:4] == b'%PDF': break
    else: raise ValueError('no monthly price review found')
    with tempfile.NamedTemporaryFile(suffix='.pdf') as f:
        f.write(r.content); f.flush(); t = subprocess.run(['pdftotext', '-layout', f.name, '-'], capture_output=True, text=True).stdout
    M = {m: i + 1 for i, m in enumerate('Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split())}
    a, b = t.index('Table 1.a'), t.index('Table 1.b'); c = t.index('Table 1.1', b)
    row = lambda x: {f'20{y}-{M[m[:3]]:02d}': float(v) for m, y, v in re.findall(r'^\s*([A-Z][a-z]{2,4})-(\d\d)\s+(-?\d+\.\d)', x, re.M)}
    head, core = row(t[a:b]), row(t[b:c]); last = max(head); assert len(head) > 12 and last == d.strftime('%Y-%m'), 'price table not read'
    m = rd('monthly').set_index('month', drop=False); before = set(m.index[m.inflation.notna()])
    for k, v in head.items():
        if k not in m.index: m.loc[k, 'month'] = k
        if k not in before or k > '2025-02': m.loc[k, 'inflation'] = v
    out(m.sort_index(), 'monthly')
    exact = float(re.search(r'CPI \(National\)\s+\S+\s+\S+\s+\S+\s+(\S+)', t)[1]); assert abs(exact - head[last]) < .06, 'price tables disagree'
    prev = f'{int(last[:4]) - 1}{last[4:]}'; q = rd('kpis').set_index('id', drop=False); lab = lambda k: datetime.strptime(k, '%Y-%m').strftime('%b %Y')
    q.loc['cpi', ['value', 'previous', 'change', 'period', 'compared_with', 'source']] = [head[last], head[prev], round(head[last] - head[prev], 1), lab(last), lab(prev), 'Pakistan Bureau of Statistics']
    p2 = sorted(core)[-2]; q.loc['core_urban', ['value', 'previous', 'change', 'period', 'compared_with', 'source']] = [core[last], core[p2], round(core[last] - core[p2], 1), lab(last), lab(p2), 'Pakistan Bureau of Statistics']
    out(q, 'kpis')
    seg = t[t.index('Table 1: Consumer Price Index (National)'):t.index('Urban Consumer Price Index (UCPI)')]
    pick = {'Non-perishable food': 'Non-perishable Food', 'Perishable food': r'(?<!-)Perishable Food', 'Alcohol and tobacco': 'Alcoholic Bev', 'Clothing': 'Clothing', 'Housing and utilities': r'\n4\.', 'Furnishings': r'\n5\.', 'Health': r'6\.\s+Health', 'Transport': r'7\.\s+Transport', 'Communication': 'Communication', 'Recreation': 'Recreation', 'Education': r'10\.\s+Education', 'Restaurants and hotels': 'Restaurants'}
    rows = []
    for n, p in pick.items():
        x = re.search(p + r'[^\n]*', seg)[0]; v = [float(z) for z in re.findall(r'-?\d+\.\d\d', x)]; assert len(v) >= 6, n
        rows.append({'category': n, 'inflation': round(v[-3], 1)})
    out(pd.DataFrame(rows).sort_values('inflation', ascending=False), 'inflation_by_category')
    notes.append(f'Bureau of Statistics: prices to {lab(last)}')

def imf():
    n = {'NGDP_RPCH': 'growth', 'PCPIPCH': 'inflation', 'BCA_NGDPD': 'current_account', 'LUR': 'unemployment'}; s = {}; why = []
    def ask(u):
        try: r = H.get(u, timeout=60)
        except requests.RequestException as e: why.append(type(e).__name__); return
        if r.status_code == 200: return r
        why.append(str(r.status_code))
    for code, name in n.items():
        r = ask(f'https://www.imf.org/external/datamapper/api/v1/{code}/PAK')
        if not r: s = {}; break
        s[name] = {y: v for y, v in r.json()['values'].get(code, {}).get('PAK', {}).items() if v is not None}
    if not s:  # the IMF's data service carries the same outlook
        r = ask('https://api.imf.org/external/sdmx/2.1/data/IMF.RES,WEO/PAK.' + '+'.join(n) + '.A?startPeriod=2000')
        if not r: notes.append(f"IMF: not reachable ({', '.join(why)}), last outlook kept"); return
        for head, body in re.findall(r'<(?:\w+:)?Series\b([^>]*)>(.*?)</(?:\w+:)?Series>', r.text, re.S):
            code = re.search(r'\bINDICATOR="(\w+)"', head)
            if code and code[1] in n: s[n[code[1]]] = {y: float(v) for o in re.findall(r'<(?:\w+:)?Obs\b([^>]*)', body) for y, v in [(re.search(r'TIME_PERIOD="(\d{4})"', o)[1], (re.search(r'OBS_VALUE="([^"]+)"', o) or [0, 'nan'])[1])] if v.lower() != 'nan'}
        assert len(s) == 4, 'IMF data service answered in another form'
    assert len(s['growth']) > 20 and str(NOW.year) in s['growth'], 'IMF answered with gaps'
    ys = sorted({y for x in s.values() for y in x if y >= '2000'})
    out(pd.DataFrame([{'year': int(y), **{k: x.get(y, '') for k, x in s.items()}} for y in ys]), 'imf_outlook'); notes.append(f'IMF: outlook to {ys[-1]}')

def rates():
    """Carries the latest State Bank decision in rate_decisions.csv into the monthly series and the headline figures."""
    r = rd('rate_decisions').sort_values('date'); m = rd('monthly').set_index('month', drop=False); by = {d[:7]: v for d, v in zip(r.date, r.rate)}; now = None
    for k in m.index:
        now = by.get(k, now)
        if k > '2024-09' and now is not None: m.loc[k, 'policy_rate'] = now
    out(m, 'monthly')
    q = rd('kpis').set_index('id', drop=False); d = datetime.strptime(r.date.iloc[-1], '%Y-%m-%d'); q.loc['policy', ['value', 'period']] = [float(r.rate.iloc[-1]), d.strftime('%-d %b %Y')]; out(q, 'kpis')

for f in (worldbank, neighbours, prices, imf, rates):
    if only and f.__name__ not in only: continue
    try: f()
    except Exception as e: notes.append(f'{f.__name__}: FAILED, files left as they were ({type(e).__name__}: {e})'); traceback.print_exc()
print('\n'.join(notes)); print('changed:', ' '.join(dict.fromkeys(changed)) or 'nothing')
stamp = {'checked': NOW.strftime('%-d %B %Y'), 'notes': notes, 'changed': list(dict.fromkeys(changed))}
(D / 'last_update.json').write_text(json.dumps(stamp, indent=1))
if any('FAILED' in n for n in notes): print('::warning::' + ' | '.join(n for n in notes if 'FAILED' in n))
