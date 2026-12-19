"""ASHWINI seeded simulation. EVERYTHING HERE IS SIMULATED.
Real inputs: hospital locations (OSM / MCGM KML), road durations (OSRM public demo, free flow),
incident start points (MCGM UPHC, health post and dispensary locations as a proxy for where people live).
Synthetic: capability truth, bed availability, feed, hospital replies, time of day congestion.
Run: python ashwini_sim.py   (writes results.csv, robustness.csv, summary.json)
"""
import json, csv, sys, time
import numpy as np

M = json.load(open('osrm_matrix.json'))
D = np.array(M['origin_to_hosp_s']) / 60.0      # origin x hospital, minutes, free flow
HH = np.array(M['hosp_to_hosp_s']) / 60.0       # hospital x hospital, minutes
NAMES = M['hospitals']; NH = len(NAMES); NO = D.shape[0]

# ---------------- ASSUMPTIONS (all labelled on the slide as simulated) ----------------
REQS = ['er', 'cath', 'neuro', 'trauma']            # general emergency, STEMI, stroke, trauma
SYM = {  # registry evidence symbols (slide 7): ER, Trauma, Cath, Neuro
 'JJ Hospital':           dict(er='P', trauma='P', cath='N', neuro='P'),
 'KEM Hospital':          dict(er='P', trauma='N', cath='P', neuro='Y'),
 'Lokmanya Tilak (Sion)': dict(er='P', trauma='P', cath='N', neuro='P'),
 'Dr R N Cooper':         dict(er='Y', trauma='Y', cath='N', neuro='P'),
 'HBT Trauma Care':       dict(er='N', trauma='P', cath='N', neuro='N'),
 'Bhagwati Hospital':     dict(er='N', trauma='N', cath='N', neuro='N'),
 'Rajawadi':              dict(er='P', trauma='P', cath='N', neuro='N'),
 'Fortis Mulund':         dict(er='Y', trauma='P', cath='P', neuro='P'),
 'Lilavati':              dict(er='Y', trauma='Y', cath='P', neuro='P'),
 'Hinduja':               dict(er='Y', trauma='Y', cath='N', neuro='P'),
}
PRIOR_ER = {'Y': .95, 'P': .80, 'N': .60}   # general emergency: "not found" is weak evidence of absence
PRIOR_SP = {'Y': .90, 'P': .50, 'N': .15}   # specialist services
MCGM_BEDS = dict(zip(NAMES, [1352, 2250, 1422, 700, 180, 500, 596, 440, 320, 337]))
PRIVATE = {'Fortis Mulund', 'Lilavati', 'Hinduja'}
def avail_prior(n):                           # chance the hospital can take a new case right now
    if n in PRIVATE: return .80
    return .45 if MCGM_BEDS[n] >= 1000 else .65
A_PRI = np.array([avail_prior(n) for n in NAMES])
def belief(p):  # registry belief, calibrated to the synthetic truth unless truth_scale says otherwise
    sp = dict(PRIOR_SP); sp['P'] = p['pp']
    return np.array([[ (PRIOR_ER if r == 'er' else sp)[SYM[n][r]] for r in REQS] for n in NAMES])

BASE = dict(
    stale=0.10,        # live feed reports a wrong state with this probability
    a_override=None,   # replace availability priors with a constant
    peak=2.2, day=1.5, night=1.0,   # congestion multipliers on free flow road time
    q_reply=0.90,      # pre-alert reply arrives (tunnels, network)
    pp=0.50,           # chance a service with only partial evidence really exists
    truth_scale=1.0,   # <1 means the registry overstates capability
    R=4.0,             # minutes until a hospital replies to a pre-alert
    W=10.0,            # minutes lost when a crew arrives at a hospital that cannot take the case
    ALT=12.0,          # planning estimate of extra minutes after a failed first choice
    QUEUE=20.0,        # wait if no hospital can take the case after four tries
    drift_every=0,     # if >0, every hospital's true availability is redrawn (0.3 to 0.95) every this many incidents; policies do not know
    eta_sigma=0.0,     # real travel time = planned x lognormal(0, sigma); policies plan without this noise
    learn_n0=4.0,      # strength of the registry prior when learning from replies
    learn_decay=0.998, # forgetting per incident
    N=2000, WORLDS=20,
)
HOUR_PEAK = set(list(range(7, 11)) + list(range(17, 21)))
HOUR_DAY = set(range(11, 17))

def mult_for(h, p): return p['peak'] if h in HOUR_PEAK else (p['day'] if h in HOUR_DAY else p['night'])

