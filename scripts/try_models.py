import numpy as np, pandas as pd
from scipy.optimize import least_squares
COLS=['cem','slag','fa','water','sp','ca','fine','age','strength']
df=pd.read_excel('/workspace/fm/concrete.xls'); df.columns=COLS; df=df.astype(float)
d=df[np.isclose(df.age,28)].reset_index(drop=True)
C,S,F,W,SP,CA,FI,Y=d.cem.values,d.slag.values,d.fa.values,d.water.values,d.sp.values,d.ca.values,d.fine.values,d.strength.values
B=C+S+F; AGG=CA+FI
def r2(y,h): return 1-np.sum((y-h)**2)/np.sum((y-y.mean())**2)
def rmse(y,h): return np.sqrt(np.mean((y-h)**2))

def make(variant):
    def f(p,C,S,F,W,SP,AGG):
        i=0
        A,a0,n,kS0,bS,kF0,bF=p[:7]; i=7
        B=C+S+F; rS=S/np.maximum(B,1); rF=F/np.maximum(B,1)
        Beff=C+kS0*(1-bS*rS)*S+kF0*(1-bF*rF)*F
        out=A*np.maximum(Beff/np.maximum(W,1)-a0,1e-3)**n
        if 'sp' in variant:
            out=out*np.exp(p[i]*SP/np.maximum(B,1)); i+=1
        if 'agg' in variant:
            out=out*(AGG/np.maximum(B,1))**p[i]; i+=1
        if 'water' in variant:
            out=out*(W/180.0)**p[i]; i+=1
        return out
    return f

for v in [[],['sp'],['agg'],['sp','agg'],['sp','agg','water'],['agg','water']]:
    f=make(v)
    lo=[5,0,0.8,0.3,0,0.1,0]+[-3]*len(v); hi=[300,1.2,4,1.3,1.2,1.2,1.2]+[3]*len(v)
    p0=[28.9,0.68,0.8,0.72,0.0,0.73,1.2]+[0.1]*len(v)
    fit=least_squares(lambda p:(f(p,C,S,F,W,SP,AGG)-Y)/Y,p0,bounds=(lo,hi),loss='soft_l1',f_scale=0.08,max_nfev=40000)
    pr=f(fit.x,C,S,F,W,SP,AGG)
    rng=np.random.default_rng(3); idx=rng.permutation(len(Y)); kf=np.array_split(idx,5); cv=[]
    for k in range(5):
        te=kf[k]; tr=np.concatenate([kf[j] for j in range(5) if j!=k])
        ff=least_squares(lambda p:(f(p,C[tr],S[tr],F[tr],W[tr],SP[tr],AGG[tr])-Y[tr])/Y[tr],fit.x,bounds=(lo,hi),loss='soft_l1',f_scale=0.08,max_nfev=20000)
        cv.append(rmse(Y[te],f(ff.x,C[te],S[te],F[te],W[te],SP[te],AGG[te])))
    print('%-22s R2=%.3f RMSE=%.2f CV=%.2f MAPE=%.1f%%  p=%s'%(','.join(v) or 'base',r2(Y,pr),rmse(Y,pr),np.mean(cv),100*np.mean(np.abs(pr-Y)/Y),np.round(fit.x,3)))
