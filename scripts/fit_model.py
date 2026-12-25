"""
ClinkerLab - strength model calibration.

Dataset: UCI Concrete Compressive Strength (I-Cheng Yeh, 1998), 1030 mixes.
Model : efficiency-factor binder + Abrams/Bolomey law + age function.
Fit   : log-space residuals (multiplicative error), soft-L1 loss, 5-fold CV.
"""
import json, numpy as np, pandas as pd
from scipy.optimize import least_squares

COLS = ['cem','slag','fa','water','sp','ca','fine','age','strength']
df = pd.read_excel('/workspace/fm/concrete.xls'); df.columns = COLS; df = df.astype(float)

C, S, F, W = df.cem.values, df.slag.values, df.fa.values, df.water.values
AGG = (df.ca + df.fine).values
B = C + S + F
age, meas = df.age.values, df.strength.values
m28 = np.isclose(age, 28)

NAMES = ['A','a0','n','kS0','bS','kF0','bF']
LO = [5, 0.0, 0.3, 0.3, 0.0, 0.1, 0.0]
HI = [300, 1.2, 4.0, 1.5, 1.5, 1.5, 2.0]
P0 = [31.0, 0.75, 0.75, 0.75, 0.3, 0.75, 0.6]

def fc28(p, c, s, f, w):
    A, a0, n, kS0, bS, kF0, bF = p[:7]
    b = c + s + f
    rs = s/np.maximum(b, 1); rf = f/np.maximum(b, 1)
    beff = c + kS0*(1-bS*rs)*s + kF0*(1-bF*rf)*f
    return A*np.maximum(beff/np.maximum(w, 1) - a0, 1e-3)**n

def resid28(p, idx):
    return np.log(fc28(p, C[idx], S[idx], F[idx], W[idx])) - np.log(meas[idx])

i28 = np.where(m28)[0]
fit = least_squares(lambda p: resid28(p, i28), P0, bounds=(LO, HI),
                    loss='soft_l1', f_scale=0.08, max_nfev=60000)
p28 = fit.x

def r2(y, h): return 1 - np.sum((y-h)**2)/np.sum((y-y.mean())**2)
def rmse(y, h): return float(np.sqrt(np.mean((y-h)**2)))

pred28 = fc28(p28, C[m28], S[m28], F[m28], W[m28])

# ---- age function: fc(t) = fc28 * t/(aa+bb t) * (aa+28bb)/28, aa/bb shift with SCM ----
f28_all = fc28(p28, C, S, F, W)
scm = (S+F)/np.maximum(B, 1)
def ratio(p, t, scm):
    aa = p[0] + p[1]*scm; bb = p[2] + p[3]*scm
    return (t/(aa+bb*t))*((aa+28*bb)/28.0)
fit2 = least_squares(lambda p: np.log(f28_all*ratio(p, age, scm)) - np.log(meas),
                     [4.0, 0.0, 0.85, 0.0], bounds=([0.1,-8,-2,-3],[30,10,5,5]),
                     loss='soft_l1', f_scale=0.1, max_nfev=40000)
pa = fit2.x
pred_all = f28_all*ratio(pa, age, scm)

# ---- 5-fold CV (out-of-fold predictions) ----
rng = np.random.default_rng(11); idx = rng.permutation(len(i28)); folds = np.array_split(idx, 5)
oof = np.zeros(len(i28))
for k in range(5):
    te = folds[k]; tr = np.concatenate([folds[j] for j in range(5) if j != k])
    ff = least_squares(lambda p: resid28(p, i28[tr]), p28, bounds=(LO, HI),
                       loss='soft_l1', f_scale=0.08, max_nfev=20000)
    oof[te] = fc28(ff.x, C[m28][te], S[m28][te], F[m28][te], W[m28][te])

cv_rmse = rmse(meas[m28], oof)
cv_mape = float(100*np.mean(np.abs(oof-meas[m28])/meas[m28]))
# residual spread used as the model uncertainty in the reliability module
resid_abs = pred28 - meas[m28]
sigma_model = float(np.sqrt(np.mean(resid_abs**2)))

fam = np.where((S[m28] > 0) & (F[m28] > 0), 'slag+fly ash',
      np.where(S[m28] > 0, 'GGBS', np.where(F[m28] > 0, 'fly ash', 'CEM I only')))
by_family = {}
for f in ['CEM I only','fly ash','GGBS','slag+fly ash']:
    sel = fam == f
    by_family[f] = dict(n=int(sel.sum()),
                        mape=round(float(100*np.mean(np.abs(pred28[sel]-meas[m28][sel])/meas[m28][sel])),1),
                        bias=round(float(np.mean(pred28[sel]-meas[m28][sel])),2))

order = np.argsort(pred_all); step = max(1, len(order)//420)
scatter = [[round(float(pred_all[i]),2), round(float(meas[i]),2)] for i in order[::step]]
scatter28 = [[round(float(a),2), round(float(b),2)] for a, b in zip(pred28, meas[m28])]

out = dict(
  source=dict(name='UCI Concrete Compressive Strength', author='I-Cheng Yeh',
              url='https://archive.ics.uci.edu/dataset/165/concrete+compressive+strength',
              year=1998, n=1030),
  coefficients=dict(zip(NAMES, [round(float(v),4) for v in p28])) | dict(
      aa0=round(float(pa[0]),4), aa1=round(float(pa[1]),4),
      bb0=round(float(pa[2]),4), bb1=round(float(pa[3]),4)),
  metrics=dict(n_total=int(len(meas)), n_28=int(m28.sum()),
               r2_28=round(float(r2(meas[m28], pred28)),4), rmse_28=round(rmse(meas[m28], pred28),2),
               mape_28=round(float(100*np.mean(np.abs(pred28-meas[m28])/meas[m28])),1),
               r2_all=round(float(r2(meas, pred_all)),4), rmse_all=round(rmse(meas, pred_all),2),
               cv_rmse=cv_rmse if isinstance(cv_rmse,float) else round(cv_rmse,2),
               cv_mape=round(cv_mape,1), sigma_model=round(sigma_model,2),
               bias_28=round(float(np.mean(resid_abs)),2)),
  by_family=by_family, scatter_all=scatter, scatter28=scatter28)

json.dump(out, open('/workspace/fm/calibration.json','w'), indent=1)
print('params', {k: round(float(v),4) for k,v in zip(NAMES, p28)})
print('age   ', np.round(pa,4))
print('28d   R2=%.3f RMSE=%.2f MAPE=%.1f%% bias=%.2f' % (out['metrics']['r2_28'], out['metrics']['rmse_28'], out['metrics']['mape_28'], out['metrics']['bias_28']))
print('all   R2=%.3f RMSE=%.2f' % (out['metrics']['r2_all'], out['metrics']['rmse_all']))
print('CV    RMSE=%.2f MAPE=%.1f%% sigma_model=%.2f' % (cv_rmse, cv_mape, sigma_model))
print(by_family)