def world(seed, p, ks):
    rng = np.random.RandomState(seed)
    Pb = belief(p)
    Pt = np.clip(Pb * p['truth_scale'], 0, 1)
    T = rng.rand(NH, 4) < Pt
    for r in range(4):
        while not T[:, r].any(): T[:, r] = rng.rand(NH) < Pt[:, r]
    perm = rng.permutation(NH)
    N = p['N']
    org = rng.randint(0, NO, N); hour = rng.randint(0, 24, N); req = rng.randint(0, 4, N)
    a = A_PRI if p['a_override'] is None else np.full(NH, p['a_override'])
    UA = rng.rand(N, NH)
    A = UA < a
    flip = rng.rand(N, NH) < p['stale']
    ru = rng.rand(N, 6)
    noise = np.exp(p['eta_sigma'] * rng.randn(N, NH)) if p['eta_sigma'] > 0 else np.ones((N, NH))
    if p['drift_every'] > 0:
        blocks = rng.uniform(0.3, 0.95, size=(N // p['drift_every'] + 1, NH))
        A = UA < blocks[np.arange(N) // p['drift_every']]
    R, W, ALT, Q = p['R'], p['W'], p['ALT'], p['QUEUE']

    def eta(pos, o, m, h): return (D[o, h] if pos is None else HH[pos, h]) * m

    def run(i, chooser, prealert):
        o, m, r = org[i], mult_for(hour[i], p), req[i]
        okv = T[:, r] & A[i]
        t = 0.0; pos = None; visited = []; first_bad = None; obs = []
        for att in range(4):
            h = chooser(i, pos, visited, o, m, r)
            if first_bad is None: first_bad = not okv[h]
            tr = eta(pos, o, m, h) * noise[i, h]
            obs.append((h, bool(okv[h])))
            if okv[h]: return t + tr, first_bad, obs
            if prealert and ru[i, att] < p['q_reply']:
                t += R; pos = None
            else:
                t += tr + W; pos = h
            visited.append(h)
        tt = [h for h in range(NH) if T[h, r]]
        return t + min(eta(pos, o, m, h) * noise[i, h] for h in tt) + Q, first_bad, obs

    def b0(i, pos, vis, o, m, r):
        return min((h for h in range(NH) if h not in vis), key=lambda h: eta(pos, o, m, h))
    def b1(i, pos, vis, o, m, r):
        c = [h for h in range(NH) if h not in vis and Pb[h, r] >= .5]
        if not c: c = [h for h in range(NH) if h not in vis]
        return min(c, key=lambda h: eta(pos, o, m, h))

    def make_ashwini(rep, S=None, Nn=None):
        def ch(i, pos, vis, o, m, r):
            best, bc = None, 1e9
            for h in range(NH):
                if h in vis: continue
                if rep[h]:
                    ready = bool(T[h, r] and A[i, h]) ^ bool(flip[i, h])
                    pok = 1 - p['stale'] if ready else p['stale']
                else:
                    prior = Pb[h, r] * a[h]
                    pok = prior if S is None else (p['learn_n0'] * prior + S[h, r]) / (p['learn_n0'] + Nn[h, r])
                c = eta(pos, o, m, h) + (1 - pok) * (R + ALT)
                if c < bc: best, bc = h, c
            return best
        return ch

    def oracle(i):
        o, m, r = org[i], mult_for(hour[i], p), req[i]
        okv = T[:, r] & A[i]
        wait = min(eta(None, o, m, h) * noise[i, h] for h in range(NH) if T[h, r]) + Q   # drive to the nearest capable hospital and queue
        if okv.any(): return min(wait, min(eta(None, o, m, h) * noise[i, h] for h in range(NH) if okv[h]))
        return wait

    out = {'oracle': np.array([oracle(i) for i in range(N)])}
    for name, ch, pre in (('B0 nearest', b0, False), ('B1 nearest capable', b1, False), ('B1 + pre-alert', b1, True)):
        res = [run(i, ch, pre) for i in range(N)]
        out[name] = (np.array([x[0] for x in res]), np.array([x[1] for x in res]))
    for k in ks:
        rep = np.zeros(NH, bool); rep[perm[:k]] = True
        ch = make_ashwini(rep)
        res = [run(i, ch, True) for i in range(N)]
        out[('ASHWINI', k)] = (np.array([x[0] for x in res]), np.array([x[1] for x in res]))
    out['learn'] = {}
    for k in LEARN_KS:
        rep = np.zeros(NH, bool); rep[perm[:k]] = True
        S = np.zeros((NH, 4)); Nn = np.zeros((NH, 4)); ch = make_ashwini(rep, S, Nn)
        ttc = np.zeros(N); wr = np.zeros(N, bool)
        for i in range(N):
            tt_, fb_, obs_ = run(i, ch, True)
            ttc[i] = tt_; wr[i] = fb_
            S *= p['learn_decay']; Nn *= p['learn_decay']
            for h_, ok_ in obs_:
                S[h_, req[i]] += float(ok_); Nn[h_, req[i]] += 1.0
        out['learn'][k] = (ttc, wr)
    # geometry only (no availability): how far is the nearest capable hospital versus the nearest ED
    cap = np.zeros(N); ed = np.zeros(N)
    for i in range(N):
        o_, m_, r_ = org[i], mult_for(hour[i], p), req[i]
        cap[i] = min(D[o_, h] * m_ for h in range(NH) if T[h, r_])
        ed[i] = min(D[o_, h] * m_ for h in range(NH))
    out['geom'] = dict(cap=cap, ed=ed, hour=hour, req=req)
    return out

LEARN_KS = [0]

def summarise(worlds_out, ks):
    rows = []
    def agg(label, k, arrs):
        means = [a[0].mean() for a in arrs]; p90 = [np.percentile(a[0], 90) for a in arrs]; fb = [a[1].mean() for a in arrs]
        rows.append(dict(policy=label, reporting=k, mean_min=round(float(np.mean(means)), 2), sd_worlds=round(float(np.std(means)), 2),
                         p90_min=round(float(np.mean(p90)), 2), first_choice_wrong_pct=round(100 * float(np.mean(fb)), 1)))
    for k in ks:
        for name in ('B0 nearest', 'B1 nearest capable', 'B1 + pre-alert'):
            agg(name, k, [w[name] for w in worlds_out])
        agg('ASHWINI', k, [w[('ASHWINI', k)] for w in worlds_out])
        orc = [w['oracle'] for w in worlds_out]
        rows.append(dict(policy='Oracle (knows truth)', reporting=k, mean_min=round(float(np.mean([o.mean() for o in orc])), 2), sd_worlds=round(float(np.std([o.mean() for o in orc])), 2),
                         p90_min=round(float(np.mean([np.percentile(o, 90) for o in orc])), 2), first_choice_wrong_pct=0.0))
    return rows

def paired(worlds_out, k):
    """ASHWINI minus B1 per incident, pooled across worlds: mean difference, share of incidents where ASHWINI is slower."""
    d = np.concatenate([w[('ASHWINI', k)][0] - w['B1 nearest capable'][0] for w in worlds_out])
    return float(d.mean()), float((d > 0.5).mean()), float((d < -0.5).mean()), float(np.percentile(d, 90))

if __name__ == '__main__':
    t0 = time.time()
    ks = list(range(NH + 1))
    p = dict(BASE)
    outs = [world(1000 + s, p, ks) for s in range(p['WORLDS'])]
    rows = summarise(outs, ks)
    with open('results.csv', 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
    print('main run done in %.0fs' % (time.time() - t0))
    pair = {k: paired(outs, k) for k in (0, 5, 10)}
    # robustness: fewer worlds, only k=0,5,10
    SCEN = {
      'base': {},
      'feed stale 0%': dict(stale=0.0), 'feed stale 25%': dict(stale=0.25),
      'hospitals rarely full (a=0.9)': dict(a_override=0.9), 'hospitals often full (a=0.4)': dict(a_override=0.4),
      'registry overstates capability (truth x0.7)': dict(truth_scale=0.7),
      'pre-alert reply only 60%': dict(q_reply=0.6), 'no pre-alert reply at all': dict(q_reply=0.0),
      'heavier peak traffic (x3.0)': dict(peak=3.0, day=2.0),
      'wrong arrival costs 20 min': dict(W=20.0),
      'partial evidence = 30% real': dict(pp=0.3), 'partial evidence = 80% real': dict(pp=0.8),
      'hospital reply takes 8 min': dict(R=8.0),
    }
    rob = []
    for name, ov in SCEN.items():
        pp = dict(BASE); pp.update(ov); pp['WORLDS'] = 8; pp['N'] = 1200
        o2 = [world(5000 + s, pp, [0, 5, 10]) for s in range(pp['WORLDS'])]
        for k in (0, 5, 10):
            r = {x['policy']: x for x in summarise(o2, [k])}
            rob.append(dict(scenario=name, reporting=k, B0=r['B0 nearest']['mean_min'], B1=r['B1 nearest capable']['mean_min'],
                            B1_prealert=r['B1 + pre-alert']['mean_min'], ASHWINI=r['ASHWINI']['mean_min'], oracle=r['Oracle (knows truth)']['mean_min'],
                            B1_wrong_pct=r['B1 nearest capable']['first_choice_wrong_pct'], ASHWINI_wrong_pct=r['ASHWINI']['first_choice_wrong_pct']))
        print('scenario', name, 'done')
    with open('robustness.csv', 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(rob[0])); w.writeheader(); w.writerows(rob)
    json.dump(dict(base_params=BASE, paired_ashwini_minus_b1={str(k): dict(mean=v[0], share_ashwini_slower_gt0_5min=v[1], share_ashwini_faster_gt0_5min=v[2], p90_diff=v[3]) for k, v in pair.items()},
                   runtime_s=round(time.time() - t0)), open('summary.json', 'w'), indent=1)
    print('all done in %.0fs' % (time.time() - t0))
