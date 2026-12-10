"""Rebuild offline data from the author's original workbooks, without modifying them."""
import argparse
import json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import pandas as pd

OUT = Path(__file__).parent / 'data'
CAPACITIES = [50, 130, 30, 130, 110, 35, 30, 30]

def process(source):
    number, path = source
    cap = CAPACITIES[number - 1]
    raw = pd.read_excel(path, engine='openpyxl')
    raw = raw.iloc[:, :8]
    raw.columns = ['time','irr','dni','ghi','temp','pressure','humidity','power']
    raw['time'] = pd.to_datetime(raw['time'], errors='coerce')
    missing = {}
    for col in raw.columns[1:]:
        values = pd.to_numeric(raw[col], errors='coerce')
        values = values.mask(values.isin([-99, 0.001]))
        missing[col] = int(values.isna().sum())
        raw[col] = values
    original_count = len(raw)
    duplicates = int(raw['time'].dropna().duplicated().sum())
    # A duplicate timestamp is excluded entirely to avoid selecting conflicting observations.
    raw = raw.loc[raw['time'].notna() & ~raw['time'].duplicated(keep=False)].sort_values('time')
    for col, low, high in [('irr',0,1500),('dni',0,1500),('ghi',0,1500),('temp',-40,65),('pressure',500,1200),('humidity',0,100),('power',0,cap*1.2)]:
        raw[col] = raw[col].where(raw[col].between(low, high))
    train = raw.loc[raw.time.dt.year.eq(2019)].copy()
    use_temp = train.loc[train.irr.ge(200), 'temp'].notna().mean() >= .8
    valid = train.irr.ge(200) & train.power.notna()
    if use_temp:
        valid &= train.temp.notna()
    train = train.loc[valid].copy()
    train['ib'] = (train.irr // 100).astype(int)
    train['tb'] = (train.temp // 10).fillna(0).astype(int) if use_temp else 0
    reference = train.groupby(['ib','tb']).power.agg(ref='median', n='size', q25=lambda x:x.quantile(.25), q75=lambda x:x.quantile(.75))
    grid = pd.date_range('2020-01-01', '2020-12-31 23:45', freq='15min')
    test = raw.set_index('time').reindex(grid)
    test['ib'] = (test.irr // 100).fillna(-1).astype(int)
    test['tb'] = (test.temp // 10).fillna(-999).astype(int) if use_temp else 0
    test = test.join(reference, on=['ib','tb'])
    # Keep the exact bin assignment and original training observations for inspection.
    groups = {}
    for (ib, tb), group in train.groupby(['ib', 'tb']):
        groups[f'{ib}|{tb}'] = [
            [str(row.time)[:16], float(row.power), float(row.irr),
             None if pd.isna(row.temp) else float(row.temp)]
            for row in group.itertuples()
        ]
    reference_detail = {
        'year': 2019, 'groups': groups,
        'rowKeys': [f'{ib}|{tb}' for ib, tb in zip(test.ib, test.tb)]
    }
    (OUT/f'reference{number}.js').write_text(
        f'window.PV_REFERENCE[{number}]=' + json.dumps(reference_detail, ensure_ascii=False,
        allow_nan=False, separators=(',', ':')) + ';', encoding='utf-8')
    eligible = test.irr.ge(200) & test.power.notna() & test.n.ge(30) & test.ref.ge(cap*.05)
    if use_temp:
        eligible &= test.temp.notna()
    test['eligible'] = eligible.astype(int)
    # Arrays retain every quarter hour. Null values remain gaps in both charts and event detection.
    columns = ['power','irr','temp','ref','n','q25','q75','eligible','ghi']
    matrix = test[columns].round(3).astype(object).where(pd.notna(test[columns]), None).values.tolist()
    bins = []
    for low in range(0,1500,100):
        selection = raw.loc[raw.irr.ge(low) & raw.irr.lt(low+100) & raw.power.notna(), 'power']
        bins.append({'irr':low+50,'n':len(selection),'median':float(selection.median()) if len(selection) else None})
    day = test.groupby(test.index.strftime('%Y-%m-%d')).agg(power_points=('power','count'),valid_points=('eligible','sum'))
    coverage = float(eligible.sum()/max(1,test.irr.ge(200).sum()))
    summary = {'id':number,'capacity':cap,'rows':original_count,'duplicates':duplicates,'missing':missing,
               'first':str(raw.time.min()),'last':str(raw.time.max()),'temperatureModel':bool(use_temp),
               'eligible':int(eligible.sum()),'daylight':int(test.irr.ge(200).sum()),'coverage':round(coverage,4),
               'powerCoverage':round(float(test.power.notna().mean()),4),'bins':bins,
               'correlation':round(float(raw.loc[raw.irr.ge(200),['irr','power']].corr().iloc[0,1]),3)}
    summary = json.loads(json.dumps(summary,allow_nan=True).replace('NaN','null'))
    payload = {'summary':summary,'columns':columns,'start':'2020-01-01','intervalMinutes':15,'rows':matrix}
    (OUT/f'site{number}.js').write_text('window.PV_DATA['+str(number)+']='+json.dumps(payload,ensure_ascii=False,allow_nan=False,separators=(',',':'))+';',encoding='utf-8')
    print(f'Site {number}: {original_count} rows, {eligible.sum()} eligible, temperature={use_temp}',flush=True)
    return summary

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source',default='D:/光伏异常低出力研究数据/Renewable-energy-generation-input-feature-variables-analysis-main/data_original/solar_stations')
    args = parser.parse_args()
    OUT.mkdir(parents=True,exist_ok=True)
    paths = [(i,next(Path(args.source).glob(f'Solar station site {i} (*'))) for i in range(1,9)]
    with ThreadPoolExecutor(max_workers=3) as pool:
        summaries = list(pool.map(process,paths))
    (OUT/'summary.js').write_text('window.PV_SUMMARY='+json.dumps(summaries,ensure_ascii=False,allow_nan=False)+';',encoding='utf-8')
    (OUT/'quality.json').write_text(json.dumps(summaries,ensure_ascii=False,indent=2,allow_nan=False),encoding='utf-8')

if __name__=='__main__':
    main()
