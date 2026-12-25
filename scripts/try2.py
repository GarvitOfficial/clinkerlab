import numpy as np, pandas as pd
from scipy.optimize import least_squares
COLS=['cem','slag','fa','water','sp','ca','fine','age','strength']
df=pd.read_excel('/workspace/fm/concrete.xls'); df.columns=COLS; df=df.astype(float)
d=df[np.isclose(df.age,28)].reset_index(drop=True)
C,S,F,W,SP,CA,FI,Y=d.cem.values,d.slag.values,d.fa.values,d.water.values,d.sp.values,d.ca.values,d.fine.values,d.strength.values
B=C+S+F; AGG=CA+FI
def r2(y,h): return 1-np.sum((y-h)**2)/np.sum((y-y.mean())**2)
def rmse(y,h): return np.sqrt(np.mean((y-h)**2))
def cvscore(f,p0,lo,hi,resid,rounds=5):
    rng=np.random.default_rng(3); idx=rng.permutation(len(Y)); kf=np.array_split(idx,rounds); cv=[]
    for k in range(rounds):
        te=kf[k]; tr=np.concatenate([kf[j] for j in range(rounds) if j!=k])
        ff=least_squares(lambda p:resid(p,tr),p0,bounds=(lo,hi),loss='soft_l1',f_scale=0.08,max_nfev=20000)
        cv.append(rmse(Y[te],f(ff.x,te)))
    return np.mean(cv)

def mk(extra):
    def f(p,i=None):
        sl = slice(None) if i is None else i
        
        c,s,fa,w,sp,agg=(C[sl],S[sl],F[sl],W[sl],SP[sl],AGG[sl])
        A,a0,n,kS0,bS,kF0,bF=p[:7]; j=7
        b=c+s+fa; rs=s/np.maximum(b,1); rf=fa/np.maximum(b,1)
        beff=c+kS0*(1-bS*rs)*s+kF0*(1-bF*rf)*fa
        out=A*np.maximum(beff/np.maximum(w,1)-a0,1e-3)**n
        if 'B' in extra: out=out*(b/350.0)**p[j]; j+=1
        if 'sp' in extra: out=out*np.exp(p[j]*sp/np.maximum(b,1)); j+=1
        if 'agg' in extra: out=out*(agg/np.maximum(b,1))**p[j]; j+=1
        return out
    return f

for extra in [[],['B'],['B','sp'],['B','agg'],['B','sp','agg']]:
    f=mk(extra)
    lo=[5,0,0.5,0.3,0,0.1,0]+[-3]*len(extra); hi=[300,1.2,4,1.3,1.2,1.2,1.2]+[3]*len(extra)
    p0=[28.9,0.68,0.8,0.72,0.0,0.73,1.2]+[0.1]*len(extra)
    for mode in ['rel','log']:
        def resid(p,idx,mode=mode,f=f):
            yy = Y if idx is None else Y[idx]
            return ((f(p,idx)-yy)/yy) if mode=='rel' else (np.log(f(p,idx))-np.log(yy))
        fit=least_squares(lambda p:resid(p,None),p0,bounds=(lo,hi),loss='soft_l1',f_scale=0.08,max_nfev=40000)
        pr=f(fit.x)
        cvv=cvscore(f,fit.x,lo,hi,resid)
        print('%-14s %s R2=%.3f RMSE=%.2f CV=%.2f MAPE=%.1f%% p=%s'%('+'.join(extra) or 'base',mode,r2(Y,pr),rmse(Y,pr),cvv,100*np.mean(np.abs(pr-Y)/Y),np.round(fit.x,3)))
